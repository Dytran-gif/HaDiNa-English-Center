using System.ComponentModel.DataAnnotations;
using System.Text.RegularExpressions;

namespace EnglishCenter.Api.Dtos;

// Số điện thoại cá nhân (học viên, phụ huynh, giáo viên, admin, khách tư vấn): đúng 10 chữ số, bắt đầu bằng 0, vd 0912345678.
// Bỏ khoảng trắng hai đầu trước khi kiểm. Rỗng / null = hợp lệ: trường bắt buộc đã có [Required].
// FE kiểm cùng luật ở src/utils/inputFormat.ts. KHÔNG dùng cho số của trung tâm (Cài đặt): hotline / máy bàn có thể 8 hoặc 11 số.
[AttributeUsage(AttributeTargets.Property)]
public sealed partial class VnPhoneAttribute() : ValidationAttribute("Số điện thoại phải gồm đúng 10 chữ số, bắt đầu bằng 0")
{
    public override bool IsValid(object? value) =>
        value is null || (value is string s && (string.IsNullOrWhiteSpace(s) || Pattern().IsMatch(s.Trim())));

    [GeneratedRegex("^0[0-9]{9}$")]
    private static partial Regex Pattern();
}
