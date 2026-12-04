using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EnglishCenter.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddUserTargetBand : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "TargetBand",
                table: "Users",
                type: "decimal(3,1)",
                precision: 3,
                scale: 1,
                nullable: true);

            // Chép giá trị TargetBand còn sót trong bảng Students cũ (nếu có)
            migrationBuilder.Sql(@"
IF OBJECT_ID(N'dbo.Students_Backup', N'U') IS NOT NULL
    UPDATE u SET TargetBand = s.TargetBand
    FROM Users u JOIN Students_Backup s ON s.UserId = u.Id
    WHERE s.TargetBand IS NOT NULL;
");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "TargetBand",
                table: "Users");
        }
    }
}
