using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Media;
using ComicServer.Models;
using ComicServer.Opds;
using Microsoft.EntityFrameworkCore;
using SkiaSharp;

namespace ComicServer.Services;

/// <summary>Database and file work behind the OPDS catalogue (spec Part 8). The feeds reuse the app's own list services.</summary>
public class OpdsService : ContextService
{
    private readonly AppDbContext _db;
    private readonly ThumbnailService _thumbnails;

    public OpdsService(AppDbContext db, ThumbnailService thumbnails)
    {
        _db = db;
        _thumbnails = thumbnails;
    }

    public record UserFlags(bool CanDownload, bool PageProgress);

    public record BookFile(string Path, BookKind Kind, string Title);

    public async Task<UserFlags> UserFlagsAsync(Guid userId)
    {
        return await _db.Users.AsNoTracking()
            .Where(x => x.Id == userId)
            .Select(x => new UserFlags(x.CanDownload, x.OpdsPageProgress))
            .FirstAsync();
    }

    /// <summary>Writers and summary for the books of one feed page, in one query.</summary>
    public async Task<Dictionary<Guid, OpdsFeed.BookExtras>> ExtrasAsync(IEnumerable<Guid> bookIds)
    {
        var ids = bookIds.ToList();
        return await _db.Books.AsNoTracking()
            .Where(x => ids.Contains(x.Id))
            .Select(x => new { x.Id, x.Metadata.Writers, x.Metadata.Summary })
            .ToDictionaryAsync(x => x.Id, x => new OpdsFeed.BookExtras(x.Writers, x.Summary));
    }

    /// <summary>The book's file, if the user can see it (the global filters apply).</summary>
    public async Task<BookFile> FindFileAsync(Guid bookId)
    {
        return await _db.Books.AsNoTracking()
                   .Where(x => x.Id == bookId)
                   .Select(x => new BookFile(x.Path, x.Kind, x.Metadata.Title))
                   .FirstOrDefaultAsync()
               ?? throw ApiException.NotFound("Book not found.");
    }

    /// <summary>
    /// The cover as JPEG: our thumbnails are WebP, which many e-readers can't show. Small (≤ 800 px), so
    /// converting per request is cheap; reader apps cache covers themselves.
    /// </summary>
    public async Task<(byte[] Data, DateTime Version)?> CoverJpegAsync(Guid bookId, ThumbnailSize size)
    {
        var file = await _thumbnails.FindAsync(bookId, size);
        if (file == null)
        {
            return null;
        }

        var (path, version) = file.Value;
        byte[] data = await Task.Run(() =>
        {
            using var bitmap = SKBitmap.Decode(path);
            using var image = SKImage.FromBitmap(bitmap);
            using var encoded = image.Encode(SKEncodedImageFormat.Jpeg, 85);
            return encoded.ToArray();
        });
        return (data, version);
    }

    /// <summary>Packs a CBR or image folder into a CBZ straight into the response (spec 8.4).</summary>
    public static void WriteCbz(BookFile book, Stream output)
    {
        CbzPacker.Write(book.Path, book.Kind, BookPages.ListPages(book.Path, book.Kind), output);
    }
}
