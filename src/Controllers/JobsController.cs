using System;
using System.Threading.Tasks;
using ComicServer.Models.ModelsDto;
using ComicServer.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ComicServer.Controllers;

/// <summary>Background job status (admin). The app polls GET {id} every ~2 s while a job runs.</summary>
[ApiController]
[Authorize(Roles = Extensions.RoleAdmin)]
[Route("api/v1/jobs")]
public class JobsController : ControllerBase
{
    private readonly JobService _jobService;

    public JobsController(JobService jobService)
    {
        _jobService = jobService;
    }

    /// <summary>Job history, newest first.</summary>
    [HttpGet]
    public async Task<PagedResult<JobDto>> List([FromQuery] Guid? libraryId, [FromQuery] string after, [FromQuery] int limit = 50)
    {
        return await _jobService.ListAsync(libraryId, after, limit);
    }

    [HttpGet("{id:guid}")]
    public async Task<JobDto> Get(Guid id)
    {
        return await _jobService.GetAsync(id);
    }
}
