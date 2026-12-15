using System;
using System.Collections.Concurrent;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Media;
using ComicServer.Models;
using ComicServer.Services;
using Hangfire;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace ComicServer.Jobs;

/// <summary>
/// Makes thumbnails for a library's books that need one (new or changed). Runs on the low-priority queue
/// after a scan, so new books appear right away and their covers fill in shortly after.
/// </summary>
public class ThumbnailJob
{
    // Books per round: generated in parallel, then saved
    private const int BatchSize = 32;

    // Decoding/encoding is CPU-heavy; leave room for the rest of the server
    private static readonly int Parallelism = Math.Max(1, Environment.ProcessorCount / 2);

    private readonly AppDbContext _db;
    private readonly ThumbnailService _thumbnails;
    private readonly JobService _jobService;
    private readonly ILogger<ThumbnailJob> _logger;

    public ThumbnailJob(AppDbContext db, ThumbnailService thumbnails, JobService jobService, ILogger<ThumbnailJob> logger)
    {
        _db = db;
        _thumbnails = thumbnails;
        _jobService = jobService;
        _logger = logger;
    }

    [Queue(JobService.LowPriorityQueue)]
    [AutomaticRetry(Attempts = 0)]
    public async Task RunAsync(Guid jobId, CancellationToken cancellationToken)
    {
        var job = await _db.Jobs.AsNoTracking().FirstOrDefaultAsync(x => x.Id == jobId, cancellationToken);
        if (job?.LibraryId == null)
        {
            return;
        }

        // Only a job that's still waiting runs: one marked failed by a restart (or finished) stays as it is
        if (job.Status != JobStatus.Queued)
        {
            return;
        }

        Guid libraryId = job.LibraryId.Value;
        int created = 0, failed = 0;

        try
        {
            int total = await Pending(libraryId).CountAsync(cancellationToken);
            await _db.Jobs.Where(x => x.Id == jobId).ExecuteUpdateAsync(x => x
                .SetProperty(j => j.Status, JobStatus.Running)
                .SetProperty(j => j.StartedAt, DateTime.UtcNow)
                .SetProperty(j => j.Message, $"Making thumbnails (0 of {total})"), cancellationToken);

            // Keep going until nothing is pending: a scan may add books while this job runs
            while (true)
            {
                var batch = await Pending(libraryId)
                    .OrderBy(x => x.Id)
                    .Take(BatchSize)
                    .Select(x => new { x.Id, x.Path, x.Kind, x.CoverPage, x.FileModifiedAt })
                    .ToListAsync(cancellationToken);
                if (batch.Count == 0)
                {
                    break;
                }

                var results = new ConcurrentBag<(Guid Id, DateTime FileModifiedAt, ThumbnailResult Result)>();
                await Parallel.ForEachAsync(batch, new ParallelOptions { MaxDegreeOfParallelism = Parallelism, CancellationToken = cancellationToken }, (book, _) =>
                {
                    ThumbnailResult result = null;
                    try
                    {
                        result = CoverImage.CreateThumbnails(book.Path, book.Kind, book.CoverPage,
                            _thumbnails.GetPath(book.Id, ThumbnailSize.Grid), _thumbnails.GetPath(book.Id, ThumbnailSize.Detail));
                    }
                    catch (Exception e)
                    {
                        _logger.LogInformation("No thumbnail for {Path}: {Message}", book.Path, e.Message);
                    }

                    results.Add((book.Id, book.FileModifiedAt, result));
                    return ValueTask.CompletedTask;
                });

                foreach (var (id, fileModifiedAt, result) in results)
                {
                    if (result == null)
                    {
                        failed++;
                        _thumbnails.DeleteFiles([id]);
                    }
                    else
                    {
                        created++;
                    }

                    // Only if the file wasn't changed again meanwhile (then the next round makes a fresh one)
                    var now = DateTime.UtcNow;
                    await _db.Books.Where(x => x.Id == id && x.FileModifiedAt == fileModifiedAt && x.ThumbnailGeneratedAt == null)
                        .ExecuteUpdateAsync(x => x
                            .SetProperty(b => b.ThumbnailGeneratedAt, now)
                            .SetProperty(b => b.HasThumbnail, result != null)
                            .SetProperty(b => b.ThumbWidth, result == null ? null : result.Width)
                            .SetProperty(b => b.ThumbHeight, result == null ? null : result.Height)
                            .SetProperty(b => b.Thumbhash, result == null ? null : result.Thumbhash), cancellationToken);
                }

                int done = created + failed;
                total = Math.Max(total, done);
                await _db.Jobs.Where(x => x.Id == jobId).ExecuteUpdateAsync(x => x
                    .SetProperty(j => j.Progress, Math.Min(99, done * 100 / total))
                    .SetProperty(j => j.Message, $"Making thumbnails ({done} of {total})"), cancellationToken);
            }

            string made = created == 1 ? "1 thumbnail made" : $"{created} thumbnails made";
            string message = failed == 0 ? made : $"{made}, {failed} {(failed == 1 ? "book" : "books")} without a usable cover";
            await FinishAsync(jobId, JobStatus.Completed, message);

            // Books added in the moment between the last round and finishing would otherwise wait for the next scan.
            // Only after a success: a failing job queued again at once would fail again in a loop.
            await _jobService.QueueThumbnailsIfNeededAsync(libraryId);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            // Server shutting down: Hangfire runs the job again after the restart
            throw;
        }
        catch (Exception e)
        {
            _logger.LogError(e, "Thumbnail job {JobId} failed", jobId);
            await FinishAsync(jobId, JobStatus.Failed, $"Making thumbnails failed: {e.Message}");
        }
    }

    /// <summary>Visible books of the library that still need a thumbnail.</summary>
    private IQueryable<Models.ModelsDal.Book> Pending(Guid libraryId)
    {
        return _db.Books.AsNoTracking().Where(x => x.LibraryId == libraryId && x.ThumbnailGeneratedAt == null);
    }

    private async Task FinishAsync(Guid jobId, JobStatus status, string message)
    {
        await _db.Jobs.Where(x => x.Id == jobId).ExecuteUpdateAsync(x => x
            .SetProperty(j => j.Status, status)
            .SetProperty(j => j.Progress, 100)
            .SetProperty(j => j.Message, message)
            .SetProperty(j => j.FinishedAt, DateTime.UtcNow), CancellationToken.None);
    }
}
