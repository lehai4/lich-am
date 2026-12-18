// Dùng chung cho các API: khởi tạo Firebase Admin, xác thực người dùng, gửi thông báo đẩy.
// Tên file bắt đầu bằng "_" nên Vercel không coi đây là một API.
const crypto = require("crypto");

let admin = null;
function getAdmin() {
  if (admin) return admin;
  admin = require("firebase-admin");
  if (!admin.apps.length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!raw) throw httpError(500, "Máy chủ chưa có biến FIREBASE_SERVICE_ACCOUNT");
    admin.initializeApp({ credential: admin.credential.cert(JSON.parse(raw)) });
  }
  return admin;
}

function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

async function requireUser(req) {
  const m = String(req.headers.authorization || "").match(/^Bearer (.+)$/);
  if (!m) throw httpError(401, "Chưa đăng nhập");
  try {
    const decoded = await getAdmin().auth().verifyIdToken(m[1]);
    return decoded.uid;
  } catch {
    throw httpError(401, "Phiên đăng nhập không hợp lệ, hãy mở lại app");
  }
}

// Bọc handler: chỉ nhận POST, trả lỗi dạng { error }
function postHandler(fn) {
  return async (req, res) => {
    try {
      if (req.method !== "POST") throw httpError(405, "Chỉ nhận POST");
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
      const out = await fn(req, body);
      res.status(200).json(out || { ok: true });
    } catch (e) {
      if (!e.status) console.error(e);
      res.status(e.status || 500).json({ error: e.status ? e.message : "Lỗi máy chủ" });
    }
  };
}

// Mã mời 8 ký tự, bỏ các ký tự dễ nhầm (0/O, 1/I/L)
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function newInviteCode() {
  let s = "";
  for (let i = 0; i < 8; i++) s += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  return s;
}

const cleanName = (s, fallback) => String(s || "").trim().slice(0, 40) || fallback;

// Gửi thông báo đẩy tới mọi thiết bị của các uid; tự dọn mã đã hết hạn
async function sendPush(uids, { title, body, url = "/", tag = "lich-am" }) {
  const a = getAdmin();
  const db = a.firestore();
  const owners = [];
  for (const uid of uids) {
    const snap = await db.doc(`pushTokens/${uid}`).get();
    for (const t of (snap.exists && snap.data().tokens) || []) owners.push({ uid, token: t });
  }
  if (!owners.length) return { sent: 0, failed: 0, devices: 0 };
  let sent = 0, failed = 0;
  for (let i = 0; i < owners.length; i += 500) {
    const chunk = owners.slice(i, i + 500);
    const r = await a.messaging().sendEachForMulticast({
      tokens: chunk.map((o) => o.token),
      data: { title, body, url, tag },
      // chỉ gửi data: service worker (sw.js) tự hiện thông báo, tránh hiện trùng 2 lần
      webpush: { headers: { Urgency: "high", TTL: "86400" } },
    });
    sent += r.successCount;
    failed += r.failureCount;
    const dead = [];
    r.responses.forEach((resp, j) => {
      const code = resp.error?.code || "";
      if (code.includes("registration-token-not-registered") || code.includes("invalid-registration-token") || code.includes("invalid-argument")) dead.push(chunk[j]);
    });
    for (const d of dead) await db.doc(`pushTokens/${d.uid}`).set({ tokens: a.firestore.FieldValue.arrayRemove(d.token) }, { merge: true });
  }
  return { sent, failed, devices: owners.length };
}

module.exports = { getAdmin, httpError, requireUser, postHandler, newInviteCode, cleanName, sendPush };
