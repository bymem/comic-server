using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Media;
using ComicServer.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace ComicServer.Services;

/// <summary>
/// Where thumbnail files live (config volume: thumbnails/&lt;last 2 chars of id&gt;/&lt;id&gt;-grid.webp)
/// and finding/removing them. Generating them is done by ThumbnailJob, except when an admin picks a cover.
/// </summary>
public class ThumbnailService : ContextService
{
    private readonly AppDbContext _db;
    private readonly string _root;
    private readonly string _pageCacheRoot;

    public ThumbnailService(AppDbContext db, IOptions<StorageSettings> storage)
    {
        _db = db;
        _root = Path.Combine(storage.Value.ConfigPath, "thumbnails");
        _pageCacheRoot = ReaderService.PageCacheRoot(storage.Value);
    }

    public string GetPath(Guid bookId, ThumbnailSize size)
    {
        // Sub-folders keep directories small; the end of a v7 id is random, the start is a timestamp
        string id = bookId.ToString("N");
        return Path.Combine(_root, id[^2..], $"{id}-{size.ToString().ToLowerInvariant()}.webp");
    }

    /// <summary>
    /// The thumbnail file of a visible book with its version (generation time), or null when the book is
    /// hidden/unknown or has no thumbnail. <paramref name="includeMarked"/>: also books marked for deletion
    /// (for the admin's Marked for deletion screen).
    /// </summary>
    public async Task<(string Path, DateTime Version)?> FindAsync(Guid bookId, ThumbnailSize size, bool includeMarked = false)
    {
        var books = includeMarked ? _db.Books.IgnoreQueryFilters([AppDbContext.BookFilters.NotMarkedForDeletion]) : _db.Books;
        var book = await books.AsNoTracking()
            .Where(x => x.Id == bookId && x.HasThumbnail && x.ThumbnailGeneratedAt != null)
            .Select(x => new { x.ThumbnailGeneratedAt })
            .FirstOrDefaultAsync();

        string path = GetPath(bookId, size);
        if (book == null || !File.Exists(path))
        {
            return null;
        }

        return (path, book.ThumbnailGeneratedAt.Value);
    }

    /// <summary>
    /// An admin picks the page used as a book's cover (null or 1 = the first page). The thumbnails are made
    /// again right away (one book: quick) and get a new version, so every cached copy is replaced.
    /// </summary>
    public async Task SetCoverPageAsync(Guid bookId, int? page)
    {
        var book = await _db.Books.FirstOrDefaultAsync(x => x.Id == bookId)
                   ?? throw ApiException.NotFound("Book not found.");
        if (book.Kind == BookKind.Epub)
        {
            throw ApiException.BadRequest("An e-book uses the cover it comes with.");
        }

        if (page > book.PageCount)
        {
            throw ApiException.BadRequest($"The book has {book.PageCount} pages.");
        }

        book.CoverPage = page is > 1 ? page : null;
        ThumbnailResult result;
        try
        {
            result = await Task.Run(() => CoverImage.CreateThumbnails(book.Path, book.Kind, book.CoverPage,
                GetPath(book.Id, ThumbnailSize.Grid), GetPath(book.Id, ThumbnailSize.Detail)));
        }
        catch (Exception e)
        {
            throw ApiException.BadRequest($"Couldn't make the cover: {e.Message}");
        }

        book.ThumbnailGeneratedAt = DateTime.UtcNow;
        book.HasThumbnail = result != null;
        book.ThumbWidth = result?.Width;
        book.ThumbHeight = result?.Height;
        book.Thumbhash = result?.Thumbhash;
        await _db.SaveChangesAsync();
    }

    /// <summary>Removes the cached files (thumbnails, rendered PDF pages) of books that were removed from the server.</summary>
    public void DeleteFiles(IEnumerable<Guid> bookIds)
    {
        foreach (var id in bookIds)
        {
            foreach (var size in Enum.GetValues<ThumbnailSize>())
            {
                // File.Delete throws when the folder is missing (a book that never got a cover may be the first in its folder)
                string path = GetPath(id, size);
                if (File.Exists(path))
                {
                    File.Delete(path);
                }
            }

            string pages = ReaderService.PageCacheFolder(_pageCacheRoot, id);
            if (Directory.Exists(pages))
            {
                Directory.Delete(pages, recursive: true);
            }
        }
    }
}
