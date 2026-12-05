using System;

namespace ComicServer.Models.ModelsDto;

public class JobDto
{
    public Guid Id { get; set; }
    public JobType Type { get; set; }
    public Guid? LibraryId { get; set; }
    public string LibraryName { get; set; }
    public JobStatus Status { get; set; }
    public int Progress { get; set; }
    public string Message { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? StartedAt { get; set; }
    public DateTime? FinishedAt { get; set; }
}
