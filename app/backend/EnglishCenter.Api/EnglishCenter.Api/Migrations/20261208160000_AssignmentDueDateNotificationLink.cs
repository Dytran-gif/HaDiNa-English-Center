using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EnglishCenter.Api.Migrations
{
    /// <summary>
    /// Bài tập: hạn nộp (DueAt), lần sửa cuối (UpdatedAt), khóa ngoại bài nộp -> bài tập gốc (AssignmentId).
    /// Thông báo: đường dẫn riêng của từng thông báo (Link) để bấm vào mở đúng nơi.
    /// </summary>
    public partial class AssignmentDueDateNotificationLink : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "DueAt",
                table: "Assignments",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "UpdatedAt",
                table: "Assignments",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Link",
                table: "Notifications",
                type: "nvarchar(300)",
                maxLength: 300,
                nullable: true);

            // Bài nộp trỏ tới bài tập không còn tồn tại (dữ liệu cũ) -> bỏ liên kết trước khi tạo khóa ngoại
            migrationBuilder.Sql(
                "UPDATE a SET AssignmentId = NULL FROM Assignments a " +
                "WHERE a.AssignmentId IS NOT NULL AND NOT EXISTS (SELECT 1 FROM Assignments g WHERE g.Id = a.AssignmentId)");

            migrationBuilder.CreateIndex(
                name: "IX_Assignments_AssignmentId",
                table: "Assignments",
                column: "AssignmentId");

            migrationBuilder.AddForeignKey(
                name: "FK_Assignments_Assignments",
                table: "Assignments",
                column: "AssignmentId",
                principalTable: "Assignments",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Assignments_Assignments",
                table: "Assignments");

            migrationBuilder.DropIndex(
                name: "IX_Assignments_AssignmentId",
                table: "Assignments");

            migrationBuilder.DropColumn(
                name: "DueAt",
                table: "Assignments");

            migrationBuilder.DropColumn(
                name: "UpdatedAt",
                table: "Assignments");

            migrationBuilder.DropColumn(
                name: "Link",
                table: "Notifications");
        }
    }
}
