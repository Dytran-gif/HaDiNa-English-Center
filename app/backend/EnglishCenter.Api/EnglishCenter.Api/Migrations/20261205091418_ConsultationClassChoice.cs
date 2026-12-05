using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EnglishCenter.Api.Migrations
{
    /// <inheritdoc />
    public partial class ConsultationClassChoice : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "ClassId",
                table: "ConsultationRequests",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ClassName",
                table: "ConsultationRequests",
                type: "nvarchar(150)",
                maxLength: 150,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ClassId",
                table: "ConsultationRequests");

            migrationBuilder.DropColumn(
                name: "ClassName",
                table: "ConsultationRequests");
        }
    }
}
