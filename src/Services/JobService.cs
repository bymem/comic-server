using System;
using System.Linq;
using System.Linq.Expressions;
using System.Threading;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Jobs;
using ComicServer.Models;
using ComicServer.Models.ModelsDal;
using ComicServer.Models.ModelsDto;
using Hangfire;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ComicServer.Services;

/// <summary>Queues background jobs and serves their status for the app (which polls while a job runs).</summary>
public class JobService : ContextService
{
    private static readonly Expression<Func<Job, JobDto>> ToDtoExpression = x => new JobDto
    {
        Id = x.Id,
        Type = x.Type,
        LibraryId = x.LibraryId,
        LibraryName = x.Library.Name,
        Status = x.Status,
        Progress = x.Progress,
        Message = x.Message,
        ScanSummary = x.ScanSummary,
        CreatedAt = x.CreatedAt,
        StartedAt = x.StartedAt,
        FinishedAt = x.FinishedAt
    };

    private readonly AppDbContext _db;
    private readonly IBackgroundJobClient _backgroundJobs;

    public JobService(AppDbContext db, IBackgroundJobClient backgroundJobs)
    {
        _db = db;
        _backgroundJobs = backgroundJobs;
    }

    /// <summary>Hangfire queue for background work that may wait (thumbnails); scans use "default".</summary>
    public const string LowPriorityQueue = "low";

    /// <summary>
    /// Queues a scan of the library, or returns the scan that is already queued/running for it
    /// (one scan per library at a time). Called by "Scan now" and by the scan schedule.
    /// </summary>
    public async Task<JobDto> QueueScanAsync(Guid libraryId)
    {
        return await QueueAsync(libraryId, JobType.Scan,
            jobId => _backgroundJobs.Enqueue<ScanJob>(x => x.RunAsync(jobId, CancellationToken.None)));
    }

    /// <summary>Queues thumbnail generation for the library when any visible book still needs one.</summary>
    public async Task QueueThumbnailsIfNeededAsync(Guid libraryId)
    {
        if (await _db.Books.AnyAsync(x => x.LibraryId == libraryId && x.ThumbnailGeneratedAt == null))
        {
            await QueueAsync(libraryId, JobType.Thumbnails,
                jobId => _backgroundJobs.Enqueue<ThumbnailJob>(x => x.RunAsync(jobId, CancellationToken.None)));
        }
    }

    /// <summary>Creates the Job row and hands it to Hangfire, unless a job of this type is already active for the library.</summary>
    private async Task<JobDto> QueueAsync(Guid libraryId, JobType type, Action<Guid> enqueue)
    {
        if (!await _db.Libraries.AnyAsync(x => x.Id == libraryId))
        {
            throw ApiException.NotFound("Library not found.");
        }

        var activeJob = await FindActiveAsync(libraryId, type);
        if (activeJob != null)
        {
            return activeJob;
        }

        var job = new Job
        {
            Id = Guid.CreateVersion7(),
            Type = type,
            LibraryId = libraryId,
            Status = JobStatus.Queued,
            Message = "Waiting to start",
            CreatedAt = DateTime.UtcNow
        };
        _db.Jobs.Add(job);

        try
        {
            await _db.SaveChangesAsync();
        }
        catch (DbUpdateException e) when (e.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            // Another request queued the same job at the same moment — return that one.
            // Detach the failed insert, or the next SaveChanges in this scope would try it again.
            _db.Entry(job).State = EntityState.Detached;
            return await FindActiveAsync(libraryId, type);
        }

        enqueue(job.Id);
        return await GetAsync(job.Id);
    }

    /// <summary>Message of a job that was waiting or running when the server stopped.</summary>
    public const string InterruptedMessage = "Stopped by a server restart";

    /// <summary>
    /// Run on startup, before the job worker starts: jobs still waiting or running were cut off by the restart,
    /// so they are marked failed. Otherwise they'd look busy forever, hiding "Scan now" and blocking new jobs
    /// for their library. If Hangfire later picks an interrupted job up again, the job sees this and stops.
    /// </summary>
    public async Task<int> FailInterruptedAsync()
    {
        return await _db.Jobs
            .Where(x => x.Status == JobStatus.Queued || x.Status == JobStatus.Running)
            .ExecuteUpdateAsync(x => x
                .SetProperty(j => j.Status, JobStatus.Failed)
                .SetProperty(j => j.Message, InterruptedMessage)
                .SetProperty(j => j.FinishedAt, DateTime.UtcNow));
    }

    public async Task<JobDto> GetAsync(Guid id)
    {
        return await _db.Jobs.AsNoTracking()
                   .Where(x => x.Id == id)
                   .Select(ToDtoExpression)
                   .FirstOrDefaultAsync()
               ?? throw ApiException.NotFound("Job not found.");
    }

    /// <summary>Job history, newest first. Cursor = the id of the last job on the previous page.</summary>
    public async Task<PagedResult<JobDto>> ListAsync(Guid? libraryId, string after, int limit)
    {
        limit = Math.Clamp(limit, 1, 100);
        var query = _db.Jobs.AsNoTracking();

        if (libraryId != null)
        {
            query = query.Where(x => x.LibraryId == libraryId);
        }

        if (!string.IsNullOrEmpty(after))
        {
            if (!Guid.TryParse(after, out var afterId))
            {
                throw ApiException.BadRequest("Invalid cursor.");
            }

            // Guid v7 ids are time-ordered, so "older than the cursor" is a simple keyset condition
            query = query.Where(x => x.Id.CompareTo(afterId) < 0);
        }

        // One extra row tells whether there is a next page
        var items = await query
            .OrderByDescending(x => x.Id)
            .Take(limit + 1)
            .Select(ToDtoExpression)
            .ToListAsync();

        string nextCursor = null;
        if (items.Count > limit)
        {
            items.RemoveAt(limit);
            nextCursor = items[^1].Id.ToString();
        }

        return new PagedResult<JobDto> { Items = items, NextCursor = nextCursor };
    }

    private async Task<JobDto> FindActiveAsync(Guid libraryId, JobType type)
    {
        return await _db.Jobs.AsNoTracking()
            .Where(x => x.LibraryId == libraryId && x.Type == type
                        && (x.Status == JobStatus.Queued || x.Status == JobStatus.Running))
            .Select(ToDtoExpression)
            .FirstOrDefaultAsync();
    }
}
