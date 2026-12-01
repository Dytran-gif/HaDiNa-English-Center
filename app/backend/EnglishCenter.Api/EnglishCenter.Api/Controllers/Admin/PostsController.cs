using EnglishCenter.Api.Data;
using EnglishCenter.Api.Dtos.Admin;
using EnglishCenter.Api.Entities;
using EnglishCenter.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EnglishCenter.Api.Controllers.Admin;

// Quản lý bài viết blog (plan 21). Trang Blog công khai đọc bài Published qua api/public/posts.
[ApiController]
[Route("api/admin/posts")]
[Authorize(Roles = "admin")]
public class PostsController(AppDbContext db, FileStorageService files) : ControllerBase
{
    private static object ToDto(Post p) => new
    {
        p.Id, p.Title, p.Slug, p.Category, p.Status, p.ThumbnailUrl,
        Content = PostRules.SplitContent(p.Content),
        PublishedAt = p.PublishedAt.HasValue ? DateOnly.FromDateTime(p.PublishedAt.Value) : (DateOnly?)null,
        p.CreatedAt,
    };

    // GET api/admin/posts?search=&status=Draft|Published&page=1&pageSize=10
    [HttpGet]
    public async Task<IActionResult> List([FromQuery] string? search, [FromQuery] string? status, int page = 1, int pageSize = 10, CancellationToken ct = default)
    {
        page = Math.Max(1, page); pageSize = Math.Clamp(pageSize, 1, 100);
        if (search?.Length > 200) return BadRequest(new { message = "Từ khóa tối đa 200 ký tự." });
        var query = db.Posts.AsNoTracking().WhereContains(search, x => x.Title);
        if (status is "Draft" or "Published") query = query.Where(x => x.Status == status);
        var total = await query.CountAsync(ct);
        var totalPages = Math.Max(1, (int)Math.Ceiling(total / (double)pageSize));
        page = Math.Min(page, totalPages);
        var rows = await query.OrderByDescending(x => x.PublishedAt ?? x.CreatedAt).ThenByDescending(x => x.Id)
            .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        return Ok(new { items = rows.Select(ToDto), total, page, pageSize, totalPages });
    }

    // GET api/admin/posts/categories - danh mục đang dùng (gợi ý khi soạn bài)
    [HttpGet("categories")]
    public async Task<IActionResult> Categories(CancellationToken ct) =>
        Ok(await db.Posts.AsNoTracking().Where(x => x.Category != null && x.Category != "")
            .Select(x => x.Category!).Distinct().OrderBy(x => x).ToListAsync(ct));

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Get(int id, CancellationToken ct)
    {
        var p = await db.Posts.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
        return p == null ? NotFound(new { message = "Không tìm thấy bài viết" }) : Ok(ToDto(p));
    }

    [HttpPost]
    public async Task<IActionResult> Create(PostRequest req, CancellationToken ct)
    {
        var p = new Post { CreatedAt = AppTime.Now };
        var error = await ApplyAsync(p, req, ct);
        if (error != null) return Conflict(new { message = error });
        db.Posts.Add(p);
        await db.SaveChangesAsync(ct);
        return StatusCode(201, ToDto(p));
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, PostRequest req, CancellationToken ct)
    {
        var p = await db.Posts.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (p == null) return NotFound(new { message = "Không tìm thấy bài viết" });
        var error = await ApplyAsync(p, req, ct);
        if (error != null) return Conflict(new { message = error });
        await db.SaveChangesAsync(ct);
        return Ok(ToDto(p));
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var p = await db.Posts.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (p == null) return NotFound(new { message = "Không tìm thấy bài viết" });
        db.Posts.Remove(p);
        await db.SaveChangesAsync(ct);
        return Ok(new { message = "Đã xóa bài viết" });
    }

    // POST api/admin/posts/thumbnail (multipart, field "file") -> { url } để gán vào ThumbnailUrl
    [HttpPost("thumbnail"), RequestSizeLimit(3 * 1024 * 1024)]
    public async Task<IActionResult> UploadThumbnail(IFormFile? file)
    {
        if (file == null || file.Length == 0) return BadRequest(new { message = "Chưa chọn ảnh" });
        var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (ext is not (".jpg" or ".jpeg" or ".png" or ".webp") || file.Length > 2 * 1024 * 1024)
            return BadRequest(new { message = "Chọn ảnh JPG, PNG hoặc WebP không quá 2 MB" });
        var invalid = FileStorageService.Validate(file, "posts");
        if (invalid != null) return BadRequest(new { message = invalid });
        var stored = await files.SaveAsync(file, "posts");
        return Ok(new { url = stored.Url });
    }

    // Gán dữ liệu từ request; trả câu lỗi nếu slug bị trùng
    private async Task<string?> ApplyAsync(Post p, PostRequest req, CancellationToken ct)
    {
        var title = req.Title.Trim();
        var slug = Codes.Slugify(string.IsNullOrWhiteSpace(req.Slug) ? title : req.Slug);
        if (slug.Length == 0) slug = "bai-viet";
        if (!string.IsNullOrWhiteSpace(req.Slug))
        {
            if (await db.Posts.AnyAsync(x => x.Slug == slug && x.Id != p.Id, ct)) return $"Đường dẫn \"{slug}\" đã được dùng cho bài khác";
        }
        else if (p.Id == 0 || p.Slug.Length == 0)
        {
            var baseSlug = slug;   // tạo tự động từ tiêu đề: trùng thì thêm -2, -3...
            for (var i = 2; await db.Posts.AnyAsync(x => x.Slug == slug && x.Id != p.Id, ct); i++) slug = $"{baseSlug}-{i}";
        }
        else slug = p.Slug;        // sửa bài: giữ đường dẫn cũ để link không bị gãy

        p.Title = title;
        p.Slug = slug;
        p.Category = string.IsNullOrWhiteSpace(req.Category) ? null : req.Category.Trim();
        p.Content = PostRules.JoinContent(req.Content);
        p.ThumbnailUrl = string.IsNullOrWhiteSpace(req.ThumbnailUrl) ? null : req.ThumbnailUrl;
        p.Status = req.Status;
        if (req.Status == "Published")
            p.PublishedAt = req.PublishedAt?.ToDateTime(TimeOnly.MinValue) ?? p.PublishedAt ?? AppTime.Now;
        else
            p.PublishedAt = null;   // nháp: không hiện trên trang công khai
        return null;
    }
}
