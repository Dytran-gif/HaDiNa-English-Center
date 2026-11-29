**PASS.**

Không thấy mục chặn trong diff:

- Một phần lớp trùng lịch vẫn cho gửi; toàn bộ lớp còn chỗ trùng thì FE/API chặn. Không có lớp còn chỗ vẫn cho chờ mở lớp.
- Pending cũ giữ tính idempotent; khóa đang học/bảo lưu vẫn bị kiểm tra riêng.
- Tính trùng xét đúng ngày học thực tế và phần thời gian còn lại, bỏ qua hai ca chỉ chạm giờ kết thúc/bắt đầu.
- POST giữ phân quyền, khóa vòng đời học viên và transaction; Admin vẫn kiểm tra lại khi xếp lớp.
- Dialog có trạng thái tải, lỗi, kiểm tra lại và thông tin lớp trùng; hợp đồng khớp hành vi.

Chưa chạy kiểm thử, theo phạm vi review được giao.
