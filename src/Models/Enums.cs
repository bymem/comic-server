namespace ComicServer.Models;

// Enums shared by the database entities and the DTOs.
// Stored as strings in the database and sent as strings over the API.

/// <summary>How the scanner finds books in a library. Fixed after the library is created.</summary>
public enum LibrarySource
{
    /// <summary>CBZ/CBR/EPUB/PDF files; any folder that directly contains book files is a series.</summary>
    Files,

    /// <summary>Folders of images (root / series / issue / images); each issue folder is a book.</summary>
    ImageFolders
}

/// <summary>Only sets reader defaults (e.g. right-to-left for manga).</summary>
public enum LibraryType
{
    Comic,
    Manga,
    Book,
    Mixed
}

public enum ScanSchedule
{
    Off,
    EveryHours,
    Daily,
    Weekly
}

public enum DevicePlatform
{
    Web,
    Ios,
    Android,
    Tv,
    Other
}

public enum JobType
{
    Scan,
    Thumbnails
}

public enum JobStatus
{
    Queued,
    Running,
    Completed,
    Failed
}

public enum BookKind
{
    Cbz,
    Cbr,
    Epub,
    Pdf,

    /// <summary>A folder of images treated as one book (Image folders libraries).</summary>
    ImageFolder
}

public enum BookStatus
{
    Ready,

    /// <summary>The file is gone from disk. Kept with its reading data; restored if the file comes back.</summary>
    Missing,

    /// <summary>The file couldn't be read (corrupt archive, broken EPUB, …). See Book.ErrorMessage.</summary>
    Error
}

public enum ReadingStatus
{
    Reading,
    Finished
}

public enum ReadingDirection
{
    LeftToRight,
    RightToLeft
}

/// <summary>How a page is sized on screen in the image reader.</summary>
public enum PageFit
{
    /// <summary>The whole page is visible.</summary>
    Screen,

    /// <summary>Page fills the width; scroll down for the rest.</summary>
    Width,

    /// <summary>Page fills the height; scroll sideways for the rest.</summary>
    Height
}

/// <summary>E-book font (spec 4.4). Original = the book's own fonts.</summary>
public enum EpubFont
{
    Original,
    Serif,
    SansSerif
}

/// <summary>E-book line spacing. Original = the book's own.</summary>
public enum EpubLineSpacing
{
    Original,
    Normal,
    Relaxed,
    Loose
}

public enum EpubMargins
{
    Small,
    Medium,
    Large
}

public enum EpubTheme
{
    White,
    Sepia,
    Dark,
    Black
}

public enum ReaderMode
{
    /// <summary>One page (or spread) at a time.</summary>
    Paged,

    /// <summary>All pages below each other, scrolling (webtoons).</summary>
    Vertical
}

public enum ThumbnailSize
{
    /// <summary>Grid/list covers (400 px wide).</summary>
    Grid,

    /// <summary>Book and series pages (800 px wide).</summary>
    Detail
}

/// <summary>Sort orders for series lists.</summary>
public enum SeriesSort
{
    /// <summary>By name, numbers in natural order ("Batman 2" before "Batman 10").</summary>
    Name,
    /// <summary>By the date the series was first found.</summary>
    Added
}

/// <summary>Sort orders for book lists.</summary>
public enum BookSort
{
    /// <summary>Reading order: issue/volume number, then title. Books without a number come last.</summary>
    Number,
    Title,
    /// <summary>By date added (Home's "Recently added" uses this, descending).</summary>
    Added
}

/// <summary>What select mode / the long-press menu does to the chosen books (spec 6.6).</summary>
public enum BookBatchAction
{
    MarkRead,
    MarkUnread,
    Favorite,
    Unfavorite,
    WantToRead,
    DontWantToRead
}
