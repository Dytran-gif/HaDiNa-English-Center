using EnglishCenter.Api.Entities;
using Microsoft.EntityFrameworkCore;

namespace EnglishCenter.Api.Data;

// Cấu hình bảng thông báo (module thông báo dùng chung Admin / Giáo viên / Học viên).
// Tách file riêng để không đụng phần khác của AppDbContext.
public partial class AppDbContext
{
    public DbSet<Notification> Notifications => Set<Notification>();

    private static void ConfigureNotifications(ModelBuilder b)
    {
        b.Entity<Notification>(e =>
        {
            e.Property(x => x.Role).HasMaxLength(20).IsRequired();
            e.Property(x => x.Type).HasMaxLength(40).IsRequired();
            e.Property(x => x.Detail).HasMaxLength(300);
            e.Property(x => x.Link).HasMaxLength(300);
            e.Property(x => x.DedupeKey).HasMaxLength(120).IsRequired();
            e.HasIndex(x => x.DedupeKey).IsUnique();
            e.HasIndex(x => new { x.UserId, x.Role });

            e.HasOne<User>().WithMany().HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            e.ToTable(t => t.HasCheckConstraint("CK_Notifications_Role",
                "[Role] IN ('admin','teacher','student')"));
        });
    }
}
