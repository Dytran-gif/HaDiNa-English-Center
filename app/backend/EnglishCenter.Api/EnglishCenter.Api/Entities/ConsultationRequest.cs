namespace EnglishCenter.Api.Entities;

public class ConsultationRequest
{
    public int Id { get; set; }
    public Guid SubmissionId { get; set; }
    public string FullName { get; set; } = "";
    public string Phone { get; set; } = "";
    public string Email { get; set; } = "";
    public string CourseSlug { get; set; } = "";
    public string CourseName { get; set; } = "";
    // Lop khach bam "Dang ky" o trang chi tiet khoa (null = form trang chu / chua chon lop).
    // Chup lai ten lop, khong dat khoa ngoai: lop bi xoa thi yeu cau van con.
    public int? ClassId { get; set; }
    public string? ClassName { get; set; }
    public DateTime CreatedAt { get; set; }
}
