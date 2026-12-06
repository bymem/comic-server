using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ComicServer.Data.Migrations
{
    /// <inheritdoc />
    public partial class UserAccess : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "AgeLimit",
                table: "Users",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "AvatarUpdatedAt",
                table: "Users",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "HideUnrated",
                table: "Users",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "AgeRatingOverride",
                table: "Series",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "FileMinimumAge",
                table: "Books",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "MinimumAge",
                table: "Books",
                type: "integer",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "UserHiddenLibraries",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    LibraryId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_UserHiddenLibraries", x => new { x.UserId, x.LibraryId });
                    table.ForeignKey(
                        name: "FK_UserHiddenLibraries_Libraries_LibraryId",
                        column: x => x.LibraryId,
                        principalTable: "Libraries",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_UserHiddenLibraries_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_UserHiddenLibraries_LibraryId",
                table: "UserHiddenLibraries",
                column: "LibraryId");

            // Books scanned before this version: read their age rating from the metadata already stored
            migrationBuilder.Sql(ComicServer.Media.AgeRatings.BackfillSql());
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "UserHiddenLibraries");

            migrationBuilder.DropColumn(
                name: "AgeLimit",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "AvatarUpdatedAt",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "HideUnrated",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "AgeRatingOverride",
                table: "Series");

            migrationBuilder.DropColumn(
                name: "FileMinimumAge",
                table: "Books");

            migrationBuilder.DropColumn(
                name: "MinimumAge",
                table: "Books");
        }
    }
}
