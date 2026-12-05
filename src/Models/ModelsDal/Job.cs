using System;

namespace ComicServer.Models.ModelsDal;

/// <summary>
/// A background job (scan, thumbnails, …) as the app sees it: status and progress for polling,
/// and the history list. The actual execution is done by Hangfire.
/// </summary>
public class Job
{
    public Guid Id { get; set; }
    public JobType Type { get; set; }

    /// <summary>Null for jobs that aren't about one library, or when the library was deleted.</summary>
    public Guid? LibraryId { get; set; }
    public Library Library { get; set; }

    public JobStatus Status { get; set; }

    /// <summary>0–100.</summary>
    public int Progress { get; set; }

    /// <summary>What the job is doing now, or the result / error when finished.</summary>
    public string Message { get; set; }

    /// <summary>Counts for a finished scan (null for other job types). Stored as JSON.</summary>
    public ScanSummary ScanSummary { get; set; }

    public DateTime CreatedAt { get; set; }
    public DateTime? StartedAt { get; set; }
    public DateTime? FinishedAt { get; set; }
}
