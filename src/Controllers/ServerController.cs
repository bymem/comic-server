using System.Threading.Tasks;
using ComicServer.Models.ModelsDto;
using ComicServer.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ComicServer.Controllers;

/// <summary>Settings → Server: information (admin) and server-wide settings.</summary>
[ApiController]
[Route("api/v1/server")]
public class ServerController : ControllerBase
{
    private readonly ServerService _server;

    public ServerController(ServerService server)
    {
        _server = server;
    }

    [HttpGet("info")]
    [Authorize(Roles = Extensions.RoleAdmin)]
    public async Task<ServerInfoDto> Info()
    {
        return await _server.InfoAsync();
    }

    /// <summary>Readable by every logged-in user: the app shows the public address in the reader-app setup help.</summary>
    [HttpGet("settings")]
    public async Task<ServerSettingsDto> Settings()
    {
        return await _server.SettingsAsync();
    }

    [HttpPut("settings")]
    [Authorize(Roles = Extensions.RoleAdmin)]
    public async Task<ServerSettingsDto> UpdateSettings(UpdateServerSettingsRequest request)
    {
        return await _server.UpdateSettingsAsync(request);
    }

    /// <summary>How panels are found for panel by panel reading, and the AI model's state.</summary>
    [HttpGet("panel-detection")]
    [Authorize(Roles = Extensions.RoleAdmin)]
    public async Task<PanelDetectionDto> PanelDetection()
    {
        return await _server.PanelDetectionAsync();
    }

    [HttpPut("panel-detection")]
    [Authorize(Roles = Extensions.RoleAdmin)]
    public async Task<PanelDetectionDto> UpdatePanelDetection(UpdatePanelDetectionRequest request)
    {
        return await _server.UpdatePanelDetectionAsync(request);
    }
}
