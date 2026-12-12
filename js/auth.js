// Đăng nhập Google + Email/Mật khẩu. Màn hình #auth phủ toàn trang cho tới khi có user (giống MoneyToMe & Siêng Gym).
import { isFirebaseConfigured } from "./firebase-config.js";
import { getFirebase } from "./firebase.js";
import { setCloudUser } from "./db.js";
import { esc, asset } from "./util.js";

const MSG = {
  "auth/invalid-email": "Email không hợp lệ",
  "auth/missing-password": "Hãy nhập mật khẩu",
  "auth/weak-password": "Mật khẩu cần ít nhất 6 ký tự",
  "auth/email-already-in-use": "Email này đã được đăng ký",
  "auth/invalid-credential": "Sai email hoặc mật khẩu",
  "auth/user-not-found": "Không tìm thấy tài khoản",
  "auth/wrong-password": "Sai mật khẩu",
  "auth/too-many-requests": "Thử quá nhiều lần, vui lòng đợi một lúc",
  "auth/network-request-failed": "Không có kết nối mạng",
  "auth/popup-closed-by-user": "Bạn đã đóng cửa sổ đăng nhập",
  "auth/unauthorized-domain": "Tên miền chưa được thêm vào Authorized domains trong Firebase",
  "auth/operation-not-allowed": "Phương thức đăng nhập này chưa được bật trong Firebase (Authentication → Sign-in method)",
  "auth/popup-blocked": "Trình duyệt đã chặn cửa sổ đăng nhập Google — hãy cho phép popup rồi thử lại",
  "auth/cancelled-popup-request": "Đang có cửa sổ đăng nhập khác, hãy thử lại",
  "auth/account-exists-with-different-credential": "Email này đã đăng ký bằng cách khác — hãy đăng nhập bằng email và mật khẩu",
  "auth/web-storage-unsupported": "Trình duyệt đang chặn lưu trữ — hãy bật cookie / thoát chế độ ẩn danh",
};

// Google chặn đăng nhập trong trình duyệt nhúng của Zalo, Facebook, Messenger…
const IN_APP = /FBAN|FBAV|Instagram|Zalo|Messenger|Line\/|; wv\)/i.test(navigator.userAgent);
const errText = (e) => MSG[e.code] || `Lỗi: ${e.code || e.message}`;

let mode = "login";
let authMod = null;
let currentCloudUser = null;
let localSession = false;
let onLoginCb = null;
let onLogoutCb = null;

const LOCAL_USER = {
  uid: "local",
  displayName: "Dùng thử trên máy",
  email: "Chế độ Local (chưa kết nối Firebase)",
  isLocal: true,
};

const box = () =>
  document.getElementById("auth") ||
  document.body.appendChild(Object.assign(document.createElement("div"), { id: "auth" }));

