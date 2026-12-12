using System.ComponentModel.DataAnnotations;

namespace EnglishCenter.Api.Dtos.Admin;

public class StudentCreateRequest
{
    [Required(ErrorMessage = "Họ tên là bắt buộc")]
    [StringLength(150)]
    public string FullName { get; set; } = "";

    public DateOnly? DateOfBirth { get; set; }

    [Required(ErrorMessage = "Số điện thoại là bắt buộc")]
    [StringLength(20)]
    [VnPhone]
    public string Phone { get; set; } = "";

    [Required(ErrorMessage = "Email là bắt buộc")]
    [EmailAddress(ErrorMessage = "Email không hợp lệ")]
    [StringLength(255)]
    public string Email { get; set; } = "";

    [StringLength(300)]
    public string? Address { get; set; }

    [StringLength(150)]
    public string? ParentName { get; set; }

    [StringLength(20)]
    [VnPhone]
    public string? ParentPhone { get; set; }

    [RegularExpression("^(Studying|OnHold|Dropped)$", ErrorMessage = "Trạng thái phải là Studying, OnHold hoặc Dropped")]
    public string Status { get; set; } = "Studying";

    [Required(ErrorMessage = "Mật khẩu tạm là bắt buộc")]
    [MinLength(8, ErrorMessage = "Mật khẩu tối thiểu 8 ký tự")]
    public string TempPassword { get; set; } = "";

    // Không bắt buộc: có thì ghi danh luôn vào lớp này (học phí tính như ghi danh thường). Ghi danh lỗi -> không tạo học viên.
    [Range(1, int.MaxValue, ErrorMessage = "Lớp không hợp lệ")]
    public int? ClassId { get; set; }
}