using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Models.ModelsDal;
using ComicServer.Models.ModelsDto;
using Microsoft.EntityFrameworkCore;

namespace ComicServer.Services;

/// <summary>The user's own bookmarks (spec 4.8). Nobody else sees them.</summary>
public class BookmarkService : ContextService
{
    private readonly AppDbContext _db;

    public BookmarkService(AppDbContext db)
    {
        _db = db;
    }

    /// <summary>A book's bookmarks in page order.</summary>
    public async Task<List<BookmarkDto>> ListAsync(Guid userId, Guid bookId)
    {
        return await _db.Bookmarks.AsNoTracking()
            .Where(x => x.UserId == userId && x.BookId == bookId)
            .OrderBy(x => x.Page).ThenBy(x => x.CreatedAt)
            .Select(x => new BookmarkDto { Id = x.Id, Page = x.Page, Label = x.Label, CreatedAt = x.CreatedAt })
            .ToListAsync();
    }

    public async Task<BookmarkDto> CreateAsync(Guid userId, Guid bookId, CreateBookmarkRequest request)
    {
        int pageCount = await _db.Books.Where(x => x.Id == bookId).Select(x => (int?)x.PageCount).FirstOrDefaultAsync()
                        ?? throw ApiException.NotFound("Book not found.");
        if (request.Page < 1 || request.Page > pageCount)
        {
            throw ApiException.BadRequest($"Page must be between 1 and {pageCount}.");
        }

        var bookmark = new Bookmark
        {
            UserId = userId,
            BookId = bookId,
            Page = request.Page,
            Label = string.IsNullOrWhiteSpace(request.Label) ? null : request.Label.Trim(),
            CreatedAt = DateTime.UtcNow
        };
        _db.Bookmarks.Add(bookmark);
        await _db.SaveChangesAsync();

        return new BookmarkDto { Id = bookmark.Id, Page = bookmark.Page, Label = bookmark.Label, CreatedAt = bookmark.CreatedAt };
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
