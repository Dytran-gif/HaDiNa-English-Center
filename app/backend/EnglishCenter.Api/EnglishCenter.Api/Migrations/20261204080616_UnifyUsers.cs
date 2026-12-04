using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EnglishCenter.Api.Migrations
{
    /// <inheritdoc />
    public partial class UnifyUsers : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // 1) Bỏ FK cũ (đang trỏ tới Students/Teachers) để có thể đổi giá trị cột
            migrationBuilder.DropForeignKey(name: "FK_Assignments_Students", table: "Assignments");
            migrationBuilder.DropForeignKey(name: "FK_Assignments_Teachers", table: "Assignments");
            migrationBuilder.DropForeignKey(name: "FK_Attendances_Students_StudentId", table: "Attendances");
            migrationBuilder.DropForeignKey(name: "FK_Classes_Teachers_TeacherId", table: "Classes");
            migrationBuilder.DropForeignKey(name: "FK_CourseRegistrations_Students_StudentId", table: "CourseRegistrations");
            migrationBuilder.DropForeignKey(name: "FK_Enrollments_Students_StudentId", table: "Enrollments");
            migrationBuilder.DropForeignKey(name: "FK_PublicTeacherProfiles_Teachers_TeacherId", table: "PublicTeacherProfiles");
            migrationBuilder.DropForeignKey(name: "FK_StudentFeedbacks_Students_StudentId", table: "StudentFeedbacks");
            migrationBuilder.DropForeignKey(name: "FK_StudentFeedbacks_Teachers_TeacherId", table: "StudentFeedbacks");
            migrationBuilder.DropForeignKey(name: "FK_TeacherReviews_Students_StudentId", table: "TeacherReviews");
            migrationBuilder.DropForeignKey(name: "FK_TeacherReviews_Teachers_TeacherId", table: "TeacherReviews");

            // 2) Sao lưu 2 bảng cũ (giữ để đối chiếu / khôi phục khi Down)
            migrationBuilder.Sql(@"
IF OBJECT_ID(N'dbo.Students_Backup', N'U') IS NULL SELECT * INTO Students_Backup FROM Students;
IF OBJECT_ID(N'dbo.Teachers_Backup', N'U') IS NULL SELECT * INTO Teachers_Backup FROM Teachers;
");

            // 3) Thêm các cột hồ sơ vào Users
            migrationBuilder.AddColumn<string>(name: "Address", table: "Users", type: "nvarchar(300)", maxLength: 300, nullable: true);
            migrationBuilder.AddColumn<string>(name: "Code", table: "Users", type: "nvarchar(10)", maxLength: 10, nullable: true);
            migrationBuilder.AddColumn<DateOnly>(name: "DateOfBirth", table: "Users", type: "date", nullable: true);
            migrationBuilder.AddColumn<string>(name: "Degree", table: "Users", type: "nvarchar(200)", maxLength: 200, nullable: true);
            migrationBuilder.AddColumn<DateTime>(name: "DeletedAt", table: "Users", type: "datetime2", nullable: true);
            migrationBuilder.AddColumn<DateOnly>(name: "HireDate", table: "Users", type: "date", nullable: true);
            migrationBuilder.AddColumn<string>(name: "ParentName", table: "Users", type: "nvarchar(150)", maxLength: 150, nullable: true);
            migrationBuilder.AddColumn<string>(name: "ParentPhone", table: "Users", type: "nvarchar(20)", maxLength: 20, nullable: true);
            migrationBuilder.AddColumn<string>(name: "Specialty", table: "Users", type: "nvarchar(100)", maxLength: 100, nullable: true);
            migrationBuilder.AddColumn<string>(name: "Status", table: "Users", type: "nvarchar(20)", maxLength: 20, nullable: true);
            migrationBuilder.AddColumn<string>(name: "TeachingExperience", table: "Users", type: "nvarchar(1000)", maxLength: 1000, nullable: true);

            // 4) Chép hồ sơ Students/Teachers sang Users
            migrationBuilder.Sql(@"
UPDATE u SET
    Code = s.Code,
    FullName = COALESCE(NULLIF(u.FullName, N''), s.FullName),
    Phone = COALESCE(NULLIF(u.Phone, N''), s.Phone),
    DateOfBirth = s.DateOfBirth, Address = s.Address, ParentName = s.ParentName,
    ParentPhone = s.ParentPhone, Status = s.Status, DeletedAt = s.DeletedAt
FROM Users u JOIN Students s ON s.UserId = u.Id;

UPDATE u SET
    FullName = COALESCE(NULLIF(u.FullName, N''), t.FullName),
    Phone = COALESCE(NULLIF(u.Phone, N''), t.Phone),
    Specialty = t.Specialty, Degree = t.Degree, TeachingExperience = t.TeachingExperience,
    HireDate = t.HireDate, Status = t.Status
FROM Users u JOIN Teachers t ON t.UserId = u.Id;
");

            // 5) Đổi mọi khóa ngoại StudentId/TeacherId sang UserId tương ứng
            migrationBuilder.Sql(@"
UPDATE e SET e.StudentId = s.UserId FROM Enrollments e JOIN Students s ON s.Id = e.StudentId;
UPDATE a SET a.StudentId = s.UserId FROM Attendances a JOIN Students s ON s.Id = a.StudentId;
UPDATE r SET r.StudentId = s.UserId FROM CourseRegistrations r JOIN Students s ON s.Id = r.StudentId;
UPDATE f SET f.StudentId = s.UserId FROM StudentFeedbacks f JOIN Students s ON s.Id = f.StudentId;
UPDATE f SET f.TeacherId = t.UserId FROM StudentFeedbacks f JOIN Teachers t ON t.Id = f.TeacherId;
UPDATE v SET v.StudentId = s.UserId FROM TeacherReviews v JOIN Students s ON s.Id = v.StudentId;
UPDATE v SET v.TeacherId = t.UserId FROM TeacherReviews v JOIN Teachers t ON t.Id = v.TeacherId;
UPDATE a SET a.StudentId = s.UserId FROM Assignments a JOIN Students s ON s.Id = a.StudentId WHERE a.StudentId IS NOT NULL;
UPDATE a SET a.TeacherId = t.UserId FROM Assignments a JOIN Teachers t ON t.Id = a.TeacherId;
UPDATE c SET c.TeacherId = t.UserId FROM Classes c JOIN Teachers t ON t.Id = c.TeacherId;
UPDATE p SET p.TeacherId = t.UserId FROM PublicTeacherProfiles p JOIN Teachers t ON t.Id = p.TeacherId WHERE p.TeacherId IS NOT NULL;
");

            // 6) Index + check constraint trên Users
            migrationBuilder.CreateIndex(name: "IX_Users_Code", table: "Users", column: "Code", unique: true, filter: "[Code] IS NOT NULL");
            migrationBuilder.AddCheckConstraint(name: "CK_Users_Status", table: "Users",
                sql: "[Status] IS NULL OR [Status] IN ('Studying','OnHold','Dropped','Teaching','OnLeave')");
            // Chỉ khi bảng Notifications đã có (DB cũ). DB mới chưa có bảng thì migration AddNotifications
            // (chạy ngay sau) tạo bảng kèm đúng constraint này; không có IF thì migration này lỗi trên DB mới.
            migrationBuilder.Sql(@"
IF OBJECT_ID(N'dbo.Notifications', N'U') IS NOT NULL
BEGIN
    IF OBJECT_ID(N'CK_Notifications_Role', N'C') IS NOT NULL ALTER TABLE [Notifications] DROP CONSTRAINT [CK_Notifications_Role];
    ALTER TABLE [Notifications] ADD CONSTRAINT [CK_Notifications_Role] CHECK ([Role] IN ('admin','teacher','student'));
END;
");

            // 7) FK mới trỏ về Users
            migrationBuilder.AddForeignKey(name: "FK_Assignments_Students", table: "Assignments", column: "StudentId", principalTable: "Users", principalColumn: "Id", onDelete: ReferentialAction.Restrict);
            migrationBuilder.AddForeignKey(name: "FK_Assignments_Teachers", table: "Assignments", column: "TeacherId", principalTable: "Users", principalColumn: "Id", onDelete: ReferentialAction.Restrict);
            migrationBuilder.AddForeignKey(name: "FK_Attendances_Users_StudentId", table: "Attendances", column: "StudentId", principalTable: "Users", principalColumn: "Id", onDelete: ReferentialAction.Cascade);
            migrationBuilder.AddForeignKey(name: "FK_Classes_Users_TeacherId", table: "Classes", column: "TeacherId", principalTable: "Users", principalColumn: "Id", onDelete: ReferentialAction.Restrict);
            migrationBuilder.AddForeignKey(name: "FK_CourseRegistrations_Users_StudentId", table: "CourseRegistrations", column: "StudentId", principalTable: "Users", principalColumn: "Id", onDelete: ReferentialAction.Restrict);
            migrationBuilder.AddForeignKey(name: "FK_Enrollments_Users_StudentId", table: "Enrollments", column: "StudentId", principalTable: "Users", principalColumn: "Id", onDelete: ReferentialAction.Restrict);
            migrationBuilder.AddForeignKey(name: "FK_PublicTeacherProfiles_Users_TeacherId", table: "PublicTeacherProfiles", column: "TeacherId", principalTable: "Users", principalColumn: "Id", onDelete: ReferentialAction.SetNull);
            migrationBuilder.AddForeignKey(name: "FK_StudentFeedbacks_Users_StudentId", table: "StudentFeedbacks", column: "StudentId", principalTable: "Users", principalColumn: "Id", onDelete: ReferentialAction.Restrict);
            migrationBuilder.AddForeignKey(name: "FK_StudentFeedbacks_Users_TeacherId", table: "StudentFeedbacks", column: "TeacherId", principalTable: "Users", principalColumn: "Id", onDelete: ReferentialAction.Restrict);
            migrationBuilder.AddForeignKey(name: "FK_TeacherReviews_Users_StudentId", table: "TeacherReviews", column: "StudentId", principalTable: "Users", principalColumn: "Id", onDelete: ReferentialAction.Restrict);
            migrationBuilder.AddForeignKey(name: "FK_TeacherReviews_Users_TeacherId", table: "TeacherReviews", column: "TeacherId", principalTable: "Users", principalColumn: "Id", onDelete: ReferentialAction.Restrict);

            // 8) Bỏ 2 bảng cũ (dữ liệu đã chuyển + backup còn nguyên)
            migrationBuilder.DropTable(name: "Students");
            migrationBuilder.DropTable(name: "Teachers");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Bỏ FK mới (trỏ Users)
            migrationBuilder.DropForeignKey(name: "FK_Assignments_Students", table: "Assignments");
            migrationBuilder.DropForeignKey(name: "FK_Assignments_Teachers", table: "Assignments");
            migrationBuilder.DropForeignKey(name: "FK_Attendances_Users_StudentId", table: "Attendances");
            migrationBuilder.DropForeignKey(name: "FK_Classes_Users_TeacherId", table: "Classes");
            migrationBuilder.DropForeignKey(name: "FK_CourseRegistrations_Users_StudentId", table: "CourseRegistrations");
            migrationBuilder.DropForeignKey(name: "FK_Enrollments_Users_StudentId", table: "Enrollments");
            migrationBuilder.DropForeignKey(name: "FK_PublicTeacherProfiles_Users_TeacherId", table: "PublicTeacherProfiles");
            migrationBuilder.DropForeignKey(name: "FK_StudentFeedbacks_Users_StudentId", table: "StudentFeedbacks");
            migrationBuilder.DropForeignKey(name: "FK_StudentFeedbacks_Users_TeacherId", table: "StudentFeedbacks");
            migrationBuilder.DropForeignKey(name: "FK_TeacherReviews_Users_StudentId", table: "TeacherReviews");
            migrationBuilder.DropForeignKey(name: "FK_TeacherReviews_Users_TeacherId", table: "TeacherReviews");

            migrationBuilder.DropIndex(name: "IX_Users_Code", table: "Users");
            migrationBuilder.DropCheckConstraint(name: "CK_Users_Status", table: "Users");

            // Tạo lại 2 bảng cũ
            migrationBuilder.CreateTable(
                name: "Students",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false).Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<int>(type: "int", nullable: false),
                    Address = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: true),
                    Code = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false, defaultValueSql: "SYSUTCDATETIME()"),
                    DateOfBirth = table.Column<DateOnly>(type: "date", nullable: true),
                    DeletedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    FullName = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    ParentName = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: true),
                    ParentPhone = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: true),
                    Phone = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Students", x => x.Id);
                    table.CheckConstraint("CK_Students_Status", "[Status] IN ('Studying','OnHold','Dropped')");
                    table.ForeignKey(name: "FK_Students_Users_UserId", column: x => x.UserId, principalTable: "Users", principalColumn: "Id", onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Teachers",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false).Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<int>(type: "int", nullable: false),
                    Degree = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    FullName = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    HireDate = table.Column<DateOnly>(type: "date", nullable: true),
                    Phone = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Specialty = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    TeachingExperience = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Teachers", x => x.Id);
                    table.CheckConstraint("CK_Teachers_Status", "[Status] IN ('Teaching','OnLeave')");
                    table.ForeignKey(name: "FK_Teachers_Users_UserId", column: x => x.UserId, principalTable: "Users", principalColumn: "Id", onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(name: "IX_Students_Code", table: "Students", column: "Code", unique: true);
            migrationBuilder.CreateIndex(name: "IX_Students_UserId", table: "Students", column: "UserId", unique: true);
            migrationBuilder.CreateIndex(name: "IX_Teachers_UserId", table: "Teachers", column: "UserId", unique: true);

            // Khôi phục dữ liệu từ bảng backup (giữ nguyên Id cũ) rồi đổi FK ngược lại
            migrationBuilder.Sql(@"
IF OBJECT_ID(N'dbo.Students_Backup', N'U') IS NOT NULL
BEGIN
    SET IDENTITY_INSERT Students ON;
    INSERT INTO Students (Id, UserId, Address, Code, CreatedAt, DateOfBirth, DeletedAt, FullName, ParentName, ParentPhone, Phone, Status)
    SELECT Id, UserId, Address, Code, CreatedAt, DateOfBirth, DeletedAt, FullName, ParentName, ParentPhone, Phone, Status FROM Students_Backup;
    SET IDENTITY_INSERT Students OFF;
END;
IF OBJECT_ID(N'dbo.Teachers_Backup', N'U') IS NOT NULL
BEGIN
    SET IDENTITY_INSERT Teachers ON;
    INSERT INTO Teachers (Id, UserId, Degree, FullName, HireDate, Phone, Specialty, Status, TeachingExperience)
    SELECT Id, UserId, Degree, FullName, HireDate, Phone, Specialty, Status, TeachingExperience FROM Teachers_Backup;
    SET IDENTITY_INSERT Teachers OFF;
END;

UPDATE e SET e.StudentId = s.Id FROM Enrollments e JOIN Students s ON s.UserId = e.StudentId;
UPDATE a SET a.StudentId = s.Id FROM Attendances a JOIN Students s ON s.UserId = a.StudentId;
UPDATE r SET r.StudentId = s.Id FROM CourseRegistrations r JOIN Students s ON s.UserId = r.StudentId;
UPDATE f SET f.StudentId = s.Id FROM StudentFeedbacks f JOIN Students s ON s.UserId = f.StudentId;
UPDATE f SET f.TeacherId = t.Id FROM StudentFeedbacks f JOIN Teachers t ON t.UserId = f.TeacherId;
UPDATE v SET v.StudentId = s.Id FROM TeacherReviews v JOIN Students s ON s.UserId = v.StudentId;
UPDATE v SET v.TeacherId = t.Id FROM TeacherReviews v JOIN Teachers t ON t.UserId = v.TeacherId;
UPDATE a SET a.StudentId = s.Id FROM Assignments a JOIN Students s ON s.UserId = a.StudentId WHERE a.StudentId IS NOT NULL;
UPDATE a SET a.TeacherId = t.Id FROM Assignments a JOIN Teachers t ON t.UserId = a.TeacherId;
UPDATE c SET c.TeacherId = t.Id FROM Classes c JOIN Teachers t ON t.UserId = c.TeacherId;
UPDATE p SET p.TeacherId = t.Id FROM PublicTeacherProfiles p JOIN Teachers t ON t.UserId = p.TeacherId WHERE p.TeacherId IS NOT NULL;
");

            // FK cũ
            migrationBuilder.AddForeignKey(name: "FK_Assignments_Students", table: "Assignments", column: "StudentId", principalTable: "Students", principalColumn: "Id", onDelete: ReferentialAction.Restrict);
            migrationBuilder.AddForeignKey(name: "FK_Assignments_Teachers", table: "Assignments", column: "TeacherId", principalTable: "Teachers", principalColumn: "Id", onDelete: ReferentialAction.Restrict);
            migrationBuilder.AddForeignKey(name: "FK_Attendances_Students_StudentId", table: "Attendances", column: "StudentId", principalTable: "Students", principalColumn: "Id", onDelete: ReferentialAction.Cascade);
            migrationBuilder.AddForeignKey(name: "FK_Classes_Teachers_TeacherId", table: "Classes", column: "TeacherId", principalTable: "Teachers", principalColumn: "Id", onDelete: ReferentialAction.Restrict);
            migrationBuilder.AddForeignKey(name: "FK_CourseRegistrations_Students_StudentId", table: "CourseRegistrations", column: "StudentId", principalTable: "Students", principalColumn: "Id", onDelete: ReferentialAction.Restrict);
            migrationBuilder.AddForeignKey(name: "FK_Enrollments_Students_StudentId", table: "Enrollments", column: "StudentId", principalTable: "Students", principalColumn: "Id", onDelete: ReferentialAction.Restrict);
            migrationBuilder.AddForeignKey(name: "FK_PublicTeacherProfiles_Teachers_TeacherId", table: "PublicTeacherProfiles", column: "TeacherId", principalTable: "Teachers", principalColumn: "Id", onDelete: ReferentialAction.SetNull);
            migrationBuilder.AddForeignKey(name: "FK_StudentFeedbacks_Students_StudentId", table: "StudentFeedbacks", column: "StudentId", principalTable: "Students", principalColumn: "Id", onDelete: ReferentialAction.Restrict);
            migrationBuilder.AddForeignKey(name: "FK_StudentFeedbacks_Teachers_TeacherId", table: "StudentFeedbacks", column: "TeacherId", principalTable: "Teachers", principalColumn: "Id", onDelete: ReferentialAction.Restrict);
            migrationBuilder.AddForeignKey(name: "FK_TeacherReviews_Students_StudentId", table: "TeacherReviews", column: "StudentId", principalTable: "Students", principalColumn: "Id", onDelete: ReferentialAction.Restrict);
            migrationBuilder.AddForeignKey(name: "FK_TeacherReviews_Teachers_TeacherId", table: "TeacherReviews", column: "TeacherId", principalTable: "Teachers", principalColumn: "Id", onDelete: ReferentialAction.Restrict);

            // Bỏ cột hồ sơ khỏi Users
            migrationBuilder.DropColumn(name: "Address", table: "Users");
            migrationBuilder.DropColumn(name: "Code", table: "Users");
            migrationBuilder.DropColumn(name: "DateOfBirth", table: "Users");
            migrationBuilder.DropColumn(name: "Degree", table: "Users");
            migrationBuilder.DropColumn(name: "DeletedAt", table: "Users");
            migrationBuilder.DropColumn(name: "HireDate", table: "Users");
            migrationBuilder.DropColumn(name: "ParentName", table: "Users");
            migrationBuilder.DropColumn(name: "ParentPhone", table: "Users");
            migrationBuilder.DropColumn(name: "Specialty", table: "Users");
            migrationBuilder.DropColumn(name: "Status", table: "Users");
            migrationBuilder.DropColumn(name: "TeachingExperience", table: "Users");
        }
    }
}
