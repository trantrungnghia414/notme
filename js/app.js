// NoteMe: ghi chú việc cá nhân, việc nhà, đi chơi và nhắc lời hứa để không bao giờ quên.
import { watch, put, remove, replaceAll, getLocalSnapshot, setErrorHandler } from "./db.js";
import { watchAuth, logout, showLogin, hasCloudConfig } from "./auth.js";
import { $, esc, uid, today, addDays, nextWeekend, nextRepeatDate, fmtDate, ageDays, isOverdue, asset } from "./util.js";
import { CATS, CAT_ORDER, REPEATS, TEMPLATES, TIPS, smartParse, starterNotes } from "./data.js";
import { heat, summaryStats } from "./stats.js";
import { build, maybeSystemNotify } from "./notify.js";

const APP = "NoteMe";
const STORES = ["notes", "settings"];
const NAV = [
  ["home", "🔥", "Hôm nay"],
  ["promises", "🤝", "Lời hứa"],
  ["all", "📋", "Tất cả"],
  ["plan", "📅", "Lịch"],
  ["set", "⚙️", "Cài đặt"],
];
const MOBILE_NAV = ["home", "promises", "all", "plan"];

let user = null;
let stops = [];
let tab = "home";
let S = { notes: [], settings: [] };
let loaded = new Set();
let pending = false;
let loadErr = "";
let slow = false;
let st = null;
let capCat = "spoken";
let capDate = today();
let capText = "";
let filterCat = "all";
let filterDone = "open";
let searchQ = "";
let announced = new Set();
let bt = null;
let editingId = null;

const toast = (msg, undo) => {
  const t = $("#toast");
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button data-a="undo">Hoàn tác</button>' : ""}`;
  t.classList.add("on");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove("on"), undo ? 5000 : 2400);
  toast.u = undo;
};

const open = (html, k = "") => {
  $("#sheetBody").innerHTML = html;
  $("#sheetBody").dataset.k = k;
  $("#sheet").classList.add("show");
  document.body.classList.add("lock");
};

const close = () => {
  editingId = null;
  $("#sheet").classList.remove("show");
  if (!$("#auth") || $("#auth").hidden) document.body.classList.remove("lock");
};

const ready = () => loaded.size === STORES.length;
const cfg = () =>
  S.settings.find((s) => s.id === "main") || {
    id: "main",
    name: "Bạn",
    eveningCheck: "20:30",
    browserNotif: false,
    seeded: false,
  };
const seen = () => S.settings.find((x) => x.id === "notif")?.seen || {};

function ensureSeed() {
  if (!ready()) return;
  const c = S.settings.find((s) => s.id === "main");
  if (!c) {
    const now = Date.now();
    put("settings", { id: "main", name: "Bạn", eveningCheck: "20:30", browserNotif: false, seeded: true, created: now, upd: now });
    if (!S.notes.length) {
      starterNotes(now).forEach((n) => put("notes", n));
    }
  }
}

const sortNotes = (list) =>
  [...list].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    const oa = isOverdue(a) ? 1 : 0;
    const ob = isOverdue(b) ? 1 : 0;
    if (oa !== ob) return ob - oa;
    if ((a.pin ? 1 : 0) !== (b.pin ? 1 : 0)) return (b.pin ? 1 : 0) - (a.pin ? 1 : 0);
    if ((a.cat === "promise") !== (b.cat === "promise")) return a.cat === "promise" ? -1 : 1;
    const da = a.date || "9999-99-99";
    const db = b.date || "9999-99-99";
    if (da !== db) return da.localeCompare(db);
    if ((a.time || "99:99") !== (b.time || "99:99")) return (a.time || "99:99").localeCompare(b.time || "99:99");
    return (b.created || 0) - (a.created || 0);
  });

const notesAlerts = () =>
  ready() ? build({ notes: S.notes, cfg: cfg(), now: new Date() }).filter((n) => !seen()[n.id]) : [];

const updBadge = () => {
  const b = $("#badge");
  if (!b) return;
  const n = notesAlerts().length;
  b.textContent = n > 9 ? "9+" : n;
  b.hidden = !n;
};

const banner = (n) => {
  const b = $("#banner");
  b.innerHTML = `<span class="nic">${n.ic}</span>
    <div><b>${esc(n.t)}</b><small>${esc(n.d)}</small></div>
    ${n.act ? `<button class="btn primary sm" data-a="${n.act}" ${n.nid ? `data-id="${esc(n.nid)}"` : ""} ${n.k ? `data-k="${n.k}"` : ""}>${esc(n.lb)}</button>` : ""}
    ${n.snooze && n.nid ? `<button class="btn sm" data-a="snooze" data-id="${esc(n.nid)}">1h sau</button>` : ""}
    <button class="icon sm" data-a="closeb" aria-label="Đóng">✕</button>`;
  b.classList.add("on");
  navigator.vibrate?.(50);
  clearTimeout(bt);
  bt = setTimeout(() => b.classList.remove("on"), 10000);
};

const tickNotif = () => {
  if (!user || !ready()) return;
  updBadge();
  const f = notesAlerts().find((n) => n.lv === 1 && !announced.has(n.id));
  if (f) {
    announced.add(f.id);
    banner(f);
    if (cfg().browserNotif) maybeSystemNotify(f);
  }
};

