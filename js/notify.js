// Bộ máy nhắc nhở chống quên (tính trực tiếp từ danh sách ghi chú, sắp theo độ gấp lv: 1 = gấp nhất)
import { ageDays, diffDays, fmtDate, isOverdue, ymd } from "./util.js";

export function build({ notes, cfg, now = new Date() }) {
  const t = ymd(now);
  const mins = now.getHours() * 60 + now.getMinutes();
  const out = [];
  const open = notes.filter((n) => !n.done && (!n.snoozeUntil || n.snoozeUntil <= now.getTime()));

  // 1. Lời hứa bị trễ hoặc quá hạn
  const overduePromises = open.filter((n) => n.cat === "promise" && isOverdue(n, now));
  overduePromises.forEach((n) => {
    const late = diffDays(t, n.date);
    out.push({
      id: `op:${n.id}:${t}`,
      nid: n.id,
      lv: 1,
      ic: "🚨",
      t: `Sắp thất hứa${n.who ? ` với ${n.who}` : ""}: ${n.title}`,
      d: late > 0 ? `Đã trễ ${late} ngày (${fmtDate(n.date)}). Làm ngay hoặc nhắn hẹn lại nhé!` : `Đã qua giờ hẹn ${n.time} hôm nay.`,
      act: "done",
      lb: "Xong luôn ✓",
      snooze: true,
    });
  });

  // 2. Việc tới giờ nhắc hôm nay
  open
    .filter((n) => n.date === t && n.time && !(n.cat === "promise" && isOverdue(n, now)))
    .forEach((n) => {
      const [h, m] = n.time.split(":").map(Number);
      const targetMins = h * 60 + m;
      if (mins >= targetMins - 15) {
        out.push({
          id: `tm:${n.id}:${t}`,
          nid: n.id,
          lv: mins >= targetMins ? 1 : 2,
          ic: n.cat === "promise" ? "🤝" : "⏰",
          t: `${mins >= targetMins ? "Đến giờ rồi" : "Sắp đến giờ"} (${n.time}): ${n.title}`,
          d: n.who ? `Hứa với ${n.who}` : n.note || "Đánh dấu xong hoặc hoãn 1 tiếng nếu đang bận.",
          act: "done",
          lb: "Đã xong ✓",
          snooze: true,
        });
      }
    });

  // 3. Việc quá hạn khác (không phải lời hứa)
  const overdueOther = open.filter((n) => n.cat !== "promise" && isOverdue(n, now));
  if (overdueOther.length) {
    const first = overdueOther[0];
    out.push({
      id: `ov:${first.id}:${t}`,
      nid: first.id,
      lv: 1,
      ic: "⚠️",
      t: overdueOther.length === 1 ? `Quá hạn: ${first.title}` : `Có ${overdueOther.length} việc đã quá hạn`,
      d: overdueOther.length === 1 ? `Hẹn từ ${fmtDate(first.date)}. Dời sang hôm nay hay xử lý luôn?` : `Việc lâu nhất: "${first.title}" (${fmtDate(first.date)}).`,
      act: overdueOther.length === 1 ? "today" : "tab",
      k: "plan",
      lb: overdueOther.length === 1 ? "Dời sang hôm nay" : "Xem & sắp xếp",
    });
  }

  // 4. Lời hứa hoặc câu "vừa nói sẽ làm" ghi ra nhưng chưa hẹn ngày (> 1 ngày)
  const floatingPromises = open.filter((n) => (n.cat === "promise" || n.cat === "spoken") && !n.date && ageDays(n.created) >= 1);
  if (floatingPromises.length) {
    const f = floatingPromises[0];
    out.push({
      id: `fl:${f.id}:${t}`,
      nid: f.id,
      lv: 2,
      ic: "💬",
      t: `Đừng để trôi mất: "${f.title}"`,
      d: `Bạn ghi từ ${ageDays(f.created)} ngày trước nhưng chưa hẹn ngày làm.`,
      act: "today",
      lb: "Làm hôm nay",
    });
  }

  // 5. Lời hứa đến hạn hôm nay (chưa có giờ cụ thể)
  open
    .filter((n) => n.cat === "promise" && n.date === t && !n.time)
    .forEach((n) => {
      out.push({
        id: `pt:${n.id}:${t}`,
        nid: n.id,
        lv: 2,
        ic: "🤝",
        t: `Hôm nay có hẹn${n.who ? ` với ${n.who}` : ""}: ${n.title}`,
        d: n.note || "Giữ trọn lời hứa trong hôm nay nhé!",
        act: "done",
        lb: "Xong rồi ✓",
      });
    });

  // 6. Chốt cuối ngày (sau giờ eveningCheck trong cài đặt)
  const todayLeft = open.filter((n) => n.date === t);
  if (cfg?.eveningCheck && todayLeft.length > 0) {
    const [eh, em] = cfg.eveningCheck.split(":").map(Number);
    if (mins >= eh * 60 + em) {
      out.push({
        id: `eve:${t}`,
        lv: 2,
        ic: "🌙",
        t: `Chốt cuối ngày: còn ${todayLeft.length} việc hôm nay`,
        d: "Xử lý nốt hoặc dời sang ngày mai để ngủ ngon, không quên việc.",
        act: "rollover",
        lb: "Dời việc còn lại sang mai",
      });
    }
  }

  return out.sort((a, b) => a.lv - b.lv);
}

export function maybeSystemNotify(n) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    new Notification("NoteMe nhắc bạn", {
      body: `${n.t}\n${n.d}`,
      icon: "icon.svg?v=1",
      tag: n.id,
    });
  } catch {}
}
