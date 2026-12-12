import { firebaseConfig, isFirebaseConfigured } from "./firebase-config.js";

let cached = null;

export async function getFirebase() {
  if (!isFirebaseConfigured()) return null;
  if (cached) return cached;
  const [{ initializeApp }, { getAuth }, { initializeFirestore, persistentLocalCache, persistentMultipleTabManager }] =
    await Promise.all([
      import("https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js"),
      import("https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js"),
    ]);
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const fs = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  cached = { app, auth, fs };
  return cached;
}
