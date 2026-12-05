using System;
using System.Linq;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Models;
using ComicServer.Models.ModelsDal;
using ComicServer.Models.ModelsDto;
using Microsoft.EntityFrameworkCore;

namespace ComicServer.Services;

/// <summary>Reading progress (spec 4.6): the reader saves the page on page turns and when it closes.</summary>
public class ProgressService : ContextService
{
    /// <summary>Upper limit for one save's reading time, so a forgotten tab can't inflate the stats.</summary>
    private const int MaxElapsedSeconds = 600;

    private readonly AppDbContext _db;

    public ProgressService(AppDbContext db)
    {
        _db = db;
    }

    /// <summary>
    /// Saves the user's page in a book. Reaching the last page finishes the read-through; turning pages in a
    /// finished book starts a new one. Also adds the reading time and pages to today's activity (stats).
    /// </summary>
    public async Task<ProgressDto> SaveAsync(Guid userId, Guid deviceId, Guid bookId, SaveProgressRequest request)
    {
        var book = await _db.Books.AsNoTracking()
                       .Where(x => x.Id == bookId)
                       .Select(x => new { x.PageCount, x.Kind, x.Metadata.Title })
                       .FirstOrDefaultAsync()
                   ?? throw ApiException.NotFound("Book not found.");

        if (book.Kind == BookKind.Epub || book.PageCount == 0)
        {
            throw ApiException.BadRequest("This book has no pages.");
        }

        if (request.Page < 1 || request.Page > book.PageCount)
        {
            throw ApiException.BadRequest($"Page must be between 1 and {book.PageCount}.");
        }

        var now = DateTime.UtcNow;
        var session = await _db.ReadingSessions
            .Where(x => x.UserId == userId && x.BookId == bookId)
            .OrderByDescending(x => x.ReadthroughNumber)
            .FirstOrDefaultAsync();

        int previousPage = session?.Page ?? 0;
        if (session == null || (session.Status == ReadingStatus.Finished && request.Page < book.PageCount))
        {
            previousPage = 0;
            session = new ReadingSession
            {
                UserId = userId,
                BookId = bookId,
                Status = ReadingStatus.Reading,
                ReadthroughNumber = (session?.ReadthroughNumber ?? 0) + 1,
                StartedAt = now
            };
            _db.ReadingSessions.Add(session);
        }

        int elapsed = Math.Clamp(request.ElapsedSeconds, 0, MaxElapsedSeconds);
        session.BookTitle = book.Title;
        session.Page = request.Page;
        session.Percentage = Math.Round(request.Page * 100.0 / book.PageCount, 2);
        session.ElapsedSeconds += elapsed;
        session.DeviceId = deviceId;
        session.LastReadAt = now;

        if (request.Page == book.PageCount && session.Status != ReadingStatus.Finished)
        {
            session.Status = ReadingStatus.Finished;
            session.FinishedAt = now;
        }

        // Pages read today = forward movement only (paging back and forth doesn't count twice)
        int pagesRead = Math.Max(0, request.Page - previousPage);
        if (elapsed > 0 || pagesRead > 0)
        {
            var today = DateOnly.FromDateTime(DateTime.Now);
            var day = await _db.ReadingActivityDays.FirstOrDefaultAsync(x => x.UserId == userId && x.BookId == bookId && x.Date == today);
            if (day == null)
            {
                day = new ReadingActivityDay { UserId = userId, BookId = bookId, Date = today };
                _db.ReadingActivityDays.Add(day);
            }

            day.Seconds += elapsed;
            day.PagesRead += pagesRead;
        }

        await _db.SaveChangesAsync();

        return new ProgressDto
        {
            Page = session.Page,
            Percentage = session.Percentage,
            Finished = session.Status == ReadingStatus.Finished,
            LastReadAt = session.LastReadAt
        };
    }
}
