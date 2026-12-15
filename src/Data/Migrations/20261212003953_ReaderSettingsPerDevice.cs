using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ComicServer.Data.Migrations
{
    /// <inheritdoc />
    public partial class ReaderSettingsPerDevice : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropPrimaryKey(
                name: "PK_ReaderPreferences",
                table: "ReaderPreferences");

            // Settings saved so far count as the phone's; other kinds of device start from them until they save their own
            migrationBuilder.AddColumn<string>(
                name: "Device",
                table: "ReaderPreferences",
                type: "character varying(32)",
                maxLength: 32,
                nullable: false,
                defaultValue: "Phone");

            migrationBuilder.AddPrimaryKey(
                name: "PK_ReaderPreferences",
                table: "ReaderPreferences",
                columns: new[] { "UserId", "LibraryId", "Device" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropPrimaryKey(
                name: "PK_ReaderPreferences",
                table: "ReaderPreferences");

            migrationBuilder.DropColumn(
                name: "Device",
                table: "ReaderPreferences");

            migrationBuilder.AddPrimaryKey(
                name: "PK_ReaderPreferences",
                table: "ReaderPreferences",
                columns: new[] { "UserId", "LibraryId" });
        }
    }
}
