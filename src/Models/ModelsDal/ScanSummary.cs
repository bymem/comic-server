namespace ComicServer.Models.ModelsDal;

/// <summary>Result of a library scan, stored as JSON on its Job row and shown in the app.</summary>
public class ScanSummary
{
    public int Added { get; set; }

    /// <summary>Changed on disk and re-read.</summary>
    public int Updated { get; set; }

    /// <summary>Newly marked Missing in this scan.</summary>
    public int Missing { get; set; }

    /// <summary>Missing books whose file came back.</summary>
    public int Restored { get; set; }

    /// <summary>Files that couldn't be read in this scan.</summary>
    public int Errors { get; set; }

    /// <summary>Folders that don't fit the library's layout (image folders) and were ignored.</summary>
    public int SkippedFolders { get; set; }

    public double DurationSeconds { get; set; }
}
