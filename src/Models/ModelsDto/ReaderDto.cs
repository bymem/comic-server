using System;
using System.Collections.Generic;

namespace ComicServer.Models.ModelsDto;

/// <summary>One page of an image-based book (CBZ, CBR, image folder, PDF).</summary>
public class PageDto
{
    /// <summary>1-based.</summary>
    public int Number { get; set; }

    /// <summary>Image size in pixels, so the reader can lay the page out before it loads.</summary>
    public int Width { get; set; }
    public int Height { get; set; }

    /// <summary>Relative to the server URL. Versioned with the file, so it is cached for a year.</summary>
    public string Url { get; set; }
}

/// <summary>The logged-in user's position in a book.</summary>
public class ProgressDto
{
    /// <summary>1-based page.</summary>
    public int Page { get; set; }

    /// <summary>0–100.</summary>
    public double Percentage { get; set; }

    public bool Finished { get; set; }
    public DateTime LastReadAt { get; set; }

    /// <summary>
    /// Name of the device that saved this position when it was another device than the one asking
    /// (book page only); the reader then offers to continue from there. Null = this device or unknown.
    /// </summary>
    public string OtherDeviceName { get; set; }
}

public class SaveProgressRequest
{
    /// <summary>1-based page the reader is on.</summary>
    public int Page { get; set; }

    /// <summary>Seconds actively read since the last save (the app only counts while in use).</summary>
    public int ElapsedSeconds { get; set; }
}

/// <summary>A user's image reader settings for one library. Defaults come from the library type (Manga = right to left).</summary>
public class ReaderSettingsDto
{
    public ReadingDirection Direction { get; set; }
    public PageFit Fit { get; set; }
    public ReaderMode Mode { get; set; }

    /// <summary>Two pages side by side on wide screens (landscape iPad, desktop). Wide pages always show alone.</summary>
    public bool Spreads { get; set; }
}

public class BookmarkDto
{
    public Guid Id { get; set; }
    public int Page { get; set; }
    public string Label { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class CreateBookmarkRequest
{
    public int Page { get; set; }

    [System.ComponentModel.DataAnnotations.MaxLength(200)]
    public string Label { get; set; }
}

/// <summary>The books before and after one in its series' reading order (null at either end).</summary>
public class BookNeighborsDto
{
    public BookDto Previous { get; set; }
    public BookDto Next { get; set; }
}
