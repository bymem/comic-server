using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ComicServer.Data.Migrations
{
    /// <inheritdoc />
    public partial class NestedSeries : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Kind",
                table: "Series",
                type: "character varying(32)",
                maxLength: 32,
                nullable: false,
                // Existing rows are plain folders of books; the next scan sorts out parents and one-shots
                defaultValue: "Series");

            migrationBuilder.AddColumn<Guid>(
                name: "ParentId",
                table: "Series",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Series_ParentId",
                table: "Series",
                column: "ParentId");

            migrationBuilder.AddForeignKey(
                name: "FK_Series_Series_ParentId",
                table: "Series",
                column: "ParentId",
                principalTable: "Series",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Series_Series_ParentId",
                table: "Series");

            migrationBuilder.DropIndex(
                name: "IX_Series_ParentId",
                table: "Series");

            migrationBuilder.DropColumn(
                name: "Kind",
                table: "Series");

            migrationBuilder.DropColumn(
                name: "ParentId",
                table: "Series");
        }
    }
}
