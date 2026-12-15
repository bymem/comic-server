using System;
using System.Collections.Generic;
using System.Linq;
using System.Linq.Expressions;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Media;
using ComicServer.Models;
using ComicServer.Models.ModelsDal;
using ComicServer.Models.ModelsDto;
using Microsoft.EntityFrameworkCore;

namespace ComicServer.Services;

/// <summary>Browsing series. Only series with at least one visible book are shown (the global Book filters apply).</summary>
public class SeriesService : ContextService
{
    private readonly AppDbContext _db;

    public SeriesService(AppDbContext db)
    {
        _db = db;
    }

    /// <summary>Sort values of the last series on a page.</summary>
    private record SeriesCursor(string SortName, DateTime CreatedAt, Guid Id);

    /// <summary>The DTO plus the sort key the cursor needs.</summary>
    public class SeriesRow
    {
        public SeriesDto Dto { get; set; }
        public string SortName { get; set; }
    }

    /// <summary>
    /// Projection shared by lists and search (add .Select(x => x.Dto) when the sort key isn't needed).
    /// Cover = the book an admin chose, else the first book in reading order that has a thumbnail; a Parent's =
    /// the first below it, by folder. A chosen book that has left the series simply isn't found.
    /// </summary>
    public static Expression<Func<Series, SeriesRow>> ToRow(AppDbContext db)
    {
        return x => new SeriesRow
        {
            SortName = x.SortName,
            Dto = new SeriesDto
            {
                Id = x.Id,
                LibraryId = x.LibraryId,
                Kind = x.Kind,
                Name = x.Name,
                BookCount = x.Kind == SeriesKind.Parent
                    ? db.Books.Count(b => b.LibraryId == x.LibraryId && b.Path.StartsWith(x.Path + "/"))
                    : x.Books.Count(),
                // Only the ones shown (with a visible book), like Visible()
                ChildCount = x.Children.Count(c => c.Kind == SeriesKind.Parent
                    ? db.Books.Any(b => b.LibraryId == c.LibraryId && b.Path.StartsWith(c.Path + "/"))
                    : c.Books.Any()),
                BookId = x.Kind == SeriesKind.OneShot ? x.Books.Select(b => (Guid?)b.Id).FirstOrDefault() : null,
                CreatedAt = x.CreatedAt,
                Cover = x.Kind == SeriesKind.Parent
                    ? db.Books
                        .Where(b => b.LibraryId == x.LibraryId && b.Path.StartsWith(x.Path + "/") && b.HasThumbnail)
                        .OrderBy(b => b.Id == x.CoverBookId ? 0 : 1)
                        .ThenBy(b => b.Path)
                        .Select(b => new ThumbnailDto
                        {
                            BookId = b.Id,
                            GeneratedAt = b.ThumbnailGeneratedAt.Value,
                            Thumbhash = b.Thumbhash,
                            Width = b.ThumbWidth.Value,
                            Height = b.ThumbHeight.Value
                        })
                        .FirstOrDefault()
                    : x.Books
                        .Where(b => b.HasThumbnail)
                        .OrderBy(b => b.Id == x.CoverBookId ? 0 : 1)
                        .ThenBy(b => b.Metadata.NumberSort ?? BookService.NoNumber)
                        .ThenBy(b => b.Metadata.SortTitle)
                        .ThenBy(b => b.Id)
                        .Select(b => new ThumbnailDto
                        {
                            BookId = b.Id,
                            GeneratedAt = b.ThumbnailGeneratedAt.Value,
                            Thumbhash = b.Thumbhash,
                            Width = b.ThumbWidth.Value,
                            Height = b.ThumbHeight.Value
                        })
                        .FirstOrDefault()
            }
        };
    }

