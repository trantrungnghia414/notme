// Tầng dữ liệu hợp nhất: LocalStorage (chạy ngay không cần mạng/đăng nhập) + Firestore realtime khi đã đăng nhập Firebase.
import { getFirebase } from "./firebase.js";

const PREFIX = "noteme:v1:";
const subs = new Map();
let onErr = (e) => console.error(e);
let cloudUid = null;
let fsApi = null;

export const setErrorHandler = (f) => (onErr = f);
export const isCloudMode = () => Boolean(cloudUid && fsApi);

const clean = (v) => JSON.parse(JSON.stringify(v));
const readLocal = (store) => {
  try {
    const raw = localStorage.getItem(PREFIX + store);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};
const writeLocal = (store, list) => {
  try {
    localStorage.setItem(PREFIX + store, JSON.stringify(list));
  } catch (e) {
    onErr(e);
  }
  const set = subs.get(store);
  if (set) set.forEach((cb) => cb(list, { hasPendingWrites: false }));
};

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (!e.key || !e.key.startsWith(PREFIX) || isCloudMode()) return;
    const store = e.key.slice(PREFIX.length);
    const set = subs.get(store);
    if (set) set.forEach((cb) => cb(readLocal(store), { hasPendingWrites: false }));
  });
}

async function ensureFs() {
  if (fsApi) return fsApi;
  const fb = await getFirebase();
  if (!fb) return null;
  const mod = await import("https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js");
  fsApi = { ...mod, fs: fb.fs, auth: fb.auth };
  return fsApi;
}

export function setCloudUser(uid) {
  cloudUid = uid || null;
}

export function watch(store, cb, err) {
  if (cloudUid) {
    let unsub = () => {};
    let dead = false;
    ensureFs()
      .then((api) => {
        if (dead || !api || !cloudUid) return;
        const col = api.collection(api.fs, "users", cloudUid, store);
        unsub = api.onSnapshot(
          col,
          (sn) => cb(sn.docs.map((d) => d.data()), sn.metadata),
          err || onErr,
        );
      })
      .catch(err || onErr);
    return () => {
      dead = true;
      unsub();
    };
  }
  if (!subs.has(store)) subs.set(store, new Set());
  subs.get(store).add(cb);
  queueMicrotask(() => cb(readLocal(store), { hasPendingWrites: false }));
  return () => subs.get(store)?.delete(cb);
}

export function put(store, value) {
  const v = clean(value);
  if (cloudUid) {
    ensureFs()
      .then((api) => api && api.setDoc(api.doc(api.fs, "users", cloudUid, store, String(v.id)), v))
      .catch(onErr);
    return v;
  }
  const list = readLocal(store);
  const idx = list.findIndex((x) => String(x.id) === String(v.id));
  if (idx >= 0) list[idx] = v;
  else list.push(v);
  writeLocal(store, list);
  return v;
}

export function remove(store, id) {
  if (cloudUid) {
    return ensureFs()
      .then((api) => api && api.deleteDoc(api.doc(api.fs, "users", cloudUid, store, String(id))))
      .catch(onErr);
  }
  writeLocal(
    store,
    readLocal(store).filter((x) => String(x.id) !== String(id)),
  );
  return Promise.resolve();
}

export async function replaceAll(store, items) {
  const list = (items || []).filter((x) => x && x.id != null).map(clean);
  if (cloudUid) {
    const api = await ensureFs();
    const col = api.collection(api.fs, "users", cloudUid, store);
    const keep = new Set(list.map((x) => String(x.id)));
    const ops = [];
    (await api.getDocs(col)).forEach((d) => {
      if (!keep.has(d.id)) ops.push((b) => b.delete(d.ref));
    });
    list.forEach((it) => ops.push((b) => b.set(api.doc(api.fs, "users", cloudUid, store, String(it.id)), it)));
    for (let i = 0; i < ops.length; i += 400) {
      const b = api.writeBatch(api.fs);
      ops.slice(i, i + 400).forEach((f) => f(b));
      await b.commit();
    }
    return;
  }
  writeLocal(store, list);
}

export function getLocalSnapshot(stores) {
  const out = {};
  for (const s of stores) out[s] = readLocal(s);
  return out;
}
