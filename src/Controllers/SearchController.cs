using System.Threading.Tasks;
using ComicServer.Models.ModelsDto;
using ComicServer.Services;
using Microsoft.AspNetCore.Mvc;

namespace ComicServer.Controllers;

[ApiController]
[Route("api/v1/search")]
public class SearchController : ControllerBase
{
    private readonly SearchService _searchService;

    public SearchController(SearchService searchService)
    {
        _searchService = searchService;
    }

    /// <summary>Series and books whose name contains the text.</summary>
    [HttpGet]
    public async Task<SearchResultDto> Search([FromQuery] string q, [FromQuery] int limit = 20)
    {
        return await _searchService.SearchAsync(User.GetUserId(), q, limit);
    }
}
