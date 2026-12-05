using System;
using System.IO;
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
public class ScanJob
{
    private readonly AppDbContext _db;
    private readonly ILogger<ScanJob> _logger;

    public ScanJob(AppDbContext db, ILogger<ScanJob> logger)
    {
        _db = db;
        _logger = logger;
    }

    // No automatic retries: a failed scan is reported on the Job row and the admin (or the schedule) scans again
    [AutomaticRetry(Attempts = 0)]
    public async Task RunAsync(Guid jobId, CancellationToken cancellationToken)
    {
        var job = await _db.Jobs.Include(x => x.Library).FirstOrDefaultAsync(x => x.Id == jobId, cancellationToken);
        if (job == null)
        {
            return;
        }

        try
        {
            var library = job.Library;
            if (library == null)
            {
                await FinishAsync(job, JobStatus.Failed, "The library was deleted.");
                return;
            }

            job.Status = JobStatus.Running;
            job.StartedAt = DateTime.UtcNow;
            job.Message = "Checking the library folder";
            await _db.SaveChangesAsync(cancellationToken);

            // An unreachable root (e.g. NAS offline) aborts the scan instead of marking every book missing
            if (!Directory.Exists(library.Path))
            {
                await FinishAsync(job, JobStatus.Failed, $"The library folder '{library.Path}' can't be reached. Nothing was changed.");
                return;
            }

            library.IsWritable = LibraryService.IsFolderWritable(library.Path);

            // TODO Phase 1b: the actual scan (series, books, metadata, missing/restored, summary)

            library.LastScannedAt = DateTime.UtcNow;
            await FinishAsync(job, JobStatus.Completed, "The library folder is reachable.");
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            // Server shutting down: Hangfire runs the job again after the restart, so leave it as Running
            throw;
        }
        catch (Exception e)
        {
            _logger.LogError(e, "Scan job {JobId} failed", jobId);
            await FinishAsync(job, JobStatus.Failed, $"The scan failed: {e.Message}");
        }
    }

    private async Task FinishAsync(Job job, JobStatus status, string message)
    {
        job.Status = status;
        job.Progress = 100;
        job.Message = message;
        job.FinishedAt = DateTime.UtcNow;

        // Not cancellable: the result must be saved even when the server is shutting down
        await _db.SaveChangesAsync(CancellationToken.None);
    }
}
