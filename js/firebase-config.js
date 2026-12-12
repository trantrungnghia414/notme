// DÁN cấu hình Firebase của bạn vào đây (Project settings → Your apps → Web app → firebaseConfig)
export const firebaseConfig = {
  apiKey: "AIzaSyDfdVqmOHQkjmdO_64TE0ZHsFO87uC96rU",
  authDomain: "noteme-d80b9.firebaseapp.com",
  projectId: "noteme-d80b9",
  storageBucket: "noteme-d80b9.firebasestorage.app",
  messagingSenderId: "437598856601",
  appId: "1:437598856601:web:48b3968b55b4a3f11b9f08",
};

export const isFirebaseConfigured = () =>
  Boolean(
    firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    !firebaseConfig.apiKey.includes("DÁN_"),
  );