    /// <summary>
    /// A page of series, in one library or all of them: the top folder's series, Parents and one-shots, or
    /// with `parentId` the ones inside that Parent (folders nest like the disk).
    /// </summary>
    public async Task<PagedResult<SeriesDto>> ListAsync(Guid userId, Guid? libraryId, SeriesSort sort, bool descending, string after, int limit, BrowseFilter filter = null,
        Guid? parentId = null)
    {
        limit = Math.Clamp(limit, 1, 100);
        var query = Visible().Where(x => x.ParentId == parentId);
        if (libraryId != null)
        {
            query = query.Where(x => x.LibraryId == libraryId);
        }

        // Search and filters: a series matches when any of its books does (a Parent: any book below it)
        if (!SmartListFilter.IsEmpty(filter))
        {
            var condition = new SmartListFilter(_db, userId).Build(SmartListFilter.FromBrowse(filter));
            var matching = _db.Books.Where(condition);
            query = query.Where(x => x.Kind == SeriesKind.Parent
                ? matching.Any(b => b.LibraryId == x.LibraryId && b.Path.StartsWith(x.Path + "/"))
                : x.Books.AsQueryable().Any(condition));
        }

        // Keyset paging: continue after the last row's (sort value, id), compared as one row value
        if (!string.IsNullOrEmpty(after))
        {
            var c = Cursor.Decode<SeriesCursor>(after);
            query = (sort, descending) switch
            {
                (SeriesSort.Name, false) => query.Where(x => EF.Functions.GreaterThan(ValueTuple.Create(x.SortName, x.Id), ValueTuple.Create(c.SortName, c.Id))),
                (SeriesSort.Name, true) => query.Where(x => EF.Functions.LessThan(ValueTuple.Create(x.SortName, x.Id), ValueTuple.Create(c.SortName, c.Id))),
                (SeriesSort.Added, false) => query.Where(x => EF.Functions.GreaterThan(ValueTuple.Create(x.CreatedAt, x.Id), ValueTuple.Create(c.CreatedAt, c.Id))),
                _ => query.Where(x => EF.Functions.LessThan(ValueTuple.Create(x.CreatedAt, x.Id), ValueTuple.Create(c.CreatedAt, c.Id)))
            };
        }

        query = (sort, descending) switch
        {
            (SeriesSort.Name, false) => query.OrderBy(x => x.SortName).ThenBy(x => x.Id),
            (SeriesSort.Name, true) => query.OrderByDescending(x => x.SortName).ThenByDescending(x => x.Id),
            (SeriesSort.Added, false) => query.OrderBy(x => x.CreatedAt).ThenBy(x => x.Id),
            _ => query.OrderByDescending(x => x.CreatedAt).ThenByDescending(x => x.Id)
        };

        var rows = await query
            .Take(limit + 1)
            .Select(ToRow(_db))
            .ToListAsync();

        string nextCursor = null;
        if (rows.Count > limit)
        {
            rows.RemoveAt(limit);
            var last = rows[^1];
            nextCursor = Cursor.Encode(new SeriesCursor(last.SortName, last.Dto.CreatedAt, last.Dto.Id));
        }

        return new PagedResult<SeriesDto> { Items = rows.Select(x => x.Dto).ToList(), NextCursor = nextCursor };
    }

    public async Task<SeriesDetailDto> GetAsync(Guid userId, Guid id)
    {
        var series = await Visible()
            .Where(x => x.Id == id)
            .Select(x => new SeriesDetailDto
            {
                Id = x.Id,
                LibraryId = x.LibraryId,
                LibraryName = x.Library.Name,
                Kind = x.Kind,
                ParentId = x.ParentId,
                ParentName = x.Parent.Name,
                ChildCount = x.Children.Count(c => c.Kind == SeriesKind.Parent
                    ? _db.Books.Any(b => b.LibraryId == c.LibraryId && b.Path.StartsWith(c.Path + "/"))
                    : c.Books.Any()),
                BookId = x.Kind == SeriesKind.OneShot ? x.Books.Select(b => (Guid?)b.Id).FirstOrDefault() : null,
                Name = x.Name,
                Summary = x.Summary,
                AgeRatingOverride = x.AgeRatingOverride,
                Tags = x.Tags.OrderBy(t => t.Tag.NormalizedName).Select(t => t.Tag.Name).ToList(),
                Favorite = _db.Favorites.Any(f => f.UserId == userId && f.SeriesId == x.Id),
                WantToRead = _db.WantToRead.Any(f => f.UserId == userId && f.SeriesId == x.Id),
                BookCount = x.Kind == SeriesKind.Parent
                    ? _db.Books.Count(b => b.LibraryId == x.LibraryId && b.Path.StartsWith(x.Path + "/"))
                    : x.Books.Count(),
                CreatedAt = x.CreatedAt,
                CoverBookId = x.CoverBookId,
                // Same choice as ToRow
                Cover = x.Kind == SeriesKind.Parent
                    ? _db.Books
                        .Where(b => b.LibraryId == x.LibraryId && b.Path.StartsWith(x.Path + "/") && b.HasThumbnail)
                        .OrderBy(b => b.Id == x.CoverBookId ? 0 : 1)
                        .ThenBy(b => b.Path)
                        .Select(b => new ThumbnailDto
                        {
                            BookId = b.Id,
                            GeneratedAt = b.ThumbnailGeneratedAt.Value,
                            Thumbhash = b.Thumbhash,
                            Width = b.ThumbWidth.Value,
                            Height = b.ThumbHeight.Value
                        })
                        .FirstOrDefault()
                    : x.Books
                        .Where(b => b.HasThumbnail)
                        .OrderBy(b => b.Id == x.CoverBookId ? 0 : 1)
                        .ThenBy(b => b.Metadata.NumberSort ?? BookService.NoNumber)
                        .ThenBy(b => b.Metadata.SortTitle)
                        .ThenBy(b => b.Id)
                        .Select(b => new ThumbnailDto
                        {
                            BookId = b.Id,
                            GeneratedAt = b.ThumbnailGeneratedAt.Value,
                            Thumbhash = b.Thumbhash,
                            Width = b.ThumbWidth.Value,
                            Height = b.ThumbHeight.Value
                        })
                        .FirstOrDefault()
            })
            .FirstOrDefaultAsync()
            ?? throw ApiException.NotFound("Series not found.");

        await AddReadingStateAsync(userId, series);

        // The series has no genres of its own: gather its books', most common first
        var bookGenres = await _db.Books.AsNoTracking()
            .Where(x => x.SeriesId == series.Id)
            .Select(x => x.Metadata.Genres)
            .ToListAsync();
        series.Genres = bookGenres
            // Count each genre once per book; EPUB subjects like "Fantasy fiction -- Juvenile fiction" keep their first part
            .SelectMany(genres => genres.Select(CleanGenre).Where(x => x.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase))
            .GroupBy(x => x, StringComparer.OrdinalIgnoreCase)
            .OrderByDescending(x => x.Count())
            .ThenBy(x => x.Key, StringComparer.OrdinalIgnoreCase)
            .Select(x => x.Key)
            .ToList();
        return series;
    }

