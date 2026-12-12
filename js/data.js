import { addDays, nextWeekend, today } from "./util.js";

export const CATS = {
  promise: { id: "promise", ic: "🤝", label: "Lời hứa", desc: "Việc đã hứa với ai đó — không được quên!" },
  spoken: { id: "spoken", ic: "💬", label: "Vừa nói sẽ làm", desc: "Câu nói buột miệng kẻo 5 phút sau quên mất" },
  home: { id: "home", ic: "🏠", label: "Việc nhà", desc: "Dọn dẹp, mua đồ, hóa đơn, sửa chữa" },
  outing: { id: "outing", ic: "🎉", label: "Đi chơi", desc: "Hẹn hò, cafe, du lịch, chuẩn bị đồ" },
  personal: { id: "personal", ic: "⚡", label: "Cá nhân", desc: "Việc riêng, sức khỏe, làm này làm kia" },
};

export const CAT_ORDER = ["promise", "spoken", "home", "outing", "personal"];

export const REPEATS = {
  none: "Không lặp",
  daily: "Mỗi ngày",
  weekly: "Mỗi tuần",
  monthly: "Mỗi tháng",
};

export const TEMPLATES = [
  {
    id: "tpl-outing",
    ic: "🎒",
    cat: "outing",
    title: "Chuẩn bị đi chơi cuối tuần",
    note: "Kiểm tra lại trước khi ra khỏi nhà kẻo quên đồ!",
    steps: ["Ví, CCCD, tiền mặt", "Sạc dự phòng & dây sạc", "Đặt vé / check giờ hẹn", "Khóa cửa, tắt điện ở nhà"],
  },
  {
    id: "tpl-clean",
    ic: "🧹",
    cat: "home",
    title: "Tổng vệ sinh nhà cửa",
    repeat: "weekly",
    steps: ["Thu gom & đổ rác", "Quét và lau sàn", "Thay ga gối / giặt đồ", "Lau bàn làm việc"],
  },
  {
    id: "tpl-bills",
    ic: "🧾",
    cat: "home",
    title: "Thanh toán hóa đơn tháng này",
    repeat: "monthly",
    steps: ["Tiền điện", "Tiền nước", "Tiền Internet / 4G", "Tiền nhà / phí quản lý"],
  },
  {
    id: "tpl-market",
    ic: "🛒",
    cat: "home",
    title: "Đi siêu thị / mua đồ thiếu",
    steps: ["Sữa / đồ ăn sáng", "Nước rửa chén / giấy ăn", "Trái cây & rau tươi"],
  },
  {
    id: "tpl-promise",
    ic: "🤝",
    cat: "promise",
    title: "Gửi lại file / ảnh đã hứa",
    who: "Bạn bè",
    pin: true,
    steps: ["Chọn & nén file/ảnh", "Gửi kèm tin nhắn xác nhận"],
  },
];

export const TIPS = [
  ["Quy tắc 10 giây", "Vừa nói 'để lát làm' hoặc 'mai gửi cho' là mở NoteMe gõ ngay — trí nhớ ngắn hạn chỉ giữ được khoảng 15 giây."],
  ["Ghi rõ 'Hứa với ai'", "Khi gắn tên người nhận lời hứa (Mẹ, Minh, Sếp...), não bạn sẽ có trách nhiệm hơn và app sẽ nhắc ưu tiên."],
  ["Chia nhỏ việc lười", "Thay vì ghi 'Dọn nhà', hãy tách thành 3 bước nhỏ: đổ rác, quét sàn, rửa ly. Bắt đầu bước đầu là xong một nửa!"],
  ["Chốt lịch cuối ngày", "Dành 2 phút mỗi tối xem lại tab Hôm nay & Lời hứa để sáng mai thức dậy nhẹ đầu, không lo sót việc."],
];

