/**
 * ============================================================================
 * CẤU HÌNH FIREBASE CLOUD SYNC (DÀNH RIÊNG CHO GÓI PRO)
 * ============================================================================
 * Điền cấu hình Web App từ Firebase Project cá nhân của bạn (hoặc truyền qua
 * biến môi trường VITE_FIREBASE_*) để kích hoạt Đăng nhập Google & Đồng bộ đám mây.
 *
 * Lưu ý: Các khóa cấu hình Web SDK phía client là định danh công khai.
 * Bảo mật dữ liệu được bảo vệ tuyệt đối bởi Cloud Firestore Security Rules (firestore.rules).
 */
export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export const FIREBASE_CONFIG: FirebaseWebConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? 'AIzaSyBU0jGPCmqQ17jmTYVWgUa_b5FF7dGDfFU',
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? 'quickbill-vn-cloud-3702.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? 'quickbill-vn-cloud-3702',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? 'quickbill-vn-cloud-3702.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '1007270642196',
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID ?? '1:1007270642196:web:831ce94cd616feb62b5d01',
};

export function isFirebaseConfigured(): boolean {
  return Boolean(
    FIREBASE_CONFIG.apiKey &&
      FIREBASE_CONFIG.authDomain &&
      FIREBASE_CONFIG.projectId &&
      FIREBASE_CONFIG.appId,
  );
}
