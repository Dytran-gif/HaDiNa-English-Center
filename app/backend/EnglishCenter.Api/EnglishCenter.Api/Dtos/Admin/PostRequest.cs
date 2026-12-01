using System.ComponentModel.DataAnnotations;

namespace EnglishCenter.Api.Dtos.Admin;

// Tạo / sửa bài viết blog (Admin). Nội dung là danh sách đoạn văn bản thuần (không HTML).
public class PostRequest : IValidatableObject
{
    [Required(ErrorMessage = "Tiêu đề là bắt buộc")]
    [StringLength(250, ErrorMessage = "Tiêu đề tối đa 250 ký tự")]
    public string Title { get; set; } = "";

    // Mỗi phần tử là một đoạn văn
    public List<string> Content { get; set; } = new();

    [RegularExpression("^(Draft|Published)$", ErrorMessage = "Trạng thái phải là Draft hoặc Published")]
    public string Status { get; set; } = "Draft";

    [StringLength(100, ErrorMessage = "Danh mục tối đa 100 ký tự")]
    public string? Category { get; set; }

    // null = bỏ ảnh bìa. Chỉ nhận ảnh đã tải lên (/uploads/posts/...) hoặc link http(s)
    [StringLength(500)]
    public string? ThumbnailUrl { get; set; }

    // Bỏ trống thì tạo từ tiêu đề
    [StringLength(200)]
    public string? Slug { get; set; }

    // Bỏ trống thì lấy ngày đăng lần đầu (dùng khi nhập lại bài cũ)
    public DateOnly? PublishedAt { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext context)
    {
        if (Status == "Published" && !Content.Any(p => !string.IsNullOrWhiteSpace(p)))
            yield return new ValidationResult("Nội dung không được để trống khi đăng bài", [nameof(Content)]);
        if (string.Join("\n\n", Content).Length > 50_000)
            yield return new ValidationResult("Nội dung tối đa 50.000 ký tự", [nameof(Content)]);
        if (ThumbnailUrl is { Length: > 0 } url && !PostRules.IsAllowedThumbnail(url))
            yield return new ValidationResult("Ảnh bìa không hợp lệ", [nameof(ThumbnailUrl)]);
    }
}

public static class PostRules
{
    public static bool IsAllowedThumbnail(string url) =>
        url.StartsWith("/uploads/posts/", StringComparison.Ordinal)
        || (Uri.TryCreate(url, UriKind.Absolute, out var u) && (u.Scheme == Uri.UriSchemeHttp || u.Scheme == Uri.UriSchemeHttps));

    // Lưu: đoạn cách nhau 1 dòng trống. Đọc: tách lại thành danh sách đoạn.
    public static string JoinContent(IEnumerable<string> paragraphs) =>
        string.Join("\n\n", paragraphs.Select(p => p.Trim()).Where(p => p.Length > 0));

    public static List<string> SplitContent(string content) =>
        content.Split("\n\n", StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList();
}
