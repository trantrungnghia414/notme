// Thống kê thuần cho NoteMe: chuỗi ngày hoàn thành việc/giữ lời hứa, lịch 12 tuần, phân bổ theo nhóm.
import { ymd } from "./util.js";

export const monday = (d) => {
  const x = new Date(d + "T00:00:00");
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};

export const doneDays = (notes) =>
  new Set(notes.filter((n) => n.done && n.doneAt).map((n) => ymd(new Date(n.doneAt))));

export const streakDays = (notes, t) => {
  const set = doneDays(notes);
  if (!set.size) return 0;
  let d = new Date(t + "T00:00:00");
  if (!set.has(ymd(d))) d.setDate(d.getDate() - 1);
  let s = 0;
  while (set.has(ymd(d)) && s < 365) {
    s++;
    d.setDate(d.getDate() - 1);
  }
  return s;
};

export const heat = (notes, t, weeks = 12) => {
  const cnt = {};
  notes.forEach((n) => {
    if (n.done && n.doneAt) {
      const k = ymd(new Date(n.doneAt));
      cnt[k] = (cnt[k] || 0) + 1;
    }
  });
  const m = monday(t);
  m.setDate(m.getDate() - 7 * (weeks - 1));
  const cols = [];
  for (let i = 0; i < weeks; i++) {
    const col = [];
    for (let j = 0; j < 7; j++) {
      const d = ymd(m);
      const v = cnt[d] || 0;
      col.push({ d, l: v >= 3 ? 2 : v >= 1 ? 1 : 0, c: v, f: d > t });
      m.setDate(m.getDate() + 1);
    }
    cols.push(col);
  }
  return cols;
};

export const summaryStats = (notes, t) => {
  const open = notes.filter((n) => !n.done);
  const done = notes.filter((n) => n.done);
  const promisesOpen = open.filter((n) => n.cat === "promise");
  const promisesKept = done.filter((n) => n.cat === "promise").length;
  const doneToday = done.filter((n) => n.doneAt && ymd(new Date(n.doneAt)) === t).length;
  return {
    openCount: open.length,
    doneCount: done.length,
    promisesOpen: promisesOpen.length,
    promisesKept,
    doneToday,
    streak: streakDays(notes, t),
  };
};
