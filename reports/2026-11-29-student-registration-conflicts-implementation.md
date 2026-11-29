# Cảnh báo trùng lịch đăng ký khóa học — 2026-11-29

- Student thấy tên lớp và khung giờ trùng trước khi gửi. Dùng API lớp của khóa và luật kiểm tra lịch chung cho cả xem trước, gửi yêu cầu và xếp lớp.
- POST trả 409 khi tất cả lớp còn chỗ trùng. Còn lớp phù hợp hoặc cần chờ mở thêm lớp thì vẫn gửi được. Yêu cầu Pending đã tồn tại trả lại cùng ID.
- FE lint/typecheck/build và BE build đạt. API 7 ca đạt gồm lấy lịch trùng, từ chối tạo yêu cầu, gửi lại Pending, kiểm tra đang học, quyền và số bản ghi. Chrome 4 ca đạt gồm chi tiết trùng, khóa nút gửi, kiểm tra lại và đóng dialog.
- Dùng database local qua API kiểm tra cổng 5231 với AutoSetup=false. Không migration hoặc thay đổi dữ liệu của học viên.
