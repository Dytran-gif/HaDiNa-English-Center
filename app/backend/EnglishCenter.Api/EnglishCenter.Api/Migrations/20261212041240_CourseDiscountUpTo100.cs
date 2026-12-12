using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EnglishCenter.Api.Migrations
{
    /// <inheritdoc />
    public partial class CourseDiscountUpTo100 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Courses_Discount",
                table: "Courses");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Courses_Discount",
                table: "Courses",
                sql: "[DiscountPercent] BETWEEN 0 AND 100");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Courses_Discount",
                table: "Courses");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Courses_Discount",
                table: "Courses",
                sql: "[DiscountPercent] BETWEEN 0 AND 50");
        }
    }
}
