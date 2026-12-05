using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Models;
using ComicServer.Models.ModelsDal;
using ComicServer.Models.ModelsDto;
using Microsoft.EntityFrameworkCore;

namespace ComicServer.Services;

/// <summary>The user's own bookmarks (spec 4.8). Nobody else sees them.</summary>
public class BookmarkService : ContextService
{
    private readonly AppDbContext _db;
    private readonly EpubService _epub;

    public BookmarkService(AppDbContext db, EpubService epub)
    {
        _db = db;
        _epub = epub;
    }

    /// <summary>A book's bookmarks in page order.</summary>
    public async Task<List<BookmarkDto>> ListAsync(Guid userId, Guid bookId)
    {
        return await _db.Bookmarks.AsNoTracking()
            .Where(x => x.UserId == userId && x.BookId == bookId)
            .OrderBy(x => x.Page).ThenBy(x => x.CreatedAt)
            .Select(x => new BookmarkDto { Id = x.Id, Page = x.Page, Locator = x.Locator, Label = x.Label, CreatedAt = x.CreatedAt })
            .ToListAsync();
    }

    public async Task<BookmarkDto> CreateAsync(Guid userId, Guid bookId, CreateBookmarkRequest request)
    {
        var book = await _db.Books.Where(x => x.Id == bookId).Select(x => new { x.PageCount, x.Kind }).FirstOrDefaultAsync()
                   ?? throw ApiException.NotFound("Book not found.");

        // EPUB: a Readium position plus the exact locator
        bool epub = book.Kind == BookKind.Epub;
        int pageCount = book.PageCount;
        if (epub)
        {
            if (string.IsNullOrEmpty(request.Locator))
            {
                throw ApiException.BadRequest("An EPUB bookmark needs a locator.");
            }

            ProgressService.CheckLocator(request.Locator);
            pageCount = await _epub.PositionCountAsync(bookId);
        }

        if (request.Page < 1 || request.Page > pageCount)
        {
            throw ApiException.BadRequest($"Page must be between 1 and {pageCount}.");
        }

        var bookmark = new Bookmark
        {
            UserId = userId,
            BookId = bookId,
            Page = request.Page,
            Locator = epub ? request.Locator : null,
            Label = string.IsNullOrWhiteSpace(request.Label) ? null : request.Label.Trim(),
            CreatedAt = DateTime.UtcNow
        };
        _db.Bookmarks.Add(bookmark);
        await _db.SaveChangesAsync();

        return new BookmarkDto { Id = bookmark.Id, Page = bookmark.Page, Locator = bookmark.Locator, Label = bookmark.Label, CreatedAt = bookmark.CreatedAt };
    }

    /// <summary>Deletes one of the user's own bookmarks (another user's is "not found").</summary>
    public async Task DeleteAsync(Guid userId, Guid id)
    {
        int deleted = await _db.Bookmarks.Where(x => x.Id == id && x.UserId == userId).ExecuteDeleteAsync();
        if (deleted == 0)
        {
            throw ApiException.NotFound("Bookmark not found.");
        }
    }
}
