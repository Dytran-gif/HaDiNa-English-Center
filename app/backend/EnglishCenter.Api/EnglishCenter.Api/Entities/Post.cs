namespace EnglishCenter.Api.Entities;

public class Post
{
    public int Id { get; set; }
    public string Title { get; set; } = "";
    public string Slug { get; set; } = "";              // đường dẫn /blog/<slug>, duy nhất
    public string? Category { get; set; }               // danh mục (menu Blog trên header, bộ lọc)
    public string Content { get; set; } = "";
    public string? ThumbnailUrl { get; set; }
    public string Status { get; set; } = "Draft";      // Draft | Published
    public DateTime? PublishedAt { get; set; }
    public DateTime CreatedAt { get; set; }
}