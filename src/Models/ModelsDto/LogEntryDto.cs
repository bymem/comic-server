using System;
using Microsoft.Extensions.Logging;

namespace ComicServer.Models.ModelsDto;

/// <summary>One server log line (Settings → Logs).</summary>
public class LogEntryDto
{
    public DateTime Time { get; set; }
    public LogLevel Level { get; set; }

    /// <summary>Where it came from, e.g. ComicServer.Jobs.ScanJob.</summary>
    public string Category { get; set; }

    public string Message { get; set; }

    /// <summary>The full exception with stack trace, when there was one.</summary>
    public string Exception { get; set; }
}
