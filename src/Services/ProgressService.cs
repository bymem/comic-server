using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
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

    /// <summary>An EPUB counts as finished from this far through (spec 4.6).</summary>
    private const double EpubFinished = 0.99;

    private readonly AppDbContext _db;
    private readonly EpubService _epub;

    public ProgressService(AppDbContext db, EpubService epub)
    {
        _db = db;
        _epub = epub;
    }

    /// <summary>A Readium locator must be a JSON object; it is stored as it comes and handed back to the reader.</summary>
    internal static void CheckLocator(string locator)
    {
        try
        {
            using var document = JsonDocument.Parse(locator);
            if (document.RootElement.ValueKind == JsonValueKind.Object)
            {
                return;
            }
        }
        catch (JsonException)
        {
        }

        throw ApiException.BadRequest("Locator must be a JSON object.");
    }

    /// <summary>
    /// Saves the user's page (EPUB: position + locator) in a book. Reaching the last page (EPUB: 99 %) finishes
    /// the read-through; reading on in a finished book from before the end starts a new one. Also adds the reading time and pages to today's activity (stats).
    /// </summary>
    public async Task<ProgressDto> SaveAsync(Guid userId, Guid? deviceId, Guid bookId, SaveProgressRequest request)
    {
        var book = await _db.Books.AsNoTracking()
                       .Where(x => x.Id == bookId)
                       .Select(x => new { x.PageCount, x.Kind, x.Metadata.Title })
                       .FirstOrDefaultAsync()
                   ?? throw ApiException.NotFound("Book not found.");

        bool epub = book.Kind == BookKind.Epub;
        int pageCount = book.PageCount;
        if (epub)
        {
            if (string.IsNullOrEmpty(request.Locator) || request.Progression == null)
            {
                throw ApiException.BadRequest("EPUB progress needs a locator and a progression.");
            }

            CheckLocator(request.Locator);
            pageCount = await _epub.PositionCountAsync(bookId);
        }
        else if (pageCount == 0)
        {
            throw ApiException.BadRequest("This book has no pages.");
        }

        if (request.Page < 1 || request.Page > pageCount)
        {
            throw ApiException.BadRequest($"Page must be between 1 and {pageCount}.");
        }

        bool atEnd = request.Page == pageCount || (epub && request.Progression >= EpubFinished);

        var now = DateTime.UtcNow;
        var session = await _db.ReadingSessions
            .Where(x => x.UserId == userId && x.BookId == bookId)
            .OrderByDescending(x => x.ReadthroughNumber)
            .FirstOrDefaultAsync();

        int previousPage = session?.Page ?? 0;
        if (session == null || (session.Status == ReadingStatus.Finished && !atEnd))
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
        session.Locator = epub ? request.Locator : null;
        session.Percentage = Math.Round(epub ? request.Progression.Value * 100 : request.Page * 100.0 / pageCount, 2);
        session.ElapsedSeconds += elapsed;
        session.DeviceId = deviceId;
        session.LastReadAt = now;

        if (atEnd && session.Status != ReadingStatus.Finished)
        {
            session.Status = ReadingStatus.Finished;
            session.FinishedAt = now;
        }

        // Pages (EPUB: positions) read today = forward movement only (paging back and forth doesn't count twice)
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
            Locator = session.Locator,
            Finished = session.Status == ReadingStatus.Finished,
            LastReadAt = session.LastReadAt
        };
    }

    /// <summary>
    /// Marks books as read: the current read-through is finished, or a finished one is added for books not
    /// started. Already finished books stay as they are. No reading time is counted.
    /// </summary>
    public async Task MarkReadAsync(Guid userId, List<Guid> bookIds)
    {
        var now = DateTime.UtcNow;
        var books = await _db.Books
            .Where(x => bookIds.Contains(x.Id))
            .Select(x => new
            {
                x.Id,
                x.Kind,
                x.PageCount,
                x.Metadata.Title,
                Latest = x.ReadingSessions.Where(s => s.UserId == userId).OrderByDescending(s => s.ReadthroughNumber).FirstOrDefault()
            })
            .ToListAsync();

        foreach (var book in books.Where(x => x.Latest?.Status != ReadingStatus.Finished))
        {
            var session = book.Latest;
            if (session == null)
            {
                session = new ReadingSession { UserId = userId, BookId = book.Id, ReadthroughNumber = 1, StartedAt = now };
                _db.ReadingSessions.Add(session);
            }

            session.BookTitle = book.Title;
            session.Status = ReadingStatus.Finished;
            // EPUBs keep their Readium position; image books end on the last page
            session.Page = book.Kind == BookKind.Epub ? Math.Max(session.Page, 1) : Math.Max(1, book.PageCount);
            session.Percentage = 100;
            session.LastReadAt = now;
            session.FinishedAt = now;
        }

        await _db.SaveChangesAsync();
    }

    /// <summary>
    /// Marks books as unread: the user's read-throughs of them are removed, so they start over.
    /// Reading time and pages per day (the stats) are kept.
    /// </summary>
    public async Task MarkUnreadAsync(Guid userId, List<Guid> bookIds)
    {
        await _db.ReadingSessions
            .Where(x => x.UserId == userId && x.BookId != null && bookIds.Contains(x.BookId.Value))
            .ExecuteDeleteAsync();
    }
}
