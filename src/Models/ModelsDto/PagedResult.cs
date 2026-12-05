using System.Collections.Generic;

namespace ComicServer.Models.ModelsDto;

/// <summary>One page of a cursor-paged list. Pass NextCursor as ?after= to get the next page; null = last page.</summary>
public class PagedResult<T>
{
    public List<T> Items { get; set; }
    public string NextCursor { get; set; }
}
