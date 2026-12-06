using System.Threading.Tasks;
using ComicServer.Models;
using ComicServer.Models.ModelsDto;
using ComicServer.Services;
using Microsoft.AspNetCore.Mvc;

namespace ComicServer.Controllers;

/// <summary>The logged-in user's own reading stats.</summary>
[ApiController]
[Route("api/v1/stats")]
public class StatsController : ControllerBase
{
    private readonly StatsService _stats;

    public StatsController(StatsService stats)
    {
        _stats = stats;
    }

    [HttpGet]
    public async Task<ReadingStatsDto> Get([FromQuery] StatsPeriod period = StatsPeriod.Week)
    {
        return await _stats.GetAsync(User.GetUserId(), period);
    }
}
