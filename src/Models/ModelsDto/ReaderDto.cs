using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;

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

    /// <summary>A small version for the reader's page strip (200 px wide WebP); cached like Url.</summary>
    public string ThumbnailUrl { get; set; }
}

/// <summary>The logged-in user's position in a book.</summary>
public class ProgressDto
{
    /// <summary>1-based page, or the Readium position (EPUB).</summary>
    public int Page { get; set; }

    /// <summary>0–100.</summary>
    public double Percentage { get; set; }

    /// <summary>EPUB only, book page only: the Readium locator as JSON.</summary>
    public string Locator { get; set; }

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
    /// <summary>1-based page the reader is on, or the Readium position (EPUB).</summary>
    public int Page { get; set; }

    /// <summary>Seconds actively read since the last save (the app only counts while in use).</summary>
    public int ElapsedSeconds { get; set; }

    /// <summary>EPUB only (required there): the Readium locator as JSON.</summary>
    [MaxLength(4000)]
    public string Locator { get; set; }

    /// <summary>EPUB only: how far through the book, 0–1 (the locator's totalProgression).</summary>
    [Range(0.0, 1.0)]
    public double? Progression { get; set; }
}

/// <summary>A user's image reader settings for one library. Defaults come from the library type (Manga = right to left).</summary>
public class ReaderSettingsDto
{
    public ReadingDirection Direction { get; set; }
    public PageFit Fit { get; set; }
    public ReaderMode Mode { get; set; }

    /// <summary>Two pages side by side on wide screens (landscape iPad, desktop). Wide pages always show alone.</summary>
    public bool Spreads { get; set; }

    /// <summary>The e-book reader's settings (EPUB books in this library).</summary>
    public EpubSettingsDto Epub { get; set; } = new();
}

/// <summary>E-book reader settings (spec 4.4).</summary>
public class EpubSettingsDto
{
    /// <summary>Text size in percent of the book's own.</summary>
    [Range(50, 300)]
    public int FontSize { get; set; } = 100;

    public EpubFont Font { get; set; } = EpubFont.Original;
    public EpubLineSpacing LineSpacing { get; set; } = EpubLineSpacing.Original;
    public EpubMargins Margins { get; set; } = EpubMargins.Medium;
    public EpubTheme Theme { get; set; } = EpubTheme.White;

    /// <summary>Scroll down through each chapter instead of turning pages.</summary>
    public bool Scroll { get; set; }
}

public class BookmarkDto
{
    public Guid Id { get; set; }

    /// <summary>1-based page, or the Readium position (EPUB).</summary>
    public int Page { get; set; }

    /// <summary>EPUB only: the Readium locator as JSON.</summary>
    public string Locator { get; set; }

    public string Label { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class CreateBookmarkRequest
{
    /// <summary>1-based page, or the Readium position (EPUB).</summary>
    public int Page { get; set; }

    /// <summary>EPUB only (required there): the Readium locator as JSON.</summary>
    [MaxLength(4000)]
    public string Locator { get; set; }

    [MaxLength(200)]
    public string Label { get; set; }
}

/// <summary>The books before and after one in its series' reading order (null at either end).</summary>
public class BookNeighborsDto
{
    public BookDto Previous { get; set; }
    public BookDto Next { get; set; }
}