const alertCard = (n) => `<div class="card nudge ${n.lv === 1 ? "lv1" : ""}">
  <div class="nrow">
    <span class="nic">${n.ic}</span>
    <div>
      <b>${esc(n.t)}</b>
      <small class="muted" style="display:block">${esc(n.d)}</small>
    </div>
    <button class="icon sm" data-a="dismiss" data-id="${esc(n.id)}" aria-label="Bỏ qua">✕</button>
  </div>
  <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
    ${n.act ? `<button class="btn primary sm" data-a="${n.act}" ${n.nid ? `data-id="${esc(n.nid)}"` : ""} ${n.k ? `data-k="${n.k}"` : ""}>${esc(n.lb)}</button>` : ""}
    ${n.snooze && n.nid ? `<button class="btn sm" data-a="snooze" data-id="${esc(n.nid)}">⏰ Nhắc lại 1 tiếng</button>` : ""}
  </div>
</div>`;

const taskRow = (n) => {
  const c = CATS[n.cat] || CATS.personal;
  const late = isOverdue(n);
  const doneSteps = (n.steps || []).filter((s) => s.done).length;
  const totalSteps = (n.steps || []).length;
  const age = !n.done && (n.cat === "promise" || n.cat === "spoken") ? ageDays(n.created) : 0;

  return `<div class="task ${n.done ? "is-done" : ""}">
    <button class="chk ${n.done ? "on" : ""}" data-a="toggle" data-id="${esc(n.id)}" aria-label="${n.done ? "Đánh dấu chưa xong" : "Đánh dấu xong"}">✓</button>
    <div class="t-body" data-a="edit" data-id="${esc(n.id)}">
      <span class="t-title">${esc(n.title)}</span>
      ${n.note ? `<span class="t-note">${esc(n.note)}</span>` : ""}
      <div class="t-meta">
        <span class="tag ${n.cat === "promise" ? "promise" : n.cat === "spoken" ? "spoken" : ""}">${c.ic} ${n.cat === "promise" && n.who ? `Hứa: ${esc(n.who)}` : esc(c.label)}</span>
        ${n.cat !== "promise" && n.who ? `<span class="tag">👤 ${esc(n.who)}</span>` : ""}
        ${n.date ? `<span class="tag ${late ? "late" : ""}">${late ? "🔥 Quá hạn · " : "📅 "}${esc(fmtDate(n.date))}${n.time ? ` ${esc(n.time)}` : ""}</span>` : n.time ? `<span class="tag">⏰ ${esc(n.time)}</span>` : ""}
        ${n.repeat && n.repeat !== "none" ? `<span class="tag">🔁 ${esc(REPEATS[n.repeat])}</span>` : ""}
        ${totalSteps ? `<span class="tag">☑️ ${doneSteps}/${totalSteps}</span>` : ""}
        ${n.pin && !n.done ? `<span class="tag pin">📌 Ghim</span>` : ""}
        ${age >= 2 ? `<span class="tag late">⏳ Đã ${age} ngày</span>` : ""}
      </div>
    </div>
    <div class="t-acts">
      <button class="icon sm" data-a="pin" data-id="${esc(n.id)}" title="${n.pin ? "Bỏ ghim" : "Ghim lên đầu"}" aria-label="Ghim">${n.pin ? "📌" : "📍"}</button>
      ${!n.done && n.date !== today() ? `<button class="icon sm" data-a="today" data-id="${esc(n.id)}" title="Đưa vào hôm nay" aria-label="Đưa vào hôm nay">☀️</button>` : ""}
    </div>
  </div>`;
};

const renderListCard = (list, emptyTitle, emptySub) =>
  list.length
    ? `<div class="card list">${sortNotes(list).map(taskRow).join("")}</div>`
    : `<div class="card empty"><b>${esc(emptyTitle)}</b>${esc(emptySub)}</div>`;

const parsePreview = (text) => {
  if (!text.trim()) return "";
  const p = smartParse(text, capCat);
  const parts = [];
  const c = CATS[p.cat] || CATS.personal;
  parts.push(`${c.ic} ${c.label}`);
  if (p.who) parts.push(`với ${p.who}`);
  const d = p.date || capDate;
  if (d) parts.push(fmtDate(d));
  if (p.time) parts.push(p.time);
  return `✨ Tự nhận diện: ${parts.join(" · ")}`;
};

