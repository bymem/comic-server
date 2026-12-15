namespace ComicServer.Models;

// Enums shared by the database entities and the DTOs.
// Stored as strings in the database and sent as strings over the API.

/// <summary>How the scanner finds books in a library. Fixed after the library is created.</summary>
public enum LibrarySource
{
    /// <summary>CBZ/CBR/EPUB/PDF files; folders nest into series and Parents (see SeriesKind).</summary>
    Files,

    /// <summary>Folders of images: a folder that directly contains images is a book; the folders above nest like Files.</summary>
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

/// <summary>How the server finds panels for panel by panel reading (Settings → Server).</summary>
public enum PanelDetectionMode
{
    /// <summary>Along the gutters only: instant, nothing to download.</summary>
    Basic,

    /// <summary>Along the gutters, and the AI model for the pages that can't be read that way.</summary>
    BasicThenModel,

    /// <summary>The AI model for every page (the gutters where it finds nothing).</summary>
    Model
}

/// <summary>How much of the server's processor the panel detection model may use.</summary>
public enum PanelCpuUse
{
    /// <summary>One core.</summary>
    Low,

    /// <summary>Two cores.</summary>
    Medium,

    /// <summary>Half of the server's cores.</summary>
    High
}

/// <summary>Where the panel detection model is.</summary>
public enum PanelModelState
{
    NotDownloaded,
    Downloading,
    Ready,
    Failed
}

/// <summary>The kind of device reader settings are kept for: what suits a phone rarely suits a tablet or a TV.</summary>
public enum ReaderDevice
{
    Phone,
    Tablet,
    Desktop,
    Tv
}

public enum ReaderMode
{
    /// <summary>One page (or spread) at a time.</summary>
    Paged,

    /// <summary>All pages below each other, scrolling (webtoons).</summary>
    Vertical,

    /// <summary>One page at a time, zoomed into each of its panels in turn (spec 4.9).</summary>
    Panels
}

public enum ThumbnailSize
{
    /// <summary>Grid/list covers (400 px wide).</summary>
    Grid,

    /// <summary>Book and series pages (800 px wide).</summary>
    Detail
}

/// <summary>What a series row stands for: the folder rules (spec Part 3).</summary>
public enum SeriesKind
{
    /// <summary>A folder of books: the series page.</summary>
    Series,
    /// <summary>A folder of other folders (and maybe loose books): shown like a library of its series.</summary>
    Parent,
    /// <summary>One loose book in the library's top folder or in a parent folder: opens the book itself.</summary>
    OneShot
}

/// <summary>Sort orders for Favorites and Want to read.</summary>
public enum MarkSort
{
    /// <summary>By when it was marked.</summary>
    Added,
    /// <summary>By series name or book title.</summary>
    Name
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
    DontWantToRead,

    /// <summary>Admin only: hides the books for everyone until they're deleted or unmarked (spec 2.7).</summary>
    MarkForDeletion
}

/// <summary>What a smart-list rule looks at (spec 6.4). The field decides which operators and value it takes.</summary>
public enum SmartListField
{
    // Book
    FileName,
    Size,
    FileType,
    DateAdded,
    DateUpdated,
    PageCount,
    Tags,
    ReadingStatus,
    Favorite,
    WantToRead,

    // Book metadata
    Title,
    Summary,
    Genres,
    Writers,
    Pencillers,
    Inkers,
    Colorists,
    Letterers,
    CoverArtists,
    Editors,
    Publisher,
    Imprint,
    Characters,
    Teams,
    AgeRating,
    Year,
    Month,
    Day,

    // Series
    SeriesName,
    SeriesTags,
    SeriesFavorite,
    SeriesWantToRead,

    // Library
    LibraryName
}

/// <summary>
/// Smart-list operators. Text: Is, IsNot, Contains, DoesNotContain. Lists and choices: AnyOf, NoneOf.
/// Numbers and dates: Equals … Range. Yes/no: Is, IsNot.
/// </summary>
public enum SmartListOperator
{
    Is,
    IsNot,
    Contains,
    DoesNotContain,
    AnyOf,
    NoneOf,
    Equals,
    NotEquals,
    Greater,
    GreaterOrEqual,
    Less,
    LessOrEqual,
    Range
}

/// <summary>How rules in a group (And, Or, Not = none of them) or groups in a filter (And, Or) combine.</summary>
public enum SmartListJoiner
{
    And,
    Or,
    Not
}

public enum SmartListGrouping
{
    None,
    Series,
    Library
}

public enum SmartListSort
{
    Name,
    DateAdded,
    ReleaseDate,
    SeriesNumber,
    PageCount
}

/// <summary>The user's reading state of a book, as smart lists filter it.</summary>
public enum ReadingState
{
    Unread,
    Reading,
    Finished
}

/// <summary>The time span of Settings → Reading stats, counted back from today.</summary>
public enum StatsPeriod
{
    /// <summary>The last 7 days, a bar per day.</summary>
    Week,

    /// <summary>The last 30 days, a bar per day.</summary>
    Month,

    /// <summary>The last 12 months, a bar per month.</summary>
    Year,

    /// <summary>Everything, a bar per month.</summary>
    All
}
