using System;
using System.Collections.Generic;

namespace ComicServer.Models.ModelsDto;

/// <summary>The user's reading stats for a period (Settings → Reading stats).</summary>
public class ReadingStatsDto
{
    public StatsPeriod Period { get; set; }

    /// <summary>First day counted (server's local date).</summary>
    public DateOnly From { get; set; }

    public DateOnly To { get; set; }

    public long Seconds { get; set; }
    public long PagesRead { get; set; }
    public int BooksFinished { get; set; }

    /// <summary>Days with any reading.</summary>
    public int ActiveDays { get; set; }

    /// <summary>True when each bar is a month (Year, All); otherwise a day.</summary>
    public bool ByMonth { get; set; }

    /// <summary>One bar per day or month, oldest first, empty ones included.</summary>
    public List<StatsBarDto> Bars { get; set; } = [];

    /// <summary>Books read in the period, last read first (at most 100).</summary>
    public List<StatsBookDto> Books { get; set; } = [];
}

public class StatsBarDto
{
    /// <summary>The day, or the first day of the month.</summary>
    public DateOnly Date { get; set; }

    public int Seconds { get; set; }
    public int PagesRead { get; set; }
}

public class StatsBookDto
{
    /// <summary>Null when the book is gone or can't be opened any more (deleted, marked, hidden); the row then can't be opened.</summary>
    public Guid? BookId { get; set; }

    public string Title { get; set; }
    public string SeriesName { get; set; }
    public ThumbnailDto Thumbnail { get; set; }

    public int Seconds { get; set; }
    public int PagesRead { get; set; }
    public DateOnly LastReadOn { get; set; }

    /// <summary>The latest read-through is finished.</summary>
    public bool Finished { get; set; }
}
