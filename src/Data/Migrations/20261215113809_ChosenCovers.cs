using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ComicServer.Data.Migrations
{
    /// <inheritdoc />
    public partial class ChosenCovers : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "CoverBookId",
                table: "Series",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "CoverPage",
                table: "Books",
                type: "integer",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "CoverBookId",
                table: "Series");

            migrationBuilder.DropColumn(
                name: "CoverPage",
                table: "Books");
        }
    }
}