// Bắt nhanh ngày, giờ, nhóm và tên người hứa từ câu gõ tự nhiên
export function smartParse(raw, fallbackCat = "personal") {
  let text = String(raw || "").trim();
  const t = today();
  let date = "";
  let time = "";
  let cat = fallbackCat;
  let who = "";
  let pin = false;

  // Giờ: "19:30", "19h30", "8h"
  const tm = text.match(/\b(\d{1,2})[:h](\d{2})?\b/i);
  if (tm) {
    const h = Number(tm[1]);
    const m = Number(tm[2] || 0);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      time = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    }
  }

  // Ngày nhanh
  const low = text.toLowerCase();
  if (/\b(hôm nay|tối nay|chiều nay|sáng nay|trưa nay)\b/.test(low)) date = t;
  else if (/\b(ngày mai|sáng mai|chiều mai|tối mai|mai)\b/.test(low)) date = addDays(t, 1);
  else if (/\b(cuối tuần|thứ 7|thứ bảy|chủ nhật)\b/.test(low)) date = nextWeekend(t);

  // Nhận diện nhóm & người nhận lời hứa
  const pm = text.match(/(?:hứa\s+với|hứa\s+cho|hứa)\s+([^\s,.;:!?]+(?:\s+[A-ZÀ-Ỹ][^\s,.;:!?]+)?)/i);
  if (pm) {
    cat = "promise";
    pin = true;
    who = pm[1].trim();
  } else if (/\b(vừa nói|nói sẽ|định làm|tí làm|lát làm)\b/.test(low)) {
    cat = "spoken";
  } else if (/\b(đi chơi|cafe|cà phê|xem phim|nhậu|ăn tối|du lịch|hẹn|sinh nhật|concert)\b/.test(low)) {
    cat = "outing";
  } else if (/\b(nhà|giặt|dọn|rửa|đổ rác|tiền điện|tiền nước|siêu thị|mua đồ|nấu|tưới cây)\b/.test(low)) {
    cat = "home";
  }

  if (!date && (cat === "promise" || cat === "spoken")) date = t;
  return { title: text, cat, who, date, time, pin };
}

export function starterNotes(now = Date.now()) {
  const t = today();
  const tom = addDays(t, 1);
  const wk = nextWeekend(t);
  return [
    {
      id: "demo-1",
      title: "Gọi điện hỏi thăm Mẹ cuối ngày",
      cat: "promise",
      who: "Mẹ",
      date: t,
      time: "19:30",
      repeat: "none",
      pin: true,
      note: "Hôm qua nói với Mẹ tối nay gọi về kể chuyện tuần này.",
      steps: [],
      done: false,
      doneAt: 0,
      snoozeUntil: 0,
      created: now - 3600e3 * 5,
      upd: now - 3600e3 * 5,
    },
    {
      id: "demo-2",
      title: "Gửi lại ảnh đi chơi cho Minh",
      cat: "spoken",
      who: "Minh",
      date: t,
      time: "",
      repeat: "none",
      pin: false,
      note: "Vừa nói trong lúc uống nước là về nhà gửi liền — đừng quên!",
      steps: [
        { id: "s1", text: "Chọn ảnh đẹp nhất", done: true },
        { id: "s2", text: "Gửi qua Zalo / Drive", done: false },
      ],
      done: false,
      doneAt: 0,
      snoozeUntil: 0,
      created: now - 3600e3 * 2,
      upd: now - 3600e3 * 2,
    },
    {
      id: "demo-3",
      title: "Đóng tiền điện & đổ rác trước 21h",
      cat: "home",
      who: "",
      date: t,
      time: "20:00",
      repeat: "monthly",
      pin: false,
      note: "",
      steps: [
        { id: "s3", text: "Thanh toán hóa đơn điện", done: false },
        { id: "s4", text: "Đổ rác đầu hẻm", done: false },
      ],
      done: false,
      doneAt: 0,
      snoozeUntil: 0,
      created: now - 864e5,
      upd: now - 864e5,
    },
    {
      id: "demo-4",
      title: "Cafe & xem phim với hội bạn",
      cat: "outing",
      who: "Nhóm bạn",
      date: wk,
      time: "15:00",
      repeat: "none",
      pin: false,
      note: "Nhớ đặt vé trước 1 ngày kẻo hết ghế đẹp.",
      steps: [
        { id: "s5", text: "Chốt quán cafe", done: false },
        { id: "s6", text: "Đặt vé xem phim", done: false },
      ],
      done: false,
      doneAt: 0,
      snoozeUntil: 0,
      created: now - 3600e3,
      upd: now - 3600e3,
    },
    {
      id: "demo-5",
      title: "Cắt tóc & mua kem đánh răng",
      cat: "personal",
      who: "",
      date: tom,
      time: "",
      repeat: "none",
      pin: false,
      note: "",
      steps: [],
      done: false,
      doneAt: 0,
      snoozeUntil: 0,
      created: now - 1800e3,
      upd: now - 1800e3,
    },
  ];
}
