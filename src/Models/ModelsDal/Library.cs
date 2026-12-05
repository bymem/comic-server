using System;

namespace ComicServer.Models.ModelsDal;

public class Library
{
    public Guid Id { get; set; }
    public string Name { get; set; }

    /// <summary>Absolute path of the library's root folder inside the container (under the media root).</summary>
    public string Path { get; set; }

    public LibrarySource Source { get; set; }
    public LibraryType Type { get; set; }

    public ScanSchedule ScanSchedule { get; set; }

    /// <summary>Hours between scans when <see cref="ScanSchedule"/> is EveryHours (1–23).</summary>
    public int ScanIntervalHours { get; set; }

    /// <summary>Local time of day for Daily and Weekly scans.</summary>
    public TimeOnly ScanTimeOfDay { get; set; }

    /// <summary>Day for Weekly scans.</summary>
    public DayOfWeek ScanDayOfWeek { get; set; }

    /// <summary>Whether the server can write to the folder; checked when added and on every scan.</summary>
    public bool IsWritable { get; set; }

    public DateTime CreatedAt { get; set; }
    public DateTime? LastScannedAt { get; set; }
}
