using EnglishCenter.Api.Data;
using EnglishCenter.Api.Dtos.Admin;
using EnglishCenter.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EnglishCenter.Api.Controllers.Public;

// Blog công khai: chỉ bài đã đăng (Published) và đã tới ngày đăng.
[ApiController]
[AllowAnonymous]
[Route("api/public/posts")]
public class PostsController(AppDbContext db) : ControllerBase
{
    // GET api/public/posts
    [HttpGet]
    public async Task<IActionResult> List(CancellationToken ct)
    {
        var now = AppTime.Now;
        var rows = await db.Posts.AsNoTracking()
            .Where(p => p.Status == "Published" && p.PublishedAt != null && p.PublishedAt <= now)
            .OrderByDescending(p => p.PublishedAt).ThenByDescending(p => p.Id)
            .ToListAsync(ct);
        return Ok(rows.Select(p => new
        {
            p.Id, p.Slug, p.Title, p.Category, p.ThumbnailUrl,
            PublishedAt = DateOnly.FromDateTime(p.PublishedAt!.Value),
            Content = PostRules.SplitContent(p.Content),
        }));
    }

    // GET api/public/posts/{slug}
    [HttpGet("{slug}")]
    public async Task<IActionResult> Get(string slug, CancellationToken ct)
    {
        var now = AppTime.Now;
        var p = await db.Posts.AsNoTracking()
            .FirstOrDefaultAsync(x => x.Slug == slug && x.Status == "Published" && x.PublishedAt != null && x.PublishedAt <= now, ct);
        if (p == null) return NotFound(new { message = "Không tìm thấy bài viết" });
        return Ok(new
        {
            p.Id, p.Slug, p.Title, p.Category, p.ThumbnailUrl,
            PublishedAt = DateOnly.FromDateTime(p.PublishedAt!.Value),
            Content = PostRules.SplitContent(p.Content),
        });
    }
}
