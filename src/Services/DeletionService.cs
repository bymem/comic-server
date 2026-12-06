using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Models;
using ComicServer.Models.ModelsDal;
using ComicServer.Models.ModelsDto;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace ComicServer.Services;

/// <summary>
/// The deletion flag (spec 2.7): admins mark books, which hides them for everyone; Settings → Marked for
/// deletion unmarks them or deletes them — the file from disk, or the book from the server only.
/// </summary>
public class DeletionService : ContextService
{
    private readonly AppDbContext _db;
    private readonly ThumbnailService _thumbnails;
    private readonly ILogger<DeletionService> _logger;

    public DeletionService(AppDbContext db, ThumbnailService thumbnails, ILogger<DeletionService> logger)
    {
        _db = db;
        _thumbnails = thumbnails;
        _logger = logger;
    }

    /// <summary>Marked books: the flag filter is off here, the other filters (Ready) stay.</summary>
    private IQueryable<Book> Marked()
    {
        return _db.Books.IgnoreQueryFilters([AppDbContext.BookFilters.NotMarkedForDeletion]).Where(x => x.MarkedForDeletionAt != null);
    }

    public async Task MarkAsync(Guid adminId, List<Guid> bookIds)
    {
        var now = DateTime.UtcNow;
        await _db.Books.Where(x => bookIds.Contains(x.Id))
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.MarkedForDeletionAt, now).SetProperty(x => x.MarkedForDeletionByUserId, adminId));
    }

    public async Task UnmarkAsync(List<Guid> bookIds)
    {
        await Marked().Where(x => bookIds.Contains(x.Id))
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.MarkedForDeletionAt, (DateTime?)null).SetProperty(x => x.MarkedForDeletionByUserId, (Guid?)null));
    }

    /// <summary>Every marked book, newest mark first. Not paged: it's a to-do list that gets emptied.</summary>
    public async Task<List<MarkedBookDto>> ListAsync()
    {
        return await Marked().AsNoTracking()
            .OrderByDescending(x => x.MarkedForDeletionAt).ThenBy(x => x.Metadata.SortTitle)
            .Select(x => new MarkedBookDto
            {
                Id = x.Id,
                Title = x.Metadata.Title,
                SeriesName = x.Series.Name,
                LibraryName = x.Series.Library.Name,
                Kind = x.Kind,
                FileName = Path.GetFileName(x.Path),
                CanDeleteFile = x.Series.Library.IsWritable,
                MarkedAt = x.MarkedForDeletionAt.Value,
                MarkedBy = _db.Users.Where(u => u.Id == x.MarkedForDeletionByUserId).Select(u => u.Username).FirstOrDefault(),
                Thumbnail = x.HasThumbnail
                    ? new ThumbnailDto
                    {
                        BookId = x.Id,
                        GeneratedAt = x.ThumbnailGeneratedAt.Value,
                        Thumbhash = x.Thumbhash,
                        Width = x.ThumbWidth.Value,
                        Height = x.ThumbHeight.Value
                    }
                    : null
            })
            .ToListAsync();
    }

    /// <summary>
    /// Deletes marked books (only marked ones). <paramref name="deleteFiles"/>: the file or folder goes from
    /// disk too (the library must be writable). Otherwise the file stays and the path is remembered so a
    /// scan doesn't add it back. Reading history is kept either way (its book link becomes empty).
    /// </summary>
    public async Task<int> DeleteAsync(Guid adminId, List<Guid> bookIds, bool deleteFiles)
    {
        var books = await Marked().AsNoTracking()
            .Where(x => bookIds.Contains(x.Id))
            .Select(x => new { x.Id, x.Path, x.Kind, x.LibraryId, x.Series.Library.IsWritable })
            .ToListAsync();

        if (deleteFiles && books.Any(x => !x.IsWritable))
        {
            throw ApiException.BadRequest("A library of these books is read-only for the server. Remove them from the server only, or make the folder writable.");
        }

        var now = DateTime.UtcNow;
        foreach (var book in books)
        {
            if (deleteFiles)
            {
                DeleteFromDisk(book.Path, book.Kind);
            }
            else
            {
                _db.RemovedBooks.Add(new RemovedBook
                {
                    Id = Guid.CreateVersion7(), LibraryId = book.LibraryId, Path = book.Path, RemovedAt = now, RemovedByUserId = adminId
                });
            }
        }

        await _db.SaveChangesAsync();
        var ids = books.Select(x => x.Id).ToList();
        int deleted = await Marked().Where(x => ids.Contains(x.Id)).ExecuteDeleteAsync();
        _thumbnails.DeleteFiles(ids);
        return deleted;
    }

    private void DeleteFromDisk(string path, BookKind kind)
    {
        try
        {
            if (kind == BookKind.ImageFolder)
            {
                if (Directory.Exists(path))
                {
                    Directory.Delete(path, recursive: true);
                }
            }
            else if (File.Exists(path))
            {
                File.Delete(path);
            }
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            _logger.LogWarning(e, "Could not delete {Path}", path);
            throw ApiException.Conflict($"Could not delete {Path.GetFileName(path)}: {e.Message}");
        }
    }
}
