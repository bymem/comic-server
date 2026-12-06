using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace ComicServer.Services;

/// <summary>
/// Where thumbnail files live (config volume: thumbnails/&lt;last 2 chars of id&gt;/&lt;id&gt;-grid.webp)
/// and finding/removing them. Generating them is done by ThumbnailJob.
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
