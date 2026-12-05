using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;

namespace ComicServer.Models.ModelsDto;

public class LibraryDto
{
    public Guid Id { get; set; }
    public string Name { get; set; }
    public string Path { get; set; }
    public LibrarySource Source { get; set; }
    public LibraryType Type { get; set; }
    public ScanSchedule ScanSchedule { get; set; }
    public int ScanIntervalHours { get; set; }
    public TimeOnly ScanTimeOfDay { get; set; }
    public DayOfWeek ScanDayOfWeek { get; set; }
    public bool IsWritable { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? LastScannedAt { get; set; }

    /// <summary>Series with at least one visible book.</summary>
    public int SeriesCount { get; set; }

    /// <summary>Visible books (Ready and not marked for deletion).</summary>
    public int BookCount { get; set; }

    // Admin badges for Settings → Libraries → Missing books / Problems
    public int MissingCount { get; set; }
    public int ErrorCount { get; set; }
}

/// <summary>Fields the admin can change after creation. Path and Source are fixed.</summary>
public class UpdateLibraryRequest
{
    [Required, StringLength(128, MinimumLength = 1)]
    public string Name { get; set; }

    public LibraryType Type { get; set; }

    public ScanSchedule ScanSchedule { get; set; } = ScanSchedule.Daily;

    /// <summary>Only used for EveryHours.</summary>
    [Range(1, 23)]
    public int ScanIntervalHours { get; set; } = 6;

    /// <summary>Only used for Daily and Weekly. Server local time (TZ in .env).</summary>
    public TimeOnly ScanTimeOfDay { get; set; } = new(3, 0);

    /// <summary>Only used for Weekly.</summary>
    public DayOfWeek ScanDayOfWeek { get; set; } = DayOfWeek.Monday;
}

public class CreateLibraryRequest : UpdateLibraryRequest
{
    /// <summary>Absolute folder path inside the container, under the media root (pick it with the folder browser).</summary>
    [Required]
    public string Path { get; set; }

    public LibrarySource Source { get; set; }
}

/// <summary>A book in the admin Missing books / Problems lists.</summary>
public class LibraryIssueDto
{
    public Guid Id { get; set; }
    public string Path { get; set; }
    public string Title { get; set; }
    public string SeriesName { get; set; }
    public BookKind Kind { get; set; }
    public BookStatus Status { get; set; }

    /// <summary>Why the file couldn't be read (Problems only).</summary>
    public string ErrorMessage { get; set; }

    /// <summary>When the status last changed (e.g. when it went missing).</summary>
    public DateTime UpdatedAt { get; set; }
}

/// <summary>One level of the folder browser used when adding a library.</summary>
public class FolderListDto
{
    public string Path { get; set; }

    /// <summary>Null at the media root.</summary>
    public string ParentPath { get; set; }

    public List<FolderDto> Folders { get; set; }
}

public class FolderDto
{
    public string Name { get; set; }
    public string Path { get; set; }
}
