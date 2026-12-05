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

    /// <summary>
    /// Queues a scan of the library, or returns the scan that is already queued/running for it
    /// (one scan per library at a time). Called by "Scan now" and by the scan schedule.
    /// </summary>
    public async Task<JobDto> QueueScanAsync(Guid libraryId)
    {
        if (!await _db.Libraries.AnyAsync(x => x.Id == libraryId))
        {
            throw ApiException.NotFound("Library not found.");
        }

        var activeJob = await FindActiveScanAsync(libraryId);
        if (activeJob != null)
        {
            return activeJob;
        }

        var job = new Job
        {
            Id = Guid.CreateVersion7(),
            Type = JobType.Scan,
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
            // Another request queued a scan for this library at the same moment — return that one
            return await FindActiveScanAsync(libraryId);
        }

        _backgroundJobs.Enqueue<ScanJob>(x => x.RunAsync(job.Id, CancellationToken.None));
        return await GetAsync(job.Id);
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

    private async Task<JobDto> FindActiveScanAsync(Guid libraryId)
    {
        return await _db.Jobs.AsNoTracking()
            .Where(x => x.LibraryId == libraryId && x.Type == JobType.Scan
                        && (x.Status == JobStatus.Queued || x.Status == JobStatus.Running))
            .Select(ToDtoExpression)
            .FirstOrDefaultAsync();
    }
}
