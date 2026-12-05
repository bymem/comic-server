using System;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Mvc.Infrastructure;

namespace ComicServer;

/// <summary>
/// An expected error a service can throw (not found, conflict, …). Turned into a
/// ProblemDetails response with that status code by <see cref="ApiExceptionFilter"/>,
/// so services don't need to return result objects and controllers stay thin.
/// </summary>
public class ApiException : Exception
{
    public int StatusCode { get; }

    public ApiException(int statusCode, string message) : base(message)
    {
        StatusCode = statusCode;
    }

    public static ApiException BadRequest(string message) => new(StatusCodes.Status400BadRequest, message);
    public static ApiException Unauthorized(string message) => new(StatusCodes.Status401Unauthorized, message);
    public static ApiException Forbidden(string message) => new(StatusCodes.Status403Forbidden, message);
    public static ApiException NotFound(string message) => new(StatusCodes.Status404NotFound, message);
    public static ApiException Conflict(string message) => new(StatusCodes.Status409Conflict, message);
}

/// <summary>Global MVC filter: <see cref="ApiException"/> → ProblemDetails. Other exceptions go to the exception handler.</summary>
public class ApiExceptionFilter : IExceptionFilter
{
    private readonly ProblemDetailsFactory _problemDetailsFactory;

    public ApiExceptionFilter(ProblemDetailsFactory problemDetailsFactory)
    {
        _problemDetailsFactory = problemDetailsFactory;
    }

    public void OnException(ExceptionContext context)
    {
        if (context.Exception is not ApiException apiException)
        {
            return;
        }

        var problem = _problemDetailsFactory.CreateProblemDetails(context.HttpContext, apiException.StatusCode, detail: apiException.Message);
        context.Result = new ObjectResult(problem) { StatusCode = apiException.StatusCode };
        context.ExceptionHandled = true;
    }
}
