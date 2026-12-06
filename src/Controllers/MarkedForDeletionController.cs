using System.Collections.Generic;
using System.Threading.Tasks;
using ComicServer.Models.ModelsDto;
using ComicServer.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace ComicServer.Controllers;

/// <summary>Settings → Marked for deletion (admin, spec 2.7). Books are marked with the batch action MarkForDeletion.</summary>
[ApiController]
[Authorize(Roles = Extensions.RoleAdmin)]
[Route("api/v1/marked-for-deletion")]
public class MarkedForDeletionController : ControllerBase
{
    private readonly DeletionService _deletion;

    public MarkedForDeletionController(DeletionService deletion)
    {
        _deletion = deletion;
    }

    [HttpGet]
    public async Task<List<MarkedBookDto>> List()
    {
        return await _deletion.ListAsync();
    }

    /// <summary>Takes the mark off: the books show up again for everyone.</summary>
    [HttpPost("unmark")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Unmark(MarkedBooksRequest request)
    {
        await _deletion.UnmarkAsync(request.BookIds);
        return NoContent();
    }

    /// <summary>Deletes marked books: the files too, or from the server only. Reading history is kept.</summary>
    [HttpPost("delete")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(DeleteMarkedBooksRequest request)
    {
        await _deletion.DeleteAsync(User.GetUserId(), request.BookIds, request.DeleteFiles);
        return NoContent();
    }
}
