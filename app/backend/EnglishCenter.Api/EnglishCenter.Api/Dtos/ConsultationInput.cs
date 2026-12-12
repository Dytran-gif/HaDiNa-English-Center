using System.ComponentModel.DataAnnotations;

namespace EnglishCenter.Api.Dtos;

public class ConsultationInput : IValidatableObject
{
    public Guid SubmissionId { get; set; }
    [Required, StringLength(150)] public string FullName { get; set; } = "";
    [Required, StringLength(30), VnPhone]
    public string Phone { get; set; } = "";
    [Required, EmailAddress, StringLength(255)] public string Email { get; set; } = "";
    [Required, StringLength(150), RegularExpression(@"^[a-z0-9-]+$")]
    public string CourseSlug { get; set; } = "";
    [Required, StringLength(200)] public string CourseName { get; set; } = "";
    // Lớp khách chọn ở trang chi tiết khóa (tùy chọn). Server tự kiểm tra lớp thuộc khóa và còn mở.
    [Range(1, int.MaxValue)] public int? ClassId { get; set; }
    public IEnumerable<ValidationResult> Validate(ValidationContext context)
    {
        if (SubmissionId == Guid.Empty) yield return new ValidationResult("Mã gửi không hợp lệ.", [nameof(SubmissionId)]);
    }
}