export function showLogin(msg = "", ok = false) {
  const reg = mode === "register";
  const configured = isFirebaseConfigured();
  const el = box();
  el.hidden = false;
  document.body.classList.add("lock");
  el.innerHTML = `<div class="auth-card">
    <div class="brand"><img src="${asset("icon.svg")}" alt="">NoteMe</div>
    <h2>${reg ? "Tạo tài khoản" : "Đăng nhập"}</h2>
    <p class="muted">Dữ liệu ghi chú và lời hứa được lưu riêng cho tài khoản của bạn, đồng bộ giữa các thiết bị.</p>
    <button class="btn g-btn" id="gBtn" style="width:100%">
      <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>
      Tiếp tục với Google
    </button>
    <div class="or">hoặc dùng email & mật khẩu</div>
    <form id="authForm" novalidate>
      <input class="fld" type="email" name="email" placeholder="Email" autocomplete="email" required>
      <input class="fld" type="password" name="password" placeholder="Mật khẩu (từ 6 ký tự)" autocomplete="${reg ? "new-password" : "current-password"}" required minlength="6">
      <div class="auth-msg ${ok ? "ok" : ""}" role="alert">${esc(msg)}</div>
      <button class="btn primary" style="width:100%">${reg ? "Đăng ký" : "Đăng nhập"}</button>
    </form>
    ${IN_APP ? '<small class="muted" style="display:block;margin-top:10px">Bạn đang mở trong trình duyệt của Zalo/Facebook…. Google không cho đăng nhập ở đây — hãy mở liên kết bằng Chrome hoặc Safari.</small>' : ""}
    <div class="auth-links">
      <button class="link" id="swap">${reg ? "Đã có tài khoản? Đăng nhập" : "Chưa có tài khoản? Đăng ký"}</button>
      ${reg ? "" : '<button class="link" id="forgot">Quên mật khẩu?</button>'}
    </div>
    ${!configured ? `<button class="btn" id="tryLocal" style="width:100%;margin-top:14px">Dùng thử trên máy (chưa gắn firebaseConfig)</button>` : ""}
  </div>`;

  const form = el.querySelector("#authForm");
  const setMsg = (t, good) => {
    const m = el.querySelector(".auth-msg");
    m.textContent = t;
    m.classList.toggle("ok", !!good);
  };

  const needCfgMsg = () => setMsg("Hãy dán firebaseConfig vào js/firebase-config.js trước khi đăng nhập Firebase.");

  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!configured) return needCfgMsg();
    const { email, password } = Object.fromEntries(new FormData(form));
    try {
      setMsg("Đang xử lý…", true);
      const fb = await getFirebase();
      if (!authMod) authMod = await import("https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js");
      if (reg) await authMod.createUserWithEmailAndPassword(fb.auth, email.trim(), password);
      else await authMod.signInWithEmailAndPassword(fb.auth, email.trim(), password);
    } catch (err) {
      setMsg(errText(err));
    }
  };

  el.querySelector("#gBtn").onclick = async (e) => {
    if (!configured) return needCfgMsg();
    const b = e.currentTarget;
    b.disabled = true;
    try {
      const fb = await getFirebase();
      if (!authMod) authMod = await import("https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js");
      const p = new authMod.GoogleAuthProvider();
      p.setCustomParameters({ prompt: "select_account" });
      await authMod.signInWithPopup(fb.auth, p);
    } catch (err) {
      if (["auth/popup-blocked", "auth/operation-not-supported-in-this-environment"].includes(err.code)) {
        try {
          const fb = await getFirebase();
          const p = new authMod.GoogleAuthProvider();
          p.setCustomParameters({ prompt: "select_account" });
          return await authMod.signInWithRedirect(fb.auth, p);
        } catch (err2) {
          setMsg(errText(err2));
        }
      } else {
        setMsg(errText(err));
      }
    } finally {
      b.disabled = false;
    }
  };

  el.querySelector("#swap").onclick = () => {
    mode = reg ? "login" : "register";
    showLogin();
  };

  el.querySelector("#forgot")?.addEventListener("click", async () => {
    if (!configured) return needCfgMsg();
    const email = form.email.value.trim();
    if (!email) return setMsg('Nhập email trước rồi bấm "Quên mật khẩu"');
    try {
      const fb = await getFirebase();
      if (!authMod) authMod = await import("https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js");
      await authMod.sendPasswordResetEmail(fb.auth, email);
      setMsg("Đã gửi email đặt lại mật khẩu", true);
    } catch (err) {
      setMsg(errText(err));
    }
  });

  el.querySelector("#tryLocal")?.addEventListener("click", () => {
    localSession = true;
    setCloudUser(null);
    hideLogin();
    onLoginCb?.(LOCAL_USER);
  });
}

export function hideLogin() {
  const el = document.getElementById("auth");
  if (el) el.hidden = true;
  document.body.classList.remove("lock");
}

export const currentUser = () => currentCloudUser || (localSession ? LOCAL_USER : null);
export const hasCloudConfig = () => isFirebaseConfigured();

export async function logout() {
  if (currentCloudUser && authMod) {
    const fb = await getFirebase();
    if (fb) await authMod.signOut(fb.auth);
  }
  currentCloudUser = null;
  localSession = false;
  setCloudUser(null);
  onLogoutCb?.();
  showLogin();
}

export function watchAuth(onUser, onOut) {
  onLoginCb = onUser;
  onLogoutCb = onOut;
  if (!isFirebaseConfigured()) {
    setCloudUser(null);
    showLogin();
    return;
  }
  Promise.all([getFirebase(), import("https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js")])
    .then(([fb, mod]) => {
      authMod = mod;
      mod.getRedirectResult(fb.auth).catch((e) => showLogin(errText(e)));
      mod.onAuthStateChanged(fb.auth, (u) => {
        if (u) {
          currentCloudUser = u;
          localSession = false;
          setCloudUser(u.uid);
          hideLogin();
          onUser(u);
        } else {
          currentCloudUser = null;
          setCloudUser(null);
          onOut?.();
          showLogin();
        }
      });
    })
    .catch((e) => {
      onOut?.();
      showLogin(errText(e));
    });
}
