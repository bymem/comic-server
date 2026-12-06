using System.Collections.Generic;
using ComicServer.Logging;
using ComicServer.Models.ModelsDto;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;

namespace ComicServer.Controllers;

/// <summary>The newest server log lines (admin), from memory.</summary>
[ApiController]
[Authorize(Roles = Extensions.RoleAdmin)]
[Route("api/v1/logs")]
public class LogsController : ControllerBase
{
    private readonly LogBuffer _buffer;

    public LogsController(LogBuffer buffer)
    {
        _buffer = buffer;
    }

    /// <summary>Lines at or above the level, newest first.</summary>
    [HttpGet]
    public List<LogEntryDto> List([FromQuery] LogLevel level = LogLevel.Warning, [FromQuery] int limit = 200)
    {
        return _buffer.List(level, limit);
    }
}
