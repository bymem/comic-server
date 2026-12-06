using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;

namespace ComicServer.Models.ModelsDto;

/// <summary>One condition, e.g. Writers any of ["Alan Moore"], or Year range 1980–1989. Only the value fields the operator needs are used.</summary>
public class SmartListRuleDto
{
    [Required]
    public SmartListField? Field { get; set; }

    [Required]
    public SmartListOperator? Operator { get; set; }

    /// <summary>Text fields.</summary>
    [MaxLength(200)]
    public string Text { get; set; }

    /// <summary>Lists (any of / none of): names, or FileType / ReadingStatus values.</summary>
    public List<string> Values { get; set; }

    /// <summary>Numbers; Size is in MB. NumberTo is the end of a range.</summary>
    public double? Number { get; set; }
    public double? NumberTo { get; set; }

    /// <summary>Dates (whole days). DateTo is the end of a range, inclusive.</summary>
    public DateOnly? Date { get; set; }
    public DateOnly? DateTo { get; set; }

    /// <summary>Yes/no fields.</summary>
    public bool? Flag { get; set; }
}

public class SmartListGroupDto
{
    /// <summary>And: all rules match. Or: any rule matches. Not: no rule matches.</summary>
    public SmartListJoiner Joiner { get; set; }

    public List<SmartListRuleDto> Rules { get; set; } = new();
}

public class SmartListFilterDto
{
    /// <summary>And or Or between the groups.</summary>
    public SmartListJoiner Joiner { get; set; }

    public List<SmartListGroupDto> Groups { get; set; } = new();
}

public class SmartListDto
{
    public Guid Id { get; set; }
    public string Name { get; set; }
    public string Description { get; set; }
    public SmartListFilterDto Filter { get; set; }
    public SmartListGrouping Grouping { get; set; }
    public SmartListSort SortBy { get; set; }
    public bool SortDescending { get; set; }

    /// <summary>Place among the rows on Home (0 = first); null when not pinned.</summary>
    public int? PinPosition { get; set; }

    public DateTime UpdatedAt { get; set; }
}

/// <summary>Filter, grouping and sort of a smart list; also what the editor's live preview sends.</summary>
public class SmartListQueryRequest
{
    [Required]
    public SmartListFilterDto Filter { get; set; }

    public SmartListGrouping Grouping { get; set; }
    public SmartListSort SortBy { get; set; }
    public bool SortDescending { get; set; }
}

public class SaveSmartListRequest : SmartListQueryRequest
{
    [Required]
    [MaxLength(100)]
    public string Name { get; set; }

    [MaxLength(500)]
    public string Description { get; set; }
}

/// <summary>A book in a smart list's results, with the group it belongs to (when grouped).</summary>
public class SmartListItemDto
{
    public BookDto Book { get; set; }

    /// <summary>Series or library name; null without grouping.</summary>
    public string Group { get; set; }

    /// <summary>The series or library id of the group.</summary>
    public Guid? GroupId { get; set; }
}

public class SmartListPageDto
{
    public List<SmartListItemDto> Items { get; set; }
    public string NextCursor { get; set; }

    /// <summary>All matching books; only on the first page.</summary>
    public int? Total { get; set; }
}

public class SmartListPinsRequest
{
    /// <summary>The smart lists to show on Home, in order. Lists left out are unpinned.</summary>
    [Required]
    public List<Guid> SmartListIds { get; set; }
}
