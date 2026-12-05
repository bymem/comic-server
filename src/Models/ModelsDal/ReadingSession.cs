using System;

namespace ComicServer.Models.ModelsDal;

/// <summary>
/// One read-through of a book by a user: drives "continue reading", progress bars and finished state.
/// Reading a finished book again starts a new session (ReadthroughNumber + 1).
/// Kept when the book is deleted (BookId becomes null, BookTitle stays) — reading history survives (spec 2.7).
/// </summary>
public class ReadingSession
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public Guid? BookId { get; set; }
    public Book Book { get; set; }

    /// <summary>The book's title when last read, for history of deleted books.</summary>
    public string BookTitle { get; set; }

    public ReadingStatus Status { get; set; }

    /// <summary>Current page, 1-based (image reader and PDF), or the Readium position (EPUB).</summary>
    public int Page { get; set; }

    /// <summary>EPUB only: the exact Readium locator (jsonb), so the reader reopens at the same spot.</summary>
    public string Locator { get; set; }

    /// <summary>0–100.</summary>
    public double Percentage { get; set; }

    public int ReadthroughNumber { get; set; }
    public long ElapsedSeconds { get; set; }

    /// <summary>The device (login) that last saved progress.</summary>
    public Guid? DeviceId { get; set; }

    public DateTime StartedAt { get; set; }
    public DateTime LastReadAt { get; set; }
    public DateTime? FinishedAt { get; set; }
}
