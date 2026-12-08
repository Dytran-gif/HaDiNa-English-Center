using System.Text;
using EnglishCenter.Api.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using EnglishCenter.Api.Data;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;

var builder = WebApplication.CreateBuilder(args);

// ---- Khóa ký JWT: KHÔNG để trong appsettings.json (file được commit) ----
// Đặt bằng user-secrets (máy dev) hoặc biến môi trường Jwt__Key (máy chủ), tối thiểu 32 byte.
// Máy dev chưa đặt thì tạo khóa ngẫu nhiên tạm thời (khởi động lại API thì phải đăng nhập lại).
var jwtKey = builder.Configuration["Jwt:Key"];
if (string.IsNullOrWhiteSpace(jwtKey) || Encoding.UTF8.GetByteCount(jwtKey) < 32)
{
    if (!builder.Environment.IsDevelopment())
        throw new InvalidOperationException("Thiếu Jwt:Key (>= 32 byte). Đặt biến môi trường Jwt__Key trước khi chạy.");
    jwtKey = Convert.ToBase64String(RandomNumberGenerator.GetBytes(48));
    builder.Configuration["Jwt:Key"] = jwtKey;   // TokenService đọc cùng khóa này
    Console.WriteLine("[Cảnh báo] Chưa đặt Jwt:Key: dùng khóa tạm. Chạy: dotnet user-secrets set \"Jwt:Key\" \"<chuỗi ngẫu nhiên>\"");
}
builder.Services.AddDbContext<AppDbContext>(opt =>
    opt.UseSqlServer(builder.Configuration.GetConnectionString("Default")));
builder.Services.AddScoped<TokenService>();
builder.Services.AddScoped<EnrollmentService>();
builder.Services.AddScoped<PaymentService>();
// Mô phỏng cổng thanh toán QR: phiên 30 giây giữ trong bộ nhớ nên phải là singleton
builder.Services.AddSingleton<QrPaymentSimulator>();
builder.Services.AddScoped<ScheduleService>();

// Lưu file upload (ảnh đại diện...)
builder.Services.AddScoped<FileStorageService>();

// Dọn file bài tập/bài nộp của lớp đã kết thúc quá 30 ngày
builder.Services.AddHostedService<AssignmentFileCleanupService>();

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(opt =>
    {
        opt.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = builder.Configuration["Jwt:Issuer"],
            ValidAudience = builder.Configuration["Jwt:Audience"],
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey))
        };
        opt.Events = new JwtBearerEvents
        {
            OnTokenValidated = async ctx =>
            {
                var db = ctx.HttpContext.RequestServices.GetRequiredService<AppDbContext>();
                var idStr = ctx.Principal?.FindFirst(ClaimTypes.NameIdentifier)?.Value;
                var verStr = ctx.Principal?.FindFirst("tokenVersion")?.Value;

                if (!int.TryParse(idStr, out var id) || !int.TryParse(verStr, out var ver))
                {
                    ctx.Fail("Token không hợp lệ");
                    return;
                }

                var u = await db.Users.AsNoTracking()
                    .Where(x => x.Id == id)
                    .Select(x => new { x.TokenVersion, x.IsLocked, Deleted = x.DeletedAt != null })
                    .FirstOrDefaultAsync();

                if (u == null || u.IsLocked || u.Deleted || u.TokenVersion != ver)
                    ctx.Fail("Token đã bị thu hồi");
            }
        };
    });

// Add services to the container.

builder.Services.AddControllers();

// ---- Chống dò mật khẩu: giới hạn số lần đăng nhập / đăng ký theo địa chỉ IP ----
// 10 lần mỗi phút / IP; vượt thì trả 429 kèm thông báo, chờ hết phút rồi thử lại.
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("auth", http => RateLimitPartition.GetFixedWindowLimiter(
        http.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
    options.OnRejected = async (ctx, ct) =>
    {
        if (ctx.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retry))
            ctx.HttpContext.Response.Headers.RetryAfter = ((int)retry.TotalSeconds).ToString();
        await ctx.HttpContext.Response.WriteAsJsonAsync(
            new { message = "Bạn thử quá nhiều lần. Vui lòng đợi 1 phút rồi thử lại." }, ct);
    };
});
// Learn more about configuring OpenAPI at https://aka.ms/aspnet/openapi
builder.Services.AddOpenApi();

var app = builder.Build();
// Tự dựng database ở máy dev (tạo DB, áp migration còn thiếu, seed + dữ liệu demo).
// Mặc định bật ở Development, tắt ở môi trường khác. Xem Data/DatabaseBootstrapper.cs
await DatabaseBootstrapper.RunAsync(app);

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

// Dev chạy profile http + Vite proxy; redirect sang https làm hỏng proxy nên chỉ bật ngoài Development
if (!app.Environment.IsDevelopment())
    app.UseHttpsRedirection();

// Phục vụ file upload (tài liệu, ảnh đề, audio) tại /uploads/...
app.UseStaticFiles();

app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.Run();
