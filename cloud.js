// Kết nối Firebase: đăng nhập ẩn danh, gia đình dùng chung (Firestore), thông báo đẩy (FCM).
// Gắn vào window.Cloud và phát sự kiện "cloud-change" mỗi khi trạng thái/dữ liệu thay đổi.
import { FIREBASE_CONFIG, VAPID_KEY, FIRESTORE_DB } from "./firebase-config.js";

const DB_ID = FIRESTORE_DB || "(default)";
const SDK = "https://www.gstatic.com/firebasejs/10.12.2";

const Cloud = (window.Cloud = {
  configured: !!(FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId),
  ready: false,          // đã đăng nhập và biết mình thuộc gia đình nào
  error: "",
  uid: null,
  familyId: null,
  family: null,
  members: [],
  events: [],
  eventsLoaded: false,
  pushEnabled: false,
});
const emit = () => window.dispatchEvent(new Event("cloud-change"));

if (!Cloud.configured) {
  emit();
} else {
  start().catch((e) => { Cloud.error = e.message || String(e); emit(); });
}

async function start() {
  const [{ initializeApp }, A, F, M] = await Promise.all([
    import(`${SDK}/firebase-app.js`),
    import(`${SDK}/firebase-auth.js`),
    import(`${SDK}/firebase-firestore.js`),
    import(`${SDK}/firebase-messaging.js`),
  ]);
  const app = initializeApp(FIREBASE_CONFIG);
  const auth = A.getAuth(app);
  let fs;
  try {
    // lưu đệm trên máy để mở app khi mất mạng vẫn thấy danh sách
    fs = F.initializeFirestore(app, { ignoreUndefinedProperties: true, localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }, DB_ID);
  } catch {
    fs = F.initializeFirestore(app, { ignoreUndefinedProperties: true }, DB_ID);
  }

  let unsubs = [];
  const stopFamily = () => { unsubs.forEach((u) => u()); unsubs = []; };

  // ---------- gọi API máy chủ (Vercel) ----------
  async function api(path, body) {
    const token = await auth.currentUser.getIdToken();
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body || {}),
    });
    let data = {};
    try { data = await res.json(); } catch {}
    if (!res.ok) throw new Error(data.error || `Máy chủ lỗi ${res.status}`);
    return data;
  }

  // ---------- theo dõi gia đình ----------
  function watchFamily(fid) {
    stopFamily();
    Cloud.familyId = fid;
    Cloud.family = null; Cloud.members = []; Cloud.events = []; Cloud.eventsLoaded = false;
    if (!fid) { emit(); return; }
    const onErr = (e) => { Cloud.error = e.message; emit(); };
    unsubs.push(F.onSnapshot(F.doc(fs, "families", fid), (s) => { Cloud.family = s.exists() ? s.data() : null; emit(); }, onErr));
    unsubs.push(F.onSnapshot(F.collection(fs, "families", fid, "members"), (s) => {
      Cloud.members = s.docs.map((d) => ({ uid: d.id, ...d.data() }))
        .sort((a, b) => (a.joinedAt?.seconds || 0) - (b.joinedAt?.seconds || 0));
      emit();
    }, onErr));
    unsubs.push(F.onSnapshot(F.collection(fs, "families", fid, "events"), (s) => {
      Cloud.events = s.docs.map((d) => {
        const { updatedAt, updatedBy, ...ev } = d.data();
        return { ...ev, id: d.id };
      });
      Cloud.eventsLoaded = true;
      emit();
    }, onErr));
  }

  let userUnsub = null;
  A.onAuthStateChanged(auth, (user) => {
    if (!user) return;
    Cloud.uid = user.uid;
    if (userUnsub) userUnsub();
    // users/{uid}.familyId do máy chủ ghi khi tạo/vào/rời gia đình
    userUnsub = F.onSnapshot(F.doc(fs, "users", user.uid), (s) => {
      const fid = s.exists() ? s.data().familyId || null : null;
      Cloud.ready = true;
      Cloud.error = "";
      if (fid !== Cloud.familyId) watchFamily(fid); else emit();
      refreshPush().catch(() => {});
    }, (e) => { Cloud.error = e.message; emit(); });
  });
  if (!auth.currentUser) await A.signInAnonymously(auth);

  // ---------- thông báo đẩy ----------
  const tokenKey = () => `licham.push.${Cloud.uid}`;
  async function getPushToken() {
    if (!VAPID_KEY) throw new Error("chưa điền VAPID_KEY trong firebase-config.js");
    if (!(await M.isSupported())) throw new Error("trình duyệt này không hỗ trợ thông báo đẩy. Trên iPhone, hãy cài app ra màn hình chính (iOS 16.4 trở lên) rồi mở từ biểu tượng");
    const reg = await navigator.serviceWorker.ready;
    return M.getToken(M.getMessaging(app), { vapidKey: VAPID_KEY, serviceWorkerRegistration: reg });
  }
  async function saveToken(token) {
    await F.setDoc(F.doc(fs, "pushTokens", Cloud.uid), { tokens: F.arrayUnion(token), updatedAt: F.serverTimestamp() }, { merge: true });
    localStorage.setItem(tokenKey(), token);
  }
  // mở app: nếu đã cấp quyền thì làm mới mã (mã có thể đổi theo thời gian)
  async function refreshPush() {
    const saved = localStorage.getItem(tokenKey());
    Cloud.pushEnabled = !!saved && "Notification" in window && Notification.permission === "granted";
    if (!Cloud.pushEnabled) return;
    const token = await getPushToken();
    if (token && token !== saved) {
      await saveToken(token);
      await F.setDoc(F.doc(fs, "pushTokens", Cloud.uid), { tokens: F.arrayRemove(saved) }, { merge: true });
    }
  }

  Object.assign(Cloud, {
    async createFamily({ name, displayName, events }) {
      const r = await api("/api/family", { action: "create", name, displayName, events });
      watchFamily(r.familyId);
      return r;
    },
    async joinFamily({ code, displayName }) {
      const r = await api("/api/family", { action: "join", code, displayName });
      watchFamily(r.familyId);
      return r;
    },
    async leaveFamily() {
      await api("/api/family", { action: "leave" });
      watchFamily(null);
    },
    regenCode: () => api("/api/family", { action: "regenCode" }),
    removeMember: (uid) => api("/api/family", { action: "removeMember", uid }),
    renameFamily: (name) => F.updateDoc(F.doc(fs, "families", Cloud.familyId), { name: name.slice(0, 60) }),
    updateSettings: (settings) => F.updateDoc(F.doc(fs, "families", Cloud.familyId), { settings }),
    async saveEvent(ev) {
      const { id, ...data } = ev;
      await F.setDoc(F.doc(fs, "families", Cloud.familyId, "events", id), { ...data, updatedAt: F.serverTimestamp(), updatedBy: Cloud.uid });
    },
    deleteEvent: (id) => F.deleteDoc(F.doc(fs, "families", Cloud.familyId, "events", id)),
    async enablePush() {
      const p = await Notification.requestPermission();
      if (p !== "granted") throw new Error("bạn chưa cho phép thông báo");
      const token = await getPushToken();
      if (!token) throw new Error("không lấy được mã nhận thông báo");
      await saveToken(token);
      Cloud.pushEnabled = true;
      emit();
    },
    testPush: (delay = 0) => api("/api/test-push", { delay }),
  });
}
