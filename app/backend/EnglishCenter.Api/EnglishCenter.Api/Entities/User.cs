namespace EnglishCenter.Api.Entities;

// Một bảng tài khoản duy nhất cho admin / teacher / student.
// Thông tin hồ sơ (mã học viên, phụ huynh, chuyên môn giáo viên...) là cột nullable dùng theo Role.
public class User
{
    public int Id { get; set; }
    public string Email { get; set; } = "";
    public string? FullName { get; set; }
    public string? Phone { get; set; }
    public string PasswordHash { get; set; } = "";
    public string Role { get; set; } = "";          // admin | teacher | student
    public string? AvatarUrl { get; set; }
    public bool IsLocked { get; set; }
    public int TokenVersion { get; set; }
    public DateTime CreatedAt { get; set; }

    // ----- Hồ sơ Học viên (Role = student) -----
    public string? Code { get; set; }               // HV0001
    public DateOnly? DateOfBirth { get; set; }
    public string? Address { get; set; }
    public string? ParentName { get; set; }
    public string? ParentPhone { get; set; }
    public decimal? TargetBand { get; set; }       // band mục tiêu của học viên
    public DateTime? DeletedAt { get; set; }        // lưu trữ (xóa mềm) học viên

    // ----- Hồ sơ Giáo viên (Role = teacher) -----
    public string? Specialty { get; set; }
    public string? Degree { get; set; }
    public string? TeachingExperience { get; set; }
    public DateOnly? HireDate { get; set; }

    // student: Studying | OnHold | Dropped; teacher: Teaching | OnLeave; admin: null
    public string? Status { get; set; }

    public List<Payment> Payments { get; set; } = new();
}
