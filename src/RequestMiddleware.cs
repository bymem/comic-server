using System;
using System.IO;
using System.Net.WebSockets;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;

namespace ComicServer;

public class RequestMiddleware
{
    private readonly RequestDelegate _next;

    public RequestMiddleware(RequestDelegate next)
    {
        _next = next;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        // Disable caching for API endpoints by default. Endpoints that serve images
        // (thumbnails, pages) overwrite this with long-lived cache headers.
        if (context.Request.Path.StartsWithSegments("/api"))
        {
            context.Response.Headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0";
            context.Response.Headers["Pragma"] = "no-cache";
            context.Response.Headers["Expires"] = "-1";
        }

        // Other exceptions are left to the exception handler, which returns ProblemDetails
        try
        {
            await _next(context);
        }
        catch (WebSocketException)
        {
            // Ignore websocket exceptions
        }
        catch (AggregateException)
        {
            // Ignore websocket exceptions
        }
        catch (IOException)
        {
            // Handle IOException separately, often related to client disconnects
        }
    }
}
