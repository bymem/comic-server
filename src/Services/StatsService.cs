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

/// <summary>
/// Reading stats (spec 1.6): totals, a bar chart and per-book history, built from the reading time and pages
/// stored per user, book and day (<see cref="ReadingActivityDay"/>) and finished read-throughs.
/// </summary>
public class StatsService : ContextService
{
    private const int MaxBooks = 100;

    private readonly AppDbContext _db;

    public StatsService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<ReadingStatsDto> GetAsync(Guid userId, StatsPeriod period)
    {
        // Activity days are stored in the server's local date, so periods count back from the local today
        var today = DateOnly.FromDateTime(DateTime.Now);
        bool byMonth = period is StatsPeriod.Year or StatsPeriod.All;
        var thisMonth = new DateOnly(today.Year, today.Month, 1);
        var from = period switch
        {
            StatsPeriod.Week => today.AddDays(-6),
            StatsPeriod.Month => today.AddDays(-29),
            StatsPeriod.Year => thisMonth.AddMonths(-11),
            _ => await FirstActivityAsync(userId) ?? thisMonth
        };
        if (period == StatsPeriod.All)
        {
            from = new DateOnly(from.Year, from.Month, 1);
        }

        // One user's rows per book and day: small enough to sum up here
        var rows = await _db.ReadingActivityDays.AsNoTracking()
            .Where(x => x.UserId == userId && x.Date >= from && x.Date <= today)
            .Select(x => new { x.BookId, x.Date, x.Seconds, x.PagesRead })
            .ToListAsync();

        var fromUtc = from.ToDateTime(TimeOnly.MinValue, DateTimeKind.Local).ToUniversalTime();
        int finished = await _db.ReadingSessions
            .CountAsync(x => x.UserId == userId && x.FinishedAt != null && x.FinishedAt >= fromUtc);

        var stats = new ReadingStatsDto
        {
            Period = period,
            From = from,
            To = today,
            Seconds = rows.Sum(x => (long)x.Seconds),
            PagesRead = rows.Sum(x => (long)x.PagesRead),
            BooksFinished = finished,
            ActiveDays = rows.Where(x => x.Seconds > 0 || x.PagesRead > 0).Select(x => x.Date).Distinct().Count(),
            ByMonth = byMonth
        };

        // Bars: every day (or month) in the period, empty ones too, so the chart has no gaps
        var sums = rows
            .GroupBy(x => byMonth ? new DateOnly(x.Date.Year, x.Date.Month, 1) : x.Date)
            .ToDictionary(g => g.Key, g => (Seconds: g.Sum(x => x.Seconds), Pages: g.Sum(x => x.PagesRead)));
        for (var date = from; date <= today; date = byMonth ? date.AddMonths(1) : date.AddDays(1))
        {
            sums.TryGetValue(date, out var sum);
            stats.Bars.Add(new StatsBarDto { Date = date, Seconds = sum.Seconds, PagesRead = sum.Pages });
        }

        stats.Books = await BooksAsync(userId, rows.Select(x => (x.BookId, x.Date, x.Seconds, x.PagesRead)));
        return stats;
    }

    private async Task<DateOnly?> FirstActivityAsync(Guid userId)
    {
        return await _db.ReadingActivityDays
            .Where(x => x.UserId == userId)
            .OrderBy(x => x.Date)
            .Select(x => (DateOnly?)x.Date)
            .FirstOrDefaultAsync();
    }

    /// <summary>Per-book history. Deleted books (no id any more) are summed up in one "Deleted books" row.</summary>
    private async Task<List<StatsBookDto>> BooksAsync(Guid userId, IEnumerable<(Guid? BookId, DateOnly Date, int Seconds, int PagesRead)> rows)
    {
        var perBook = rows
            .GroupBy(x => x.BookId)
            .Select(g => new StatsBookDto
            {
                BookId = g.Key,
                Seconds = g.Sum(x => x.Seconds),
                PagesRead = g.Sum(x => x.PagesRead),
                LastReadOn = g.Max(x => x.Date)
            })
            .OrderByDescending(x => x.LastReadOn)
            .Take(MaxBooks)
            .ToList();

        var ids = perBook.Where(x => x.BookId != null).Select(x => x.BookId.Value).ToList();

        // Books the user can still open (the normal filters hide deleted-marked and hidden-library books)
        var visible = await _db.Books.AsNoTracking()
            .Where(x => ids.Contains(x.Id))
            .Select(x => new
            {
                x.Id,
                x.Metadata.Title,
                SeriesName = x.Series.Name,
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
            .ToDictionaryAsync(x => x.Id);

        // Title and finished state from the latest read-through (also known for books that can't be opened)
        var sessions = (await _db.ReadingSessions.AsNoTracking()
                .Where(x => x.UserId == userId && x.BookId != null && ids.Contains(x.BookId.Value))
                .Select(x => new { BookId = x.BookId.Value, x.ReadthroughNumber, x.BookTitle, x.Status })
                .ToListAsync())
            .GroupBy(x => x.BookId)
            .ToDictionary(g => g.Key, g => g.MaxBy(x => x.ReadthroughNumber));

        foreach (var book in perBook)
        {
            if (book.BookId == null)
            {
                book.Title = "Deleted books";
                continue;
            }

            sessions.TryGetValue(book.BookId.Value, out var session);
            book.Finished = session?.Status == ReadingStatus.Finished;
            if (visible.TryGetValue(book.BookId.Value, out var info))
            {
                book.Title = info.Title;
                book.SeriesName = info.SeriesName;
                book.Thumbnail = info.Thumbnail;
            }
            else
            {
                book.Title = session?.BookTitle ?? "Unavailable book";
                book.BookId = null;
            }
        }

        return perBook;
    }
}
