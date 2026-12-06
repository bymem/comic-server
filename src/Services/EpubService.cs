using System;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Media;
using ComicServer.Models;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;

namespace ComicServer.Services;

/// <summary>
/// Serves EPUB books to the Readium reader (spec 4.4): the publication manifest, the positions list and the
/// book's own files (chapters, CSS, images), read straight from the EPUB.
/// </summary>
public class EpubService : ContextService
{
    private static readonly FileExtensionContentTypeProvider ContentTypes = new();

    private readonly AppDbContext _db;
    private readonly IMemoryCache _cache;
    private readonly byte[] _accessKey;

    public EpubService(AppDbContext db, IMemoryCache cache, IConfiguration configuration)
    {
        _db = db;
        _cache = cache;
        // Own key for reading passes, derived from the server secret (a pass can't be used as a login token)
        _accessKey = HMACSHA256.HashData(Encoding.UTF8.GetBytes(configuration["ApplicationSettings:JWTSecret"]), "epub-access"u8.ToArray());
    }

    /// <summary>
    /// A signed pass for one user and one book, put in the book's file URLs ("{days}.{user}.{signature}").
    /// Needed because Safari doesn't send the login cookie for files the book's pages load (CSS, images).
    /// Valid until the end of tomorrow (UTC), so the URLs stay the same all day and can be cached.
    /// </summary>
    public string CreateAccess(Guid bookId, Guid userId)
    {
        long expiresDay = Today() + 1;
        return $"{expiresDay}.{userId:N}.{Sign(bookId, userId, expiresDay)}";
    }

    /// <summary>Throws unless the pass was made by this server for this book and hasn't expired.</summary>
    /// <summary>Checks a reading pass and returns the user it was made for.</summary>
    public Guid CheckAccess(Guid bookId, string access)
    {
        string[] parts = (access ?? "").Split('.');
        var userId = Guid.Empty;
        bool valid = parts.Length == 3
                     && long.TryParse(parts[0], out long expiresDay)
                     && expiresDay >= Today()
                     && Guid.TryParseExact(parts[1], "N", out userId)
                     && CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(parts[2]), Encoding.ASCII.GetBytes(Sign(bookId, userId, expiresDay)));
        if (!valid)
        {
            throw ApiException.Forbidden("This reading link has expired. Open the book again.");
        }

        return userId;
    }

    private string Sign(Guid bookId, Guid userId, long expiresDay)
    {
        byte[] hash = HMACSHA256.HashData(_accessKey, Encoding.ASCII.GetBytes($"{bookId:N}|{userId:N}|{expiresDay}"));
        // 128 bits is plenty; URL-safe base64
        return Convert.ToBase64String(hash, 0, 16).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    }

    private static long Today() => (DateTime.UtcNow - DateTime.UnixEpoch).Days;

    private record EpubFile(Guid Id, string Path, DateTime FileModifiedAt)
    {
        /// <summary>Changes with the file; part of every resource URL so they can be cached for good.</summary>
        public long Version => (FileModifiedAt - DateTime.UnixEpoch).Ticks / 10;
    }

    public async Task<string> ManifestAsync(Guid bookId)
    {
        return (await PublicationAsync(await FindAsync(bookId))).ManifestJson;
    }

    public async Task<string> PositionsAsync(Guid bookId)
    {
        return (await PublicationAsync(await FindAsync(bookId))).PositionsJson;
    }

    /// <summary>Number of positions in the book; the reader's progress is a position (1-based).</summary>
    public async Task<int> PositionCountAsync(Guid bookId)
    {
        return (await PublicationAsync(await FindAsync(bookId))).PositionCount;
    }

    /// <summary>One file of the EPUB by its path inside the archive, and the book's current version.</summary>
    public async Task<(byte[] Data, string ContentType, long Version)> ReadResourceAsync(Guid bookId, string entryPath)
    {
        var book = await FindAsync(bookId);
        var publication = await PublicationAsync(book);
        var data = await Task.Run(() => EpubPublication.ReadResource(book.Path, entryPath))
                   ?? throw ApiException.NotFound("File not found in the book.");

        // The package's own media type, else by extension
        if (!publication.MediaTypes.TryGetValue(entryPath, out string contentType) && !ContentTypes.TryGetContentType(entryPath, out contentType))
        {
            contentType = "application/octet-stream";
        }

        return (data, contentType, book.Version);
    }

    private async Task<EpubFile> FindAsync(Guid bookId)
    {
        var book = await _db.Books.AsNoTracking()
                       .Where(x => x.Id == bookId)
                       .Select(x => new { File = new EpubFile(x.Id, x.Path, x.FileModifiedAt), x.Kind, x.Status })
                       .FirstOrDefaultAsync()
                   ?? throw ApiException.NotFound("Book not found.");

        if (book.Kind != BookKind.Epub)
        {
            throw ApiException.BadRequest("Only EPUB books are read with the e-book reader.");
        }

        if (book.Status != BookStatus.Ready)
        {
            throw ApiException.Conflict("This book can't be read. Scan the library, then try again.");
        }

        return book.File;
    }

    /// <summary>
    /// Manifest and positions, built once and kept in memory while the book is being read.
    /// The version in the key drops them when the file changes.
    /// </summary>
    private async Task<EpubPublication> PublicationAsync(EpubFile book)
    {
        if (_cache.TryGetValue(("epub", book.Id, book.Version), out EpubPublication cached))
        {
            return cached;
        }

        EpubPublication publication;
        try
        {
            publication = await Task.Run(() => EpubPublication.Build(book.Path, book.Version));
        }
        catch (Exception e) when (e is System.IO.InvalidDataException or System.IO.IOException or System.Xml.XmlException)
        {
            throw ApiException.Conflict($"This book can't be opened: {e.Message}");
        }

        return _cache.Set(("epub", book.Id, book.Version), publication,
            new MemoryCacheEntryOptions { SlidingExpiration = TimeSpan.FromMinutes(30), Size = 1 });
    }
}
