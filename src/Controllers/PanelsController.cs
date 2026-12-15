using System.Threading.Tasks;
using ComicServer.Models.ModelsDto;
using ComicServer.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ComicServer.Controllers;

/// <summary>
/// Admins: how far finding panels is for a book, a series or a library, finding them ahead of reading
/// (or again), and forgetting them all.
/// </summary>
[ApiController]
[Authorize(Roles = Extensions.RoleAdmin)]
[Route("api/v1/panels")]
public class PanelsController : ControllerBase
{
    private readonly ReaderService _reader;

    public PanelsController(ReaderService reader)
    {
        _reader = reader;
    }

    [HttpGet("status")]
    public async Task<PanelStatusDto> Status([FromQuery] PanelScopeRequest scope)
    {
        return await _reader.PanelStatusAsync(scope);
    }

    [HttpPost("find")]
    public async Task<PanelStatusDto> Find(PanelScopeRequest scope)
    {
        return await _reader.FindPanelsAsync(scope);
    }

    /// <summary>Every book's panels are found again, when read or pre-scanned.</summary>
    [HttpDelete]
    public IActionResult ForgetAll()
    {
        _reader.ForgetAllPanels();
        return NoContent();
    }
}
