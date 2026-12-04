using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EnglishCenter.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddNotifications : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Bảng thông báo dùng chung 3 module (sinh tự động từ sự kiện sẵn có, xem NotificationService).
            // Viết SQL có kiểm tra tồn tại để chạy lại an toàn trên DB đã có bảng.
            migrationBuilder.Sql(@"
IF OBJECT_ID(N'dbo.Notifications', N'U') IS NULL
BEGIN
    CREATE TABLE [Notifications] (
        [Id] int NOT NULL IDENTITY,
        [UserId] int NOT NULL,
        [Role] nvarchar(20) NOT NULL,
        [Type] nvarchar(40) NOT NULL,
        [Detail] nvarchar(300) NULL,
        [OccurredAt] datetime2 NOT NULL,
        [ReadAt] datetime2 NULL,
        [DedupeKey] nvarchar(120) NOT NULL,
        CONSTRAINT [PK_Notifications] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Notifications_Role] CHECK ([Role] IN ('admin','teacher','student')),
        CONSTRAINT [FK_Notifications_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE CASCADE
    );
    CREATE UNIQUE INDEX [IX_Notifications_DedupeKey] ON [Notifications] ([DedupeKey]);
    CREATE INDEX [IX_Notifications_UserId_Role] ON [Notifications] ([UserId], [Role]);
END;
");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"IF OBJECT_ID(N'dbo.Notifications', N'U') IS NOT NULL DROP TABLE [Notifications];");
        }
    }
}
