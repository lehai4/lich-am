// Cấu hình Firebase cho app (xem README, mục "Cài Firebase").
// Các giá trị này là khoá công khai của ứng dụng web, được phép nằm trong code.
// TUYỆT ĐỐI không dán file service account (khoá bí mật) vào đây.
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyC3mf5chI6j1C7PJSsW8p_WCOUO_PigfJk",
  authDomain: "lich-am-ee925.firebaseapp.com",
  projectId: "lich-am-ee925",
  storageBucket: "lich-am-ee925.firebasestorage.app",
  messagingSenderId: "947634935099",
  appId: "1:947634935099:web:4f4672ad759b85f52b931e",
  measurementId: "G-7F65WECHQP"
};

// Firebase Console → Project settings → Cloud Messaging → Web Push certificates → Key pair
export const VAPID_KEY = "BKHT4vkb2-vkZzK8E8lQmIuHV3KuGkHCgrvLcDqtRDwSiH_48QC0-smFXdG0aQppbmvYGDOTt0aeV5_HWZ3LUJA";

// Tên database Firestore đã tạo (để "(default)" nếu không đặt tên riêng).
// Nếu đổi, đặt thêm biến FIRESTORE_DB cùng giá trị trên Vercel.
export const FIRESTORE_DB = "calender";
