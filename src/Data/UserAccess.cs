using System;
using System.Collections.Generic;

namespace ComicServer.Data;

/// <summary>
/// What the user of the current request may see (spec 5.5, 5.6): hidden libraries and an age limit.
/// One per request (scoped); filled by AccessService, read by AppDbContext's global filters.
/// Unrestricted until filled, so background jobs and admins see everything.
/// </summary>
public class UserAccess
{
    public bool Restricted { get; private set; }
    public List<Guid> HiddenLibraryIds { get; private set; } = new();

    /// <summary>Highest minimum age shown; int.MaxValue = no limit.</summary>
    public int AgeLimit { get; private set; } = int.MaxValue;

    public bool HideUnrated { get; private set; }

    public void Set(AccessRules rules)
    {
        HiddenLibraryIds = rules.HiddenLibraryIds;
        AgeLimit = rules.AgeLimit ?? int.MaxValue;
        HideUnrated = rules.AgeLimit != null && rules.HideUnrated;
        Restricted = HiddenLibraryIds.Count > 0 || rules.AgeLimit != null;
    }
}

/// <summary>A user's restrictions as cached between requests. Admins get none.</summary>
public record AccessRules(List<Guid> HiddenLibraryIds, int? AgeLimit, bool HideUnrated)
{
    public static readonly AccessRules None = new(new List<Guid>(), null, false);
}
