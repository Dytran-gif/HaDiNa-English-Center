using EnglishCenter.Api.Data;
using EnglishCenter.Api.Dtos;
using EnglishCenter.Api.Entities;
using EnglishCenter.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace EnglishCenter.Api.Controllers.Public;

[ApiController, AllowAnonymous, Route("api/public/consultations")]
public class ConsultationsController(AppDbContext db) : ControllerBase
{
    [HttpPost]
    public async Task<IActionResult> Create(ConsultationInput input, CancellationToken ct)
    {
        // Retry of the same submission is acknowledged without returning personal data.
        if (await db.ConsultationRequests.AnyAsync(x => x.SubmissionId == input.SubmissionId, ct))
            return Ok(new { message = "Đã nhận yêu cầu tư vấn." });

        // Lớp khách chọn: phải thuộc đúng khóa, chưa xóa, chưa kết thúc. Tên lớp lấy từ DB, không tin client.
        string? className = null;
        if (input.ClassId is int classId)
        {
            var slug = input.CourseSlug.Trim();
            var today = AppTime.Today;
            className = await db.Classes.AsNoTracking()
                .Where(x => x.Id == classId && x.DeletedAt == null && x.EndDate >= today
                    && x.Course.Slug == slug && x.Course.DeletedAt == null && x.Course.IsPublished)
                .Select(x => x.Name).FirstOrDefaultAsync(ct);
            if (className == null)
                return BadRequest(new { message = "Lớp bạn chọn không còn mở đăng ký. Vui lòng tải lại trang và chọn lớp khác." });
        }
        db.ConsultationRequests.Add(new ConsultationRequest
        {
            SubmissionId = input.SubmissionId, FullName = input.FullName.Trim(), Phone = input.Phone.Trim(),
            Email = input.Email.Trim(), CourseSlug = input.CourseSlug.Trim(), CourseName = input.CourseName.Trim(),
            ClassId = className == null ? null : input.ClassId, ClassName = className, CreatedAt = AppTime.Now
        });
        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException ex) when (ex.InnerException is SqlException { Number: 2601 or 2627 })
        { return Ok(new { message = "Đã nhận yêu cầu tư vấn." }); }
        return StatusCode(201, new { message = "Đã nhận yêu cầu tư vấn." });
    }
}