const VIEWS = {
  home: () => {
    const t = today();
    const tom = addDays(t, 1);
    const h = new Date().getHours();
    const greet = h < 11 ? "Chào buổi sáng" : h < 18 ? "Chào buổi chiều" : "Chào buổi tối";
    const st = summaryStats(S.notes, t);
    const open = S.notes.filter((n) => !n.done);
    const overdue = open.filter((n) => isOverdue(n));
    const todayList = open.filter((n) => !isOverdue(n) && (n.date === t || (!n.date && (n.pin || n.cat === "spoken"))));
    const upcoming = open.filter((n) => n.date && n.date > t).slice(0, 5);
    const alerts = notesAlerts();
    const tip = TIPS[Math.floor(Date.now() / 864e5) % TIPS.length];

    return `
      <div class="hero">
        <div class="hero-top">
          <small>${greet}, ${esc(cfg().name || "bạn")}! Đừng để lời hứa trôi mất</small>
          <span class="hero-pill">🔥 ${st.streak} ngày giữ nhịp</span>
        </div>
        <div class="hero-title">${todayList.length + overdue.length ? `Còn ${todayList.length + overdue.length} việc cần nhớ hôm nay` : "Hôm nay nhẹ đầu, xong hết rồi! 🎉"}</div>
        <div class="hero-row">
          <div><b>${st.promisesOpen}</b><small>Lời hứa đang chờ</small></div>
          <div><b>${st.doneToday}</b><small>Đã xong hôm nay</small></div>
          <div><b>${st.promisesKept}</b><small>Lời hứa đã giữ</small></div>
        </div>
      </div>

      <form class="card capture" id="capForm">
        <div class="cap-row">
          <input class="fld" id="capInput" name="title" placeholder="Gõ nhanh việc vừa nghĩ hoặc vừa hứa… (VD: Hứa với Minh 19h30 gửi ảnh)" value="${esc(capText)}" autocomplete="off" />
          <button class="btn primary" type="submit">Lưu</button>
        </div>
        <div class="chips" role="group" aria-label="Chọn nhanh nhóm">
          ${CAT_ORDER.map((k) => `<button type="button" class="chip ${capCat === k ? "on" : ""}" data-a="capcat" data-k="${k}">${CATS[k].ic} ${CATS[k].label}</button>`).join("")}
        </div>
        <div class="chips" role="group" aria-label="Chọn nhanh ngày">
          <button type="button" class="chip ${capDate === t ? "on" : ""}" data-a="capdate" data-d="${t}">☀️ Hôm nay</button>
          <button type="button" class="chip ${capDate === tom ? "on" : ""}" data-a="capdate" data-d="${tom}">🌤️ Ngày mai</button>
          <button type="button" class="chip ${capDate === nextWeekend(t) ? "on" : ""}" data-a="capdate" data-d="${nextWeekend(t)}">🎉 Cuối tuần</button>
          <button type="button" class="chip ${capDate === "" ? "on" : ""}" data-a="capdate" data-d="">📌 Chưa hẹn</button>
          <button type="button" class="chip" data-a="add">⚙️ Thêm chi tiết</button>
        </div>
        <div class="parse-hint" id="parseHint">${esc(parsePreview(capText))}</div>
      </form>

      ${alerts[0] ? alertCard(alerts[0]) : ""}

      ${overdue.length ? `<div class="sec-head"><h2>🚨 Quá hạn cần xử lý ngay</h2><small>${overdue.length} việc</small></div>${renderListCard(overdue, "", "")}` : ""}

      <div class="sec-head"><h2>⚡ Việc hôm nay</h2><button class="link" data-a="add">+ Ghi chi tiết</button></div>
      ${renderListCard(todayList, "Chưa có việc nào cho hôm nay", "Vừa nghĩ ra gì hay vừa hứa với ai? Gõ ngay ở ô phía trên!")}

      ${upcoming.length ? `<div class="sec-head"><h2>🗓️ Sắp tới gần nhất</h2><button class="link" data-a="tab" data-k="plan">Xem lịch</button></div>${renderListCard(upcoming, "", "")}` : ""}

      <div class="card">💡 <b>${esc(tip[0])}</b><small class="muted" style="display:block;margin-top:2px">${esc(tip[1])}</small></div>
    `;
  },

  promises: () => {
    const promises = S.notes.filter((n) => n.cat === "promise" || n.cat === "spoken");
    const open = sortNotes(promises.filter((n) => !n.done));
    const done = promises.filter((n) => n.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 12);

    const groups = new Map();
    open.forEach((n) => {
      const who = (n.who || "").trim() || (n.cat === "spoken" ? "Vừa nói sẽ làm" : "Chưa ghi tên người");
      if (!groups.has(who)) groups.set(who, []);
      groups.get(who).push(n);
    });

    return `
      <div class="grid2" style="margin-bottom:12px">
        <div class="card">
          <small>Đang cần giữ</small>
          <b style="display:block;font-size:28px;color:var(--warn)">${open.length}</b>
          <small>Lời hứa & việc vừa nói sẽ làm</small>
        </div>
        <div class="card">
          <small>Uy tín đã tích lũy</small>
          <b style="display:block;font-size:28px;color:var(--inc)">${promises.filter((n) => n.done).length}</b>
          <small>Lời hứa đã thực hiện trọn vẹn</small>
        </div>
      </div>

      <div class="sec-head">
        <h2>🤝 Đang hứa / Vừa nói</h2>
        <button class="btn primary sm" data-a="add" data-cat="promise">+ Ghi lời hứa</button>
      </div>

      ${
        open.length
          ? [...groups.entries()]
              .map(
                ([who, items]) => `<div class="card list">
                  <div style="padding:12px 0 4px;display:flex;justify-content:space-between;align-items:center">
                    <b>👤 ${esc(who)}</b>
                    <small>${items.length} việc</small>
                  </div>
                  ${items.map(taskRow).join("")}
                </div>`,
              )
              .join("")
          : `<div class="card empty"><b>Không nợ lời hứa nào! 👏</b>Vừa hứa với ai hoặc buột miệng nói sẽ làm gì, bấm "+ Ghi lời hứa" lưu ngay nhé.</div>`
      }

      ${done.length ? `<div class="sec-head"><h2>✅ Đã giữ lời gần đây</h2></div><div class="card list">${done.map(taskRow).join("")}</div>` : ""}
    `;
  },

  all: () => {
    const filtered = S.notes.filter((n) => {
      if (filterDone === "open" && n.done) return false;
      if (filterDone === "done" && !n.done) return false;
      if (filterCat !== "all" && n.cat !== filterCat) return false;
      if (searchQ.trim()) {
        const q = searchQ.trim().toLowerCase();
        const hay = `${n.title} ${n.who || ""} ${n.note || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return `
      <div class="sec-head" style="margin-top:0"><h2>✨ Mẫu ghi chú nhanh</h2><small>Chạm để tạo checklist 1 giây</small></div>
      <div class="tpl-row">
        ${TEMPLATES.map((tp) => `<button class="tpl-btn" data-a="tpl" data-id="${tp.id}">${tp.ic} ${esc(tp.title)}</button>`).join("")}
      </div>

      <div class="card" style="padding:12px 14px">
        <input class="fld" id="searchInput" style="margin:0 0 10px" placeholder="🔍 Tìm việc, tên người hứa, ghi chú…" value="${esc(searchQ)}" />
        <div class="chips" style="margin-top:0">
          <button class="chip ${filterCat === "all" ? "on" : ""}" data-a="fcat" data-k="all">Tất cả</button>
          ${CAT_ORDER.map((k) => `<button class="chip ${filterCat === k ? "on" : ""}" data-a="fcat" data-k="${k}">${CATS[k].ic} ${CATS[k].label}</button>`).join("")}
        </div>
        <div class="chips">
          <button class="chip ${filterDone === "open" ? "on" : ""}" data-a="fdone" data-k="open">Cần làm</button>
          <button class="chip ${filterDone === "done" ? "on" : ""}" data-a="fdone" data-k="done">Đã xong</button>
          <button class="chip ${filterDone === "all" ? "on" : ""}" data-a="fdone" data-k="all">Cả hai</button>
        </div>
      </div>

      ${renderListCard(filtered, "Không tìm thấy ghi chú phù hợp", "Thử đổi bộ lọc hoặc bấm + để thêm việc mới.")}
    `;
  },

  plan: () => {
    const t = today();
    const tom = addDays(t, 1);
    const open = S.notes.filter((n) => !n.done);
    const overdue = open.filter((n) => isOverdue(n));
    const todayItems = open.filter((n) => !isOverdue(n) && n.date === t);
    const tomItems = open.filter((n) => n.date === tom);
    const laterItems = open.filter((n) => n.date && n.date > tom);
    const unscheduled = open.filter((n) => !n.date);
    const recurring = open.filter((n) => n.repeat && n.repeat !== "none");
    const hm = heat(S.notes, t);

    const block = (title, items) =>
      items.length ? `<div class="sec-head"><h2>${title}</h2><small>${items.length}</small></div>${renderListCard(items, "", "")}` : "";

    return `
      <div class="card">
        <b>📊 Nhịp độ nhớ & hoàn thành 12 tuần</b>
        <div class="heat">
          ${hm.map((col) => `<div>${col.map((x) => `<i class="l${x.l}${x.d === t ? " now" : ""}${x.f ? " fut" : ""}" title="${x.d}: ${x.c} việc xong"></i>`).join("")}</div>`).join("")}
        </div>
        <small>Màu càng đậm là ngày đó bạn hoàn thành càng nhiều việc & giữ lời hứa tốt.</small>
      </div>

      ${block("🚨 Quá hạn", overdue)}
      ${block("☀️ Hôm nay", todayItems)}
      ${block("🌤️ Ngày mai", tomItems)}
      ${block("🗓️ Những ngày tới", laterItems)}
      ${block("📌 Chưa xếp ngày (cần hẹn lại)", unscheduled)}
      ${block("🔁 Việc lặp định kỳ", recurring)}
      ${!open.length ? `<div class="card empty"><b>Lịch trống thênh thang!</b>Thêm việc ở tab Hôm nay hoặc Tất cả nhé.</div>` : ""}
    `;
  },

  set: () => {
    const c = cfg();
    const u = user;
    const notifState =
      typeof Notification === "undefined"
        ? "Trình duyệt không hỗ trợ"
        : Notification.permission === "granted"
          ? "Đã cấp quyền"
          : Notification.permission === "denied"
            ? "Đang bị chặn trong trình duyệt"
            : "Chưa bật";

    return `
      <div class="card">
        <b>${esc(u?.displayName || u?.email || "Lưu trên máy")}</b>
        <small style="display:block">${esc(u?.email || "")}</small>
        <small style="display:block;margin-top:2px">${
          u?.isLocal
            ? hasCloudConfig()
              ? "Đang lưu trên máy này · Có thể đăng nhập để đồng bộ nhiều thiết bị"
              : "Đang lưu trên máy này (dùng ngay offline, không cần đăng nhập)"
            : pending
              ? "Đang đồng bộ…"
              : navigator.onLine
                ? "Đã đồng bộ đám mây"
                : "Đang offline, sẽ tự đồng bộ khi có mạng"
        }</small>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
          ${u?.isLocal && hasCloudConfig() ? `<button class="btn primary sm" data-a="cloudlogin">☁️ Đăng nhập đồng bộ</button>` : ""}
          ${!u?.isLocal ? `<button class="btn sm" data-a="syncLocal">⬆️ Đẩy dữ liệu máy lên tài khoản</button>` : ""}
          <button class="btn danger sm" data-a="logout">Đăng xuất</button>
        </div>
      </div>

      <form class="card" id="cfgForm">
        <h3>⚙️ Cá nhân hóa & Nhắc cuối ngày</h3>
        <label>Tên gọi của bạn
          <input class="fld" name="name" value="${esc(c.name || "Bạn")}" maxlength="30" />
        </label>
        <label>Giờ nhắc chốt cuối ngày (trong app)
          <input class="fld" type="time" name="eveningCheck" value="${esc(c.eveningCheck || "20:30")}" />
        </label>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin:8px 0 12px">
          <div>
            <b style="font-size:14px">Thông báo trình duyệt</b>
            <small style="display:block">Trạng thái: ${notifState}</small>
          </div>
          <button type="button" class="btn sm" data-a="reqnotif">${c.browserNotif ? "Đang bật" : "Bật nhắc"}</button>
        </div>
        <button class="btn primary">Lưu cài đặt</button>
      </form>

      <div class="card">
        <h3>💾 Sao lưu & Quản lý dữ liệu</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
          <button class="btn sm" data-a="exp">Xuất file JSON</button>
          <button class="btn sm" data-a="imp">Nhập từ file</button>
          <button class="btn sm" data-a="cleardone">Dọn việc đã xong</button>
          <button class="btn sm" data-a="reseed">Thêm lại dữ liệu mẫu</button>
        </div>
      </div>
    `;
  },
};

const problem = (title, msg) => `<div class="card"><h2>${title}</h2><p>${msg}</p><div class="ft"><button class="btn primary" data-a="reload">Thử lại</button><button class="btn" data-a="logout">Đăng xuất</button></div></div>`;
const loadView = () =>
  '<div class="empty"><b>Đang tải ghi chú…</b></div>' +
  (slow
    ? problem(
        "Tải lâu bất thường",
        "Thường do một trong các lý do: (1) chưa dán đúng <code>firebaseConfig</code> vào <code>js/firebase-config.js</code>; (2) chưa bấm <b>Create database</b> ở Firestore; (3) chưa <b>Publish</b> <code>firestore.rules</code>; (4) mở lần đầu khi mất mạng.",
      )
    : "");
const errView = () =>
  loadErr === "permission-denied"
    ? problem(
        "Chưa có quyền đọc dữ liệu",
        "Firestore từ chối. Vào Firebase Console → Firestore Database → <b>Rules</b>, dán nội dung file <code>firestore.rules</code> rồi bấm <b>Publish</b>.",
      )
    : problem(
        "Không đọc được dữ liệu",
        `Mã lỗi: <code>${esc(loadErr)}</code>. Kiểm tra đã bấm <b>Create database</b> ở Firestore chưa, <code>firebaseConfig</code> đã đúng project chưa, và thiết bị có mạng không.`,
      );

function render() {
  if (!user) return;
  const active = NAV.find((n) => n[0] === tab) || NAV[0];
  $("#title").textContent = active[2];
  $("#today").textContent = new Date().toLocaleDateString("vi-VN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  if (loadErr) {
    $("#view").innerHTML = errView();
  } else if (!ready()) {
    $("#view").innerHTML = loadView();
  } else {
    $("#view").innerHTML = VIEWS[tab]();
  }

  const mItem = ([k, ic, lb]) =>
    `<button class="${tab === k ? "on" : ""}" data-a="tab" data-k="${k}"><span>${ic}</span><small>${lb}</small></button>`;
  const mNavs = NAV.filter((n) => MOBILE_NAV.includes(n[0]));
  $("#tabs").innerHTML =
    mNavs.slice(0, 2).map(mItem).join("") +
    `<button class="fab" data-a="add" aria-label="Ghi chú mới">+</button>` +
    mNavs.slice(2).map(mItem).join("");

  const openPromiseCnt = S.notes.filter((n) => !n.done && (n.cat === "promise" || n.cat === "spoken")).length;
  $("#side").innerHTML =
    `<div class="brand"><img src="${asset("icon.svg")}" alt="">${APP}</div>` +
    `<nav>${NAV.map(([k, ic, lb]) => `<button class="${tab === k ? "on" : ""}" data-a="tab" data-k="${k}"><span>${ic} ${lb}</span>${k === "promises" && openPromiseCnt ? `<span class="tag promise">${openPromiseCnt}</span>` : ""}</button>`).join("")}</nav>` +
    `<button class="btn sm" style="margin-top:auto" data-a="tab" data-k="set">⚙️ Cài đặt</button>`;

  const topActs = $(".top-actions");
  if (!$('[data-a="tab"][data-k="set"]', topActs)) {
    const setBtn = document.createElement("button");
    setBtn.className = "icon";
    setBtn.dataset.a = "tab";
    setBtn.dataset.k = "set";
    setBtn.setAttribute("aria-label", "Cài đặt");
    setBtn.textContent = "⚙️";
    topActs.insertBefore(setBtn, $(".add-desk", topActs));
  }
  updBadge();
}

function openEditor(id = null, presetCat = "") {
  const n = id ? S.notes.find((x) => x.id === id) : null;
  editingId = n ? n.id : null;
  const cat = n?.cat || presetCat || "personal";
  const steps = n?.steps || [];

  open(
    `<h2>${n ? "Chi tiết ghi chú" : "Ghi chú mới"}</h2>
    <form id="noteForm">
      <label>Bạn cần nhớ việc gì?
        <input class="fld" name="title" required maxlength="140" placeholder="VD: Mua quà sinh nhật cho Lan, Đóng tiền mạng…" value="${esc(n?.title || "")}" />
      </label>
      <div class="two">
        <label>Nhóm
          <select class="fld" name="cat">
            ${CAT_ORDER.map((k) => `<option value="${k}" ${cat === k ? "selected" : ""}>${CATS[k].ic} ${CATS[k].label}</option>`).join("")}
          </select>
        </label>
        <label>Hứa với ai / Liên quan ai
          <input class="fld" name="who" maxlength="40" placeholder="VD: Mẹ, Minh, Sếp…" value="${esc(n?.who || "")}" />
        </label>
      </div>
      <div class="two">
        <label>Ngày làm
          <input class="fld" type="date" name="date" value="${esc(n ? n.date || "" : today())}" />
        </label>
        <label>Giờ nhắc (không bắt buộc)
          <input class="fld" type="time" name="time" value="${esc(n?.time || "")}" />
        </label>
      </div>
      <div class="two">
        <label>Lặp lại
          <select class="fld" name="repeat">
            ${Object.entries(REPEATS).map(([k, lb]) => `<option value="${k}" ${(n?.repeat || "none") === k ? "selected" : ""}>${lb}</option>`).join("")}
          </select>
        </label>
        <label style="display:flex;align-items:center;gap:8px;padding-top:24px;cursor:pointer">
          <input type="checkbox" name="pin" ${n?.pin ? "checked" : ""} style="width:18px;height:18px" />
          <span>📌 Ghim lên đầu</span>
        </label>
      </div>
      <label>Ghi chú thêm (địa chỉ, link, dặn dò…)
        <textarea class="fld" name="note" placeholder="Chi tiết để khỏi phải nhớ trong đầu…">${esc(n?.note || "")}</textarea>
      </label>

      <div class="card" style="padding:12px;margin-bottom:8px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
          <b style="font-size:14px">☑️ Các bước nhỏ (Checklist)</b>
        </div>
        <div id="stepList">
          ${steps.map((s) => `<div class="step-item ${s.done ? "done" : ""}" data-sid="${esc(s.id)}">
            <input type="checkbox" class="st-chk" ${s.done ? "checked" : ""} />
            <span>${esc(s.text)}</span>
            <button type="button" class="icon sm st-del" aria-label="Xóa bước">✕</button>
          </div>`).join("")}
        </div>
        <div class="cap-row" style="margin-top:8px">
          <input class="fld" id="newStepIn" placeholder="Thêm bước nhỏ rồi bấm +…" style="margin:0" />
          <button type="button" class="btn sm" id="addStepBtn">+ Bước</button>
        </div>
      </div>

      <div class="ft">
        ${n ? `<button type="button" class="btn danger" data-a="delnote" data-id="${esc(n.id)}">Xóa</button>` : `<button type="button" class="btn" data-a="close">Hủy</button>`}
        <button class="btn primary" type="submit">${n ? "Lưu thay đổi" : "Lưu ghi chú"}</button>
      </div>
    </form>`,
    "note",
  );

  const stepList = $("#stepList");
  const addStep = () => {
    const inp = $("#newStepIn");
    const txt = inp.value.trim();
    if (!txt) return;
    const row = document.createElement("div");
    row.className = "step-item";
    row.dataset.sid = uid();
    row.innerHTML = `<input type="checkbox" class="st-chk" /><span>${esc(txt)}</span><button type="button" class="icon sm st-del" aria-label="Xóa bước">✕</button>`;
    stepList.appendChild(row);
    inp.value = "";
    inp.focus();
  };
  $("#addStepBtn").onclick = addStep;
  $("#newStepIn").onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addStep();
    }
  };
  stepList.onclick = (e) => {
    if (e.target.classList.contains("st-del")) e.target.closest(".step-item").remove();
    if (e.target.classList.contains("st-chk")) e.target.closest(".step-item").classList.toggle("done", e.target.checked);
  };
}

function createQuickNote(raw) {
  const text = raw.trim();
  if (!text) return;
  const p = smartParse(text, capCat);
  const now = Date.now();
  const item = {
    id: uid(),
    title: p.title,
    cat: p.cat,
    who: p.who,
    date: p.date || capDate,
    time: p.time,
    repeat: "none",
    pin: p.pin,
    note: "",
    steps: [],
    done: false,
    doneAt: 0,
    snoozeUntil: 0,
    created: now,
    upd: now,
  };
  put("notes", item);
  capText = "";
  toast(item.cat === "promise" ? "🤝 Đã ghi lời hứa — sẽ nhắc bạn đúng hẹn!" : "✨ Đã lưu nhanh!");
}

function toggleNote(id) {
  const n = S.notes.find((x) => x.id === id);
  if (!n) return;
  const nextDone = !n.done;
  const updated = { ...n, done: nextDone, doneAt: nextDone ? Date.now() : 0, upd: Date.now() };
  put("notes", updated);

  // Nếu là việc lặp lại và vừa đánh dấu xong -> tự tạo kỳ tiếp theo
  if (nextDone && n.repeat && n.repeat !== "none") {
    const nextDate = nextRepeatDate(n.date || today(), n.repeat);
    const nextItem = {
      ...n,
      id: uid(),
      date: nextDate,
      done: false,
      doneAt: 0,
      snoozeUntil: 0,
      steps: (n.steps || []).map((s) => ({ ...s, done: false })),
      created: Date.now(),
      upd: Date.now(),
    };
    put("notes", nextItem);
    toast(`Xong! Đã tạo lịch lặp tiếp theo (${fmtDate(nextDate)})`, () => put("notes", n));
    return;
  }

  if (nextDone) {
    toast(n.cat === "promise" ? "🤝 Tuyệt! Bạn đã giữ trọn lời hứa!" : "✅ Xong một việc nhẹ đầu!", () => put("notes", n));
  }
}

const A = {
  tab: (d) => {
    tab = d.k;
    render();
    scrollTo(0, 0);
  },
  close,
  reload: () => location.reload(),
  add: (d) => openEditor(null, d.cat || ""),
  edit: (d) => openEditor(d.id),
  toggle: (d) => toggleNote(d.id),
  done: (d) => {
    toggleNote(d.id);
    if ($("#sheetBody").dataset.k === "bell") A.bell();
  },
  pin: (d) => {
    const n = S.notes.find((x) => x.id === d.id);
    if (!n) return;
    put("notes", { ...n, pin: !n.pin, upd: Date.now() });
    toast(n.pin ? "Đã bỏ ghim" : "📌 Đã ghim lên đầu");
  },
  today: (d) => {
    const n = S.notes.find((x) => x.id === d.id);
    if (!n) return;
    put("notes", { ...n, date: today(), snoozeUntil: 0, upd: Date.now() });
    toast("☀️ Đã đưa vào hôm nay");
    if ($("#sheetBody").dataset.k === "bell") A.bell();
  },
  snooze: (d) => {
    const n = S.notes.find((x) => x.id === d.id);
    if (!n) return;
    put("notes", { ...n, snoozeUntil: Date.now() + 3600e3, upd: Date.now() });
    toast("⏰ Sẽ nhắc lại sau 1 tiếng");
    if ($("#sheetBody").dataset.k === "bell") A.bell();
  },
  rollover: () => {
    const t = today();
    const tom = addDays(t, 1);
    const list = S.notes.filter((n) => !n.done && n.date === t);
    list.forEach((n) => put("notes", { ...n, date: tom, upd: Date.now() }));
    toast(`🌙 Đã dời ${list.length} việc sang ngày mai`);
  },
  delnote: (d) => {
    const n = S.notes.find((x) => x.id === d.id);
    if (!n) return;
    remove("notes", d.id);
    close();
    toast("Đã xóa ghi chú", () => put("notes", n));
  },
  capcat: (d) => {
    capCat = d.k;
    render();
  },
  capdate: (d) => {
    capDate = d.d;
    render();
  },
  fcat: (d) => {
    filterCat = d.k;
    render();
  },
  fdone: (d) => {
    filterDone = d.k;
    render();
  },
  tpl: (d) => {
    const tp = TEMPLATES.find((x) => x.id === d.id);
    if (!tp) return;
    const now = Date.now();
    const created = put("notes", {
      id: uid(),
      title: tp.title,
      cat: tp.cat,
      who: tp.who || "",
      date: today(),
      time: "",
      repeat: tp.repeat || "none",
      pin: !!tp.pin,
      note: tp.note || "",
      steps: (tp.steps || []).map((t) => ({ id: uid(), text: t, done: false })),
      done: false,
      doneAt: 0,
      snoozeUntil: 0,
      created: now,
      upd: now,
    });
    toast(`${tp.ic} Đã tạo từ mẫu!`);
    openEditor(created.id);
  },
  bell: () => {
    const l = notesAlerts();
    open(
      `<h2>🔔 Nhắc nhở chống quên</h2>` +
        (l.length
          ? l.map(alertCard).join("")
          : '<div class="empty" style="padding:24px"><b>Mọi thứ đang trong tầm kiểm soát! 👏</b>Không có lời hứa trễ hạn hay việc gấp nào.</div>') +
        '<div class="ft"><button class="btn" data-a="close">Đóng</button></div>',
      "bell",
    );
  },
  dismiss: (d) => {
    const o = S.settings.find((x) => x.id === "notif");
    const sn = { ...(o?.seen || {}), [d.id]: Date.now() };
    const keep = {};
    Object.keys(sn)
      .sort((a, b) => sn[b] - sn[a])
      .slice(0, 80)
      .forEach((k) => (keep[k] = sn[k]));
    const v = put("settings", { id: "notif", seen: keep, created: o?.created || Date.now(), upd: Date.now() });
    S.settings = [...S.settings.filter((x) => x.id !== "notif"), v];
    if ($("#sheetBody").dataset.k === "bell") A.bell();
    else render();
  },
  closeb: () => $("#banner").classList.remove("on"),
  undo: () => {
    toast.u && toast.u();
    $("#toast").classList.remove("on");
  },
  theme: () => {
    const n = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = n;
    try {
      localStorage.setItem("noteme:theme", n);
    } catch {}
  },
  reqnotif: async () => {
    if (typeof Notification === "undefined") return toast("Trình duyệt không hỗ trợ thông báo");
    const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    const o = cfg();
    const on = perm === "granted" ? !o.browserNotif : false;
    put("settings", { ...o, id: "main", browserNotif: on, upd: Date.now() });
    toast(perm !== "granted" ? "Hãy cho phép thông báo trong cài đặt trình duyệt" : on ? "🔔 Đã bật thông báo trình duyệt" : "Đã tắt thông báo trình duyệt");
  },
  cloudlogin: () => showLogin(),
  logout: () => confirm("Đăng xuất khỏi thiết bị này?") && logout(),
  syncLocal: async () => {
    const snap = getLocalSnapshot(STORES);
    if (!snap.notes.length) return toast("Trên máy chưa có ghi chú nào");
    if (!confirm(`Đẩy ${snap.notes.length} ghi chú đang lưu trên máy lên tài khoản đám mây?`)) return;
    for (const n of snap.notes) put("notes", n);
    toast("☁️ Đã đẩy dữ liệu lên tài khoản");
  },
  exp: () => {
    const a = Object.assign(document.createElement("a"), {
      href: URL.createObjectURL(new Blob([JSON.stringify({ app: APP, ...S }, null, 2)], { type: "application/json" })),
      download: `noteme-${today()}.json`,
    });
    a.click();
  },
  imp: () => {
    const i = Object.assign(document.createElement("input"), { type: "file", accept: "application/json" });
    i.onchange = async () => {
      try {
        const d = JSON.parse(await i.files[0].text());
        if (confirm("Nhập dữ liệu từ file? Dữ liệu hiện tại sẽ bị thay thế.")) {
          for (const s of STORES) await replaceAll(s, d[s] || []);
          toast("Đã nhập dữ liệu");
        }
      } catch {
        toast("File không hợp lệ");
      }
    };
    i.click();
  },
  cleardone: () => {
    const done = S.notes.filter((n) => n.done);
    if (!done.length) return toast("Không có việc đã xong để dọn");
    if (confirm(`Xóa ${done.length} việc đã hoàn thành?`)) {
      done.forEach((n) => remove("notes", n.id));
      toast(`Đã dọn ${done.length} việc`);
    }
  },
  reseed: () => {
    const existing = new Set(S.notes.map((n) => n.id));
    let added = 0;
    starterNotes(Date.now()).forEach((n) => {
      if (!existing.has(n.id)) {
        put("notes", n);
        added++;
      }
    });
    toast(added ? `Đã thêm ${added} ghi chú mẫu` : "Các ghi chú mẫu vẫn đang có sẵn");
  },
};

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-a]");
  if (!b) return;
  if (b.closest("#banner") && b.dataset.a !== "closeb") $("#banner").classList.remove("on");
  A[b.dataset.a]?.(b.dataset, e);
});

document.addEventListener("input", (e) => {
  if (e.target.id === "capInput") {
    capText = e.target.value;
    const h = $("#parseHint");
    if (h) h.textContent = parsePreview(capText);
  } else if (e.target.id === "searchInput") {
    searchQ = e.target.value;
    render();
    const inp = $("#searchInput");
    if (inp) {
      inp.focus();
      inp.setSelectionRange(searchQ.length, searchQ.length);
    }
  }
});

document.addEventListener("submit", (e) => {
  const id = e.target.id;
  if (id === "capForm") {
    e.preventDefault();
    createQuickNote($("#capInput").value);
  } else if (id === "noteForm") {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const title = (f.title || "").trim();
    if (!title) return toast("Hãy nhập nội dung cần nhớ");
    const steps = [...document.querySelectorAll("#stepList .step-item")].map((row) => ({
      id: row.dataset.sid || uid(),
      text: row.querySelector("span").textContent.trim(),
      done: row.querySelector(".st-chk").checked,
    }));
    const prev = editingId ? S.notes.find((x) => x.id === editingId) : null;
    const now = Date.now();
    put("notes", {
      id: prev?.id || uid(),
      title,
      cat: f.cat || "personal",
      who: (f.who || "").trim(),
      date: f.date || "",
      time: f.time || "",
      repeat: f.repeat || "none",
      pin: e.target.pin.checked,
      note: (f.note || "").trim(),
      steps,
      done: prev?.done || false,
      doneAt: prev?.doneAt || 0,
      snoozeUntil: 0,
      created: prev?.created || now,
      upd: now,
    });
    close();
    toast(prev ? "Đã cập nhật ghi chú" : "✨ Đã lưu ghi chú mới");
  } else if (id === "cfgForm") {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const o = cfg();
    put("settings", {
      ...o,
      id: "main",
      name: (f.name || "Bạn").trim() || "Bạn",
      eveningCheck: f.eveningCheck || "20:30",
      seeded: true,
      created: o.created || Date.now(),
      upd: Date.now(),
    });
    toast("Đã lưu cài đặt");
  }
});

$("#sheet").addEventListener("click", (e) => e.target.id === "sheet" && close());
addEventListener("keydown", (e) => {
  if (e.key === "Escape") close();
  if ((e.key === "/" || (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey))) && !$("#sheet").classList.contains("show")) {
    const inp = $("#capInput") || $("#searchInput");
    if (inp && document.activeElement !== inp) {
      e.preventDefault();
      inp.focus();
    }
  }
});

setInterval(tickNotif, 30000);
document.addEventListener("visibilitychange", () => !document.hidden && tickNotif());
addEventListener("online", render);
addEventListener("offline", render);
setErrorHandler((e) =>
  toast(e.code === "permission-denied" ? "Không có quyền ghi: kiểm tra Firestore rules" : `Lỗi: ${e.code || e.message}`),
);

if ("serviceWorker" in navigator) {
  let swReg = null;
  let reloading = false;
  const hadCtrl = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadCtrl || reloading) return;
    reloading = true;
    location.reload();
  });
  addEventListener("load", () =>
    navigator.serviceWorker
      .register("sw.js", { updateViaCache: "none" })
      .then((r) => (swReg = r))
      .catch(() => {}),
  );
  document.addEventListener("visibilitychange", () => !document.hidden && swReg?.update().catch(() => {}));
  addEventListener("online", () => swReg?.update().catch(() => {}));
}

watchAuth(
  (u) => {
    stops.forEach((f) => f());
    stops = [];
    user = u;
    S = { notes: [], settings: [] };
    loaded.clear();
    loadErr = "";
    slow = false;
    clearTimeout(st);
    st = setTimeout(() => {
      if (!ready()) {
        slow = true;
        render();
      }
    }, 8000);
    render();
    STORES.forEach((s) =>
      stops.push(
        watch(
          s,
          (list, m) => {
            S[s] = list;
            loaded.add(s);
            loadErr = "";
            pending = m.hasPendingWrites;
            if (ready()) ensureSeed();
            render();
            tickNotif();
          },
          (e) => {
            loadErr = e.code || "unknown";
            render();
          },
        ),
      ),
    );
  },
  () => {
    stops.forEach((f) => f());
    stops = [];
    S = { notes: [], settings: [] };
    loaded.clear();
    loadErr = "";
    slow = false;
    clearTimeout(st);
    close();
    $("#banner").classList.remove("on");
    user = null;
  },
);
