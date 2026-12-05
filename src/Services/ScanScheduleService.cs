using System;
using System.Linq;
using ComicServer.Data;
using ComicServer.Models;
using ComicServer.Models.ModelsDal;
using Hangfire;

namespace ComicServer.Services;

/// <summary>
/// Keeps one Hangfire recurring job per library in step with the library's scan schedule.
/// The recurring job only queues a scan (same as "Scan now"), so scheduled and manual scans behave the same.
/// </summary>
public class ScanScheduleService : ContextService
{
    private readonly IRecurringJobManager _recurringJobs;

    public ScanScheduleService(IRecurringJobManager recurringJobs)
    {
        _recurringJobs = recurringJobs;
    }

    public void Sync(Library library)
    {
        string cron = ToCron(library);
        if (cron == null)
        {
            Remove(library.Id);
            return;
        }

        Guid libraryId = library.Id;
        _recurringJobs.AddOrUpdate<JobService>(
            RecurringJobId(libraryId),
            x => x.QueueScanAsync(libraryId),
            cron,
            // Server local time, from TZ in .env
            new RecurringJobOptions { TimeZone = TimeZoneInfo.Local });
    }

    public void Remove(Guid libraryId)
    {
        _recurringJobs.RemoveIfExists(RecurringJobId(libraryId));
    }

    /// <summary>
    /// Re-applies every library's schedule on startup, so schedules follow code changes and a changed TZ.
    /// </summary>
    public void SyncAll(AppDbContext db)
    {
        foreach (var library in db.Libraries.ToList())
        {
            Sync(library);
        }
    }

    private static string RecurringJobId(Guid libraryId)
    {
        return $"scan-library-{libraryId}";
    }

    /// <summary>Cron expression for the schedule, or null when scheduled scans are off.</summary>
    private static string ToCron(Library library)
    {
        var time = library.ScanTimeOfDay;
        return library.ScanSchedule switch
        {
            ScanSchedule.EveryHours => $"0 */{library.ScanIntervalHours} * * *",
            ScanSchedule.Daily => $"{time.Minute} {time.Hour} * * *",
            ScanSchedule.Weekly => $"{time.Minute} {time.Hour} * * {(int)library.ScanDayOfWeek}",
            _ => null
        };
    }
}
