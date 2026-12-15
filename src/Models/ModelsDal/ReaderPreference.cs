using System;

namespace ComicServer.Models.ModelsDal;

/// <summary>A user's reader settings for one library on one kind of device (spec 4.7). Changing a setting in the reader updates this row.</summary>
public class ReaderPreference
{
    public Guid UserId { get; set; }
    public Guid LibraryId { get; set; }
    public ReaderDevice Device { get; set; }

    /// <summary>ReaderSettingsDto as JSON (jsonb), so new settings need no migration.</summary>
    public string Settings { get; set; }

    public DateTime UpdatedAt { get; set; }
}
