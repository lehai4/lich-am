// Dùng chung cho các API: khởi tạo Firebase Admin, xác thực người dùng, gửi thông báo đẩy.
// Tên file bắt đầu bằng "_" nên Vercel không coi đây là một API.
const crypto = require("crypto");

// Tên database Firestore (tạo trong Firebase Console). Đổi bằng biến FIRESTORE_DB trên Vercel nếu cần.
const DB_ID = process.env.FIRESTORE_DB || "calender";

let admin = null;
function getAdmin() {
  if (admin) return admin;
  const a = require("firebase-admin");
  if (!a.apps.length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!raw) throw httpError(500, "Vercel chưa có biến FIREBASE_SERVICE_ACCOUNT (thêm xong phải Redeploy)");
    let sa;
    try { sa = JSON.parse(raw.trim()); }
    catch { throw httpError(500, "Biến FIREBASE_SERVICE_ACCOUNT không đúng: phải dán nguyên nội dung file JSON, từ dấu { đến dấu }"); }
    if (!sa.private_key || !sa.client_email) throw httpError(500, "Biến FIREBASE_SERVICE_ACCOUNT thiếu private_key hoặc client_email: dán nhầm file?");
    sa.private_key = sa.private_key.replace(/\\n/g, "\n"); // phòng khi dấu xuống dòng bị đổi thành \\n
    a.initializeApp({ credential: a.credential.cert(sa) });
  }
  admin = a; // chỉ nhớ khi khởi tạo thành công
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
  const auth = getAdmin().auth(); // lỗi cấu hình máy chủ thì báo đúng lỗi, không báo nhầm là hết phiên
  try {
    const decoded = await auth.verifyIdToken(m[1]);
    return decoded.uid;
  } catch (e) {
    if (String(e.code || "").includes("argument-error") || String(e.message).includes("aud"))
      throw httpError(500, "App và service account thuộc 2 project Firebase khác nhau");
    throw httpError(401, "Phiên đăng nhập không hợp lệ, hãy mở lại app");
  }
}

function getDb() {
  const a = getAdmin();
  const { getFirestore } = require("firebase-admin/firestore");
  return getFirestore(a.app(), DB_ID);
}

// Đổi lỗi kỹ thuật thành câu dễ hiểu để biết cần sửa gì
function explain(e) {
  const msg = String(e.message || e);
  const code = e.code;
  if (code === 5 || /NOT_FOUND/.test(msg)) return `Không tìm thấy Firestore Database tên "${DB_ID}" (kiểm tra tên trong Firebase Console → Firestore Database), hoặc service account không thuộc project này`;
  if (code === 7 || /PERMISSION_DENIED/.test(msg)) return "Service account không có quyền, hoặc Cloud Firestore API chưa được bật cho project";
  if (code === 16 || /UNAUTHENTICATED|invalid_grant|invalid signature/i.test(msg)) return "Khoá service account không hợp lệ hoặc đã bị xoá, hãy tạo khoá mới và cập nhật biến trên Vercel";
  if (/default Firebase app does not exist/.test(msg)) return "Máy chủ chưa khởi tạo được Firebase";
  return "Lỗi máy chủ: " + msg.slice(0, 200);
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
      res.status(e.status || 500).json({ error: e.status ? e.message : explain(e) });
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
  const db = getDb();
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

module.exports = { explain, getAdmin, getDb, httpError, requireUser, postHandler, newInviteCode, cleanName, sendPush };
