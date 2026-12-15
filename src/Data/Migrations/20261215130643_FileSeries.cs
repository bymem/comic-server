using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ComicServer.Data.Migrations
{
    /// <inheritdoc />
    public partial class FileSeries : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "FileSeries",
                table: "BookMetadata",
                type: "text",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "FileSeries",
                table: "BookMetadata");
        }
    }
}
