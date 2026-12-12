export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const uid = () => crypto.randomUUID();
export const pad = (n) => String(n).padStart(2, "0");
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => ymd(new Date());

export const addDays = (dateStr, days) => {
  const d = new Date((dateStr || today()) + "T00:00:00");
  d.setDate(d.getDate() + days);
  return ymd(d);
};

export const nextWeekend = (fromStr = today()) => {
  const d = new Date(fromStr + "T00:00:00");
  const day = d.getDay(); // 0 CN .. 6 T7
  const diff = day === 6 ? 0 : (6 - day + 7) % 7;
  d.setDate(d.getDate() + diff);
  return ymd(d);
};

export const nextRepeatDate = (dateStr, repeat) => {
  const base = dateStr || today();
  const d = new Date(base + "T00:00:00");
  if (repeat === "daily") d.setDate(d.getDate() + 1);
  else if (repeat === "weekly") d.setDate(d.getDate() + 7);
  else if (repeat === "monthly") d.setMonth(d.getMonth() + 1);
  else return "";
  return ymd(d);
};

export const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );

export const fmtDate = (s) => {
  if (!s) return "Chưa hẹn ngày";
  const t = today();
  if (s === t) return "Hôm nay";
  if (s === addDays(t, 1)) return "Ngày mai";
  if (s === addDays(t, -1)) return "Hôm qua";
  return new Date(s + "T00:00:00").toLocaleDateString("vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  });
};

export const diffDays = (a, b = today()) => {
  if (!a) return 0;
  return Math.round((new Date(a + "T00:00:00") - new Date(b + "T00:00:00")) / 864e5);
};

export const ageDays = (ts) => (ts ? Math.max(0, Math.floor((Date.now() - ts) / 864e5)) : 0);

export const nowTime = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

export const isOverdue = (n, now = new Date()) => {
  if (!n || n.done || !n.date) return false;
  const t = ymd(now);
  if (n.date < t) return true;
  if (n.date === t && n.time) return nowTime(now) > n.time;
  return false;
};

export const asset = (p) =>
  p +
  ((typeof document !== "undefined" &&
    document.querySelector('link[rel="icon"]')?.getAttribute("href")?.match(/\?[^#]+/)?.[0]) ||
    "");
