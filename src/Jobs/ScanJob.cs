using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Models;
using ComicServer.Models.ModelsDal;
using ComicServer.Services;
using Hangfire;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace ComicServer.Jobs;

/// <summary>
/// Runs a library scan queued by <see cref="JobService"/>. Progress and the result are written to the
/// Job row, which the app polls.
/// </summary>
/// <remarks>
/// The Job and Library rows are updated with ExecuteUpdate instead of tracked entities: the scanner
/// clears the change tracker between batches, which would silently drop tracked changes here.
/// </remarks>
public class ScanJob
{
    private readonly AppDbContext _db;
    private readonly LibraryScanner _scanner;
    private readonly JobService _jobService;
    private readonly ILogger<ScanJob> _logger;

    public ScanJob(AppDbContext db, LibraryScanner scanner, JobService jobService, ILogger<ScanJob> logger)
    {
        _db = db;
        _scanner = scanner;
        _jobService = jobService;
        _logger = logger;
    }

    // No automatic retries: a failed scan is reported on the Job row and the admin (or the schedule) scans again
    [AutomaticRetry(Attempts = 0)]
    public async Task RunAsync(Guid jobId, CancellationToken cancellationToken)
    {
        var job = await _db.Jobs.AsNoTracking().FirstOrDefaultAsync(x => x.Id == jobId, cancellationToken);
        if (job == null)
        {
            return;
        }

        // Only a job that's still waiting runs: one marked failed by a restart (or finished) stays as it is
        if (job.Status != JobStatus.Queued)
        {
            return;
        }

        try
        {
            var library = job.LibraryId == null
                ? null
                : await _db.Libraries.AsNoTracking().FirstOrDefaultAsync(x => x.Id == job.LibraryId, cancellationToken);
            if (library == null)
            {
                await FinishAsync(jobId, JobStatus.Failed, "The library was deleted.", null);
                return;
            }

            await _db.Jobs.Where(x => x.Id == jobId).ExecuteUpdateAsync(x => x
                .SetProperty(j => j.Status, JobStatus.Running)
                .SetProperty(j => j.StartedAt, DateTime.UtcNow)
                .SetProperty(j => j.Progress, 0), cancellationToken);

            var summary = await _scanner.ScanAsync(library, (progress, message) => ReportAsync(jobId, progress, message), cancellationToken);

            // Writable is re-checked on every scan (spec 9.3): the mount may have changed
            bool isWritable = LibraryService.IsFolderWritable(library.Path);
            await _db.Libraries.Where(x => x.Id == library.Id).ExecuteUpdateAsync(x => x
                .SetProperty(l => l.IsWritable, isWritable)
                .SetProperty(l => l.LastScannedAt, DateTime.UtcNow), cancellationToken);

            await FinishAsync(jobId, JobStatus.Completed, Describe(summary), summary);

            // Covers for new and changed books, on the low-priority queue
            await _jobService.QueueThumbnailsIfNeededAsync(library.Id);
        }
        catch (ScanAbortedException e)
        {
            await FinishAsync(jobId, JobStatus.Failed, e.Message, null);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            // Server shutting down: Hangfire runs the job again after the restart, so leave it as Running
            throw;
        }
        catch (Exception e)
        {
            _logger.LogError(e, "Scan job {JobId} failed", jobId);
            await FinishAsync(jobId, JobStatus.Failed, $"The scan failed: {e.Message}", null);
        }
    }

    private async Task ReportAsync(Guid jobId, int progress, string message)
    {
        await _db.Jobs.Where(x => x.Id == jobId).ExecuteUpdateAsync(x => x
            .SetProperty(j => j.Progress, progress)
            .SetProperty(j => j.Message, message));
    }

    private async Task FinishAsync(Guid jobId, JobStatus status, string message, ScanSummary summary)
    {
        // Loaded and saved as an entity because the summary is a JSON column; not cancellable,
        // so the result is saved even when the server is shutting down
        _db.ChangeTracker.Clear();
        var job = await _db.Jobs.FirstAsync(x => x.Id == jobId, CancellationToken.None);
        job.Status = status;
        job.Progress = 100;
        job.Message = message;
        job.ScanSummary = summary;
        job.FinishedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(CancellationToken.None);
    }

    /// <summary>One-line result for the job list, e.g. "12 added, 1 missing, 2 errors".</summary>
    private static string Describe(ScanSummary summary)
    {
        var parts = new List<string>();
        if (summary.Added > 0) { parts.Add($"{summary.Added} added"); }
        if (summary.Updated > 0) { parts.Add($"{summary.Updated} updated"); }
        if (summary.Restored > 0) { parts.Add($"{summary.Restored} restored"); }
        if (summary.Missing > 0) { parts.Add($"{summary.Missing} missing"); }
        if (summary.Errors > 0) { parts.Add($"{summary.Errors} errors"); }
        if (summary.SkippedFolders > 0) { parts.Add($"{summary.SkippedFolders} folders skipped"); }

        return parts.Count == 0 ? "No changes" : string.Join(", ", parts);
    }
}
