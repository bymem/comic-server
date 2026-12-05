using System.Threading.Tasks;
using BaseProject.Services;
using Microsoft.AspNetCore.Mvc;

namespace BaseProject.Controllers;

[ApiController]
[Route("api/[controller]")]
public class IndexController : ControllerBase
{
    private readonly SomeService _someService;

    public IndexController(SomeService someService)
    {
        _someService = someService;
    }
    
    [HttpGet()]
    public async Task<IActionResult> Index()
    {
        return Ok(new
        {
            Text = "Hello world from backend",
            Number = _someService.GenerateRandomNumber(100,500)
        });
    }
}