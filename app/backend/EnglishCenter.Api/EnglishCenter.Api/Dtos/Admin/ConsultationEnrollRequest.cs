using System.ComponentModel.DataAnnotations;

namespace EnglishCenter.Api.Dtos.Admin;

// POST api/admin/consultations/{id}/enroll
// Không có ClassId: luôn ghi danh vào lớp khách đã chọn trong yêu cầu (ConsultationRequests.ClassId).
public class ConsultationEnrollRequest
{
    // Học viên đã có (khớp email/SĐT). NULL = tạo tài khoản mới từ thông tin yêu cầu tư vấn.
    public int? StudentId { get; set; }

    // Bắt buộc khi tạo tài khoản mới (cùng luật POST api/admin/students: ≥ 8 ký tự)
    [StringLength(100)]
    public string? TempPassword { get; set; }

    [Range(0, 1000000000, ErrorMessage = "Ưu đãi không hợp lệ")]
    public decimal ExtraDiscountAmount { get; set; }

    [StringLength(300, ErrorMessage = "Ghi chú tối đa 300 ký tự")]
    public string? DiscountNote { get; set; }
}
