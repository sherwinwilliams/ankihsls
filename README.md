# HSLS Cấp tốc

Ứng dụng flashcard chạy trên trình duyệt, hỗ trợ nhập APKG và CSV, ôn theo FSRS, duyệt/sửa thẻ, thống kê, sao lưu JSON và cài như PWA. Dữ liệu học tập nằm trong IndexedDB của trình duyệt trên thiết bị hiện tại.

## Dùng trên web

Mở [https://sherwinwilliams.github.io/ankihsls/](https://sherwinwilliams.github.io/ankihsls/), chọn **Nhập thẻ**, rồi chọn `.apkg` hoặc `.csv`. APKG được đọc ngay trong trình duyệt; file gốc không được gửi lên GitHub. Trình duyệt cần mạng ở lần đầu để nạp thư viện đọc Anki và FSRS. Các thẻ và lịch sử ôn lưu tại thiết bị, không tự đồng bộ giữa các thiết bị.

## Sao lưu và khôi phục

Vào **Cài đặt → Tải bản sao lưu** để tải JSON gồm bộ thẻ, nội dung thẻ, lịch ôn và tùy chọn. Lưu bản sao ở nơi an toàn. Trên thiết bị khác, mở trang, chọn **Khôi phục dữ liệu** và chọn file JSON. Khôi phục thay thế dữ liệu cục bộ hiện có. Ngoài ra, Duyệt thẻ cho phép xuất CSV nội dung thẻ.

## Cập nhật website

Mỗi push lên `main` chạy workflow `.github/workflows/pages.yml`: cài Node.js, chạy `npm run build` và triển khai `dist/` lên GitHub Pages. Để cập nhật, sửa source, commit và push lên `main`. Bản triển khai mới xuất hiện sau khi GitHub Actions hoàn tất.

## Chạy cục bộ

Yêu cầu Node.js 24+. Chạy `npm install`, `npm run build`, sau đó phục vụ thư mục `dist/` bằng web server tĩnh. Không mở trực tiếp `index.html` bằng `file://` vì trình duyệt cần HTTP(S) cho module và service worker.

## Ghi chú

- File APKG gốc và dữ liệu SQLite không được đưa vào repository (`.gitignore`).
- Site tĩnh chưa có tài khoản, backend hoặc đồng bộ học tập giữa thiết bị. Dữ liệu không rời khỏi trình duyệt khi nhập APKG.
- Hỗ trợ nội dung trường cơ bản của note type và bốn phương án. Nội dung HTML trong câu hỏi/đáp án được giữ khi hiển thị; media đính kèm trong APKG hiện chưa được trích xuất vào kho media của site.
- Lịch FSRS mới bắt đầu khi chấm thẻ trong ứng dụng. Lịch sử Anki nhập từ gói được giữ nguyên như dữ liệu thẻ, không chuyển đổi thành lịch FSRS.
- Tính năng quiz tương tác cho từng lựa chọn, biểu đồ thống kê nâng cao và ánh xạ CSV tùy chỉnh còn giới hạn.

