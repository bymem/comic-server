using System;

namespace ComicServer.Models.ModelsDal;

/// <summary>Reading time and pages per user, book and day; updated with each progress save so stats stay cheap.</summary>
public class ReadingActivityDay
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }

    /// <summary>Null once the book is deleted (the history is kept).</summary>
    public Guid? BookId { get; set; }

    /// <summary>The server's local date (TZ in .env).</summary>
    public DateOnly Date { get; set; }

    public int Seconds { get; set; }
    public int PagesRead { get; set; }
}