    /// <summary>A genre as shown: library-catalogue subjects ("Fantasy fiction -- Juvenile fiction") cut to their first part.</summary>
    public static string CleanGenre(string genre)
    {
        int cut = genre.IndexOf(" -- ", StringComparison.Ordinal);
        return (cut >= 0 ? genre[..cut] : genre).Trim();
    }

    /// <summary>Fills in how many books the user finished and which book "Continue" opens.</summary>
    private async Task AddReadingStateAsync(Guid userId, SeriesDetailDto series)
    {
        // One series' books: few enough to pick the next one here
        var books = await _db.Books.AsNoTracking()
            .Where(x => x.SeriesId == series.Id)
            .OrderBy(x => x.Metadata.NumberSort ?? BookService.NoNumber)
            .ThenBy(x => x.Metadata.SortTitle)
            .ThenBy(x => x.Id)
            .Select(x => new
            {
                x.Id,
                x.Metadata.Title,
                x.Metadata.Number,
                Latest = x.ReadingSessions
                    .Where(s => s.UserId == userId)
                    .OrderByDescending(s => s.ReadthroughNumber)
                    .Select(s => new { s.Status, s.LastReadAt })
                    .FirstOrDefault()
            })
            .ToListAsync();

        series.FinishedCount = books.Count(x => x.Latest?.Status == ReadingStatus.Finished);
        var next = books.Where(x => x.Latest?.Status == ReadingStatus.Reading).MaxBy(x => x.Latest.LastReadAt)
                   ?? books.FirstOrDefault(x => x.Latest?.Status != ReadingStatus.Finished);
        if (next != null)
        {
            series.Continue = new SeriesContinueDto
            {
                BookId = next.Id,
                Title = next.Title,
                Number = next.Number,
                Started = next.Latest?.Status == ReadingStatus.Reading
            };
        }
    }

    /// <summary>The series' books the user can see (a Parent: every book below it), for "Mark all read / unread".</summary>
    public async Task<List<Guid>> BookIdsAsync(Guid id)
    {
        var ids = await BooksOf(id).Select(x => x.Id).ToListAsync();
        if (ids.Count == 0)
        {
            throw ApiException.NotFound("Series not found.");
        }

        return ids;
    }

    /// <summary>Series with at least one visible book (a series whose books are all hidden is hidden too).</summary>
    /// <summary>Admin's age rating for a series; its books follow it at once (null = back to the files' ratings).</summary>
    public async Task SetAgeRatingAsync(Guid id, int? minimumAge)
    {
        var series = await _db.Series.FirstOrDefaultAsync(x => x.Id == id)
                     ?? throw ApiException.NotFound("Series not found.");
        series.AgeRatingOverride = minimumAge;
        await _db.SaveChangesAsync();
        await AgeRatings.ApplyAsync(_db, series.LibraryId, [series.Id]);
    }

    /// <summary>An admin picks the book whose cover the series shows (one of its books, or below a Parent); null = automatic.</summary>
    public async Task SetCoverAsync(Guid id, Guid? bookId)
    {
        var series = await _db.Series.FirstOrDefaultAsync(x => x.Id == id)
                     ?? throw ApiException.NotFound("Series not found.");
        if (bookId != null && !await BooksOf(id).AnyAsync(x => x.Id == bookId))
        {
            throw ApiException.BadRequest("That book isn't in this series.");
        }

        series.CoverBookId = bookId;
        await _db.SaveChangesAsync();
    }

    /// <summary>Series with a visible book; a Parent with one anywhere below it.</summary>
    public IQueryable<Series> Visible()
    {
        return _db.Series.AsNoTracking().Where(x => x.Kind == SeriesKind.Parent
            ? _db.Books.Any(b => b.LibraryId == x.LibraryId && b.Path.StartsWith(x.Path + "/"))
            : x.Books.Any());
    }

    /// <summary>A series' books: its own, or for a Parent every book below its folder (all of Batman's arcs).</summary>
    public IQueryable<Book> BooksOf(Guid seriesId)
    {
        var parent = _db.Series.Where(x => x.Id == seriesId && x.Kind == SeriesKind.Parent);
        return _db.Books.Where(b => b.SeriesId == seriesId
            || parent.Any(p => p.LibraryId == b.LibraryId && b.Path.StartsWith(p.Path + "/")));
    }
}
