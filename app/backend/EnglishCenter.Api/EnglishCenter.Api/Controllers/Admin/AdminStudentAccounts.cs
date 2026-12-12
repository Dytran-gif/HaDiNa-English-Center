using EnglishCenter.Api.Data;
using EnglishCenter.Api.Entities;
using EnglishCenter.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace EnglishCenter.Api.Controllers.Admin;

// Tạo tài khoản học viên — DÙNG CHUNG cho POST api/admin/students và "Ghi danh" từ yêu cầu tư vấn,
// để hai nơi cùng một luật: email không trùng (mọi vai trò), mã HVxxxx tự sinh, mật khẩu tạm do Admin đặt (≥ 8 ký tự).
public record StudentAccountInput(string FullName, string Email, string Phone, string TempPassword,
    DateOnly? DateOfBirth = null, string? Address = null, string? ParentName = null, string? ParentPhone = null,
    string Status = "Studying");

public static class AdminStudentAccounts
{
    public const int MinPasswordLength = 8;

    // Thành công: (student, null). Lỗi: (null, message) — controller trả 409 (trùng) hoặc 400 (thiếu dữ liệu).
    public static async Task<(User? Student, int StatusCode, string? Error)> CreateAsync(AppDbContext db, StudentAccountInput input)
    {
        var email = input.Email.Trim();
        if (input.TempPassword.Length < MinPasswordLength)
            return (null, 400, $"Mật khẩu tạm tối thiểu {MinPasswordLength} ký tự");
        if (await db.Users.AnyAsync(u => u.Email == email))
            return (null, 409, "Email đã được sử dụng");

        // Một dòng Users duy nhất cho tài khoản + hồ sơ học viên
        var student = new User
        {
            Email = email,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(input.TempPassword),
            Role = "student",
            Code = await StudentCodeGenerator.NextAsync(db),
            FullName = input.FullName.Trim(),
            DateOfBirth = input.DateOfBirth,
            Phone = input.Phone.Trim(),
            Address = input.Address?.Trim(),
            ParentName = input.ParentName?.Trim(),
            ParentPhone = input.ParentPhone?.Trim(),
            Status = input.Status,
            CreatedAt = AppTime.Now
        };
        db.Users.Add(student);

        try
        {
            await db.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            db.Entry(student).State = EntityState.Detached;
            return (null, 409, "Không thể tạo học viên (trùng email hoặc mã), vui lòng thử lại");
        }
        return (student, 201, null);
    }

    // Bù trừ: xóa tài khoản vừa tạo khi ghi danh ngay sau đó thất bại (tài khoản mới chưa có ghi danh / phiếu thu nào).
    // Dùng ở POST api/admin/students (có classId) và "Ghi danh" từ yêu cầu tư vấn.
    // Không dùng token của request: client ngắt kết nối giữa chừng vẫn phải dọn.
    public static async Task RemoveCreatedAsync(AppDbContext db, int userId)
    {
        db.ChangeTracker.Clear();
        await db.Users.Where(u => u.Id == userId && u.Role == "student").ExecuteDeleteAsync(CancellationToken.None);
    }

    // Số điện thoại chỉ còn chữ số, "+84xxxxxxxxx" / "84xxxxxxxxx" -> "0xxxxxxxxx" (để so khớp và lưu gọn ≤ 20 ký tự)
    public static string NormalizePhone(string? phone)
    {
        var digits = new string((phone ?? "").Where(char.IsAsciiDigit).ToArray());
        return digits.StartsWith("84") && digits.Length >= 11 ? "0" + digits[2..] : digits;
    }
}
