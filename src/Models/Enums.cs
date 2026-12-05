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
    Scan
}

public enum JobStatus
{
    Queued,
    Running,
    Completed,
    Failed
}
