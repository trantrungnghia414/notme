# NoteMe — Nhớ mọi việc, giữ trọn lời hứa

Ứng dụng ghi chú cá nhân, việc nhà, đi chơi và chống quên lời hứa ("nói làm mà quên, hứa làm mà quên").
Xây dựng theo kiến trúc web tĩnh hiện đại (HTML/CSS/JS thuần, PWA dùng được offline) cùng phong cách với **MoneyToMe** và **Siêng Gym**.

## Tính năng chính
- **Ghi siêu tốc (Quick Capture)**: Gõ câu tự nhiên (VD: *"Hứa với Minh 19h30 gửi ảnh"*, *"Mai đi chơi cuối tuần"*, *"Đóng tiền điện"*) — NoteMe tự nhận diện nhóm việc, người nhận lời hứa, ngày và giờ nhắc.
- **Tab `🤝 Lời hứa` riêng biệt**: Gom toàn bộ việc đã hứa hoặc vừa buột miệng nói sẽ làm theo từng người (`Mẹ`, `Minh`, `Nhóm bạn`…), hiển thị số ngày chờ để không bao giờ thất hứa.
- **Nhắc nhở chống quên chủ động**:
  - Chuông 🔔 + Banner nhắc ngay trong app cho lời hứa sắp trễ, việc quá hạn, việc đến giờ nhắc và chốt cuối ngày.
  - Hỗ trợ nút **Xong luôn ✓**, **Dời sang hôm nay**, **Nhắc lại sau 1 tiếng** và **Thông báo trình duyệt** (tùy chọn trong Cài đặt).
- **Mẫu ghi chú & Checklist nhỏ**: Tạo nhanh checklist đi chơi cuối tuần, tổng vệ sinh nhà, hóa đơn hàng tháng, đi siêu thị… Hỗ trợ lặp lại mỗi ngày/tuần/tháng.
- **Đăng nhập Google & Email/Mật khẩu + Đồng bộ Firebase**:
  - Hỗ trợ đăng nhập bằng **Google** (popup + fallback redirect) và **Email/Mật khẩu** (đăng ký, đăng nhập, quên mật khẩu) tương tự **MoneyToMe** và **Siêng Gym**.
  - Lưu dữ liệu riêng từng người dùng trên Firestore (`users/{uid}/notes`, `users/{uid}/settings`), hỗ trợ offline persistence.
  - Khi chưa gắn `firebaseConfig` trong `js/firebase-config.js`, màn hình đăng nhập vẫn cho phép chọn **Dùng thử trên máy** để test nhanh.

## Chạy thử trên máy
```bash
npm start
```
Mở trình duyệt tại `http://localhost:4175`.

## Cài đặt Firebase (Google + Email/Password + Firestore)
1. Firebase Console → tạo project → **Authentication** → Sign-in method: bật **Google** và **Email/Password**.
2. **Authentication → Settings → Authorized domains**: thêm tên miền deploy (và `localhost` nếu test cục bộ).
3. **Firestore Database** → Create database → vào tab **Rules**, dán nội dung `firestore.rules` rồi bấm **Publish**.
4. Project settings → Your apps → Web → copy `firebaseConfig` dán vào `js/firebase-config.js` và cập nhật `.firebaserc`.
5. Chạy `firebase deploy` (Windows PowerShell: `firebase.cmd deploy`).
