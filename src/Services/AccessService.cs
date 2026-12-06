using System;
using System.Linq;
using System.Threading.Tasks;
using ComicServer.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace ComicServer.Services;

/// <summary>
/// Loads the restrictions of the user a request is for into <see cref="UserAccess"/>. Cached for a few
/// minutes per user (one less query per request); changing a user forgets their entry.
/// </summary>
public class AccessService
{
    private static readonly TimeSpan CacheTime = TimeSpan.FromMinutes(5);

    private readonly AppDbContext _db;
    private readonly UserAccess _access;
    private readonly IMemoryCache _cache;

    public AccessService(AppDbContext db, UserAccess access, IMemoryCache cache)
    {
        _db = db;
        _access = access;
        _cache = cache;
    }

    public async Task LoadAsync(Guid userId)
    {
        if (!_cache.TryGetValue(CacheKey(userId), out AccessRules rules))
        {
            var user = await _db.Users.AsNoTracking()
                .Where(x => x.Id == userId)
                .Select(x => new { x.IsAdmin, x.AgeLimit, x.HideUnrated, Hidden = x.HiddenLibraries.Select(h => h.LibraryId).ToList() })
                .FirstOrDefaultAsync();

            rules = user == null || user.IsAdmin ? AccessRules.None : new AccessRules(user.Hidden, user.AgeLimit, user.HideUnrated);
            _cache.Set(CacheKey(userId), rules, new MemoryCacheEntryOptions { Size = 1, AbsoluteExpirationRelativeToNow = CacheTime });
        }

        _access.Set(rules);
    }

    /// <summary>Call after changing a user's role or restrictions, so the next request reads them again.</summary>
    public void Forget(Guid userId)
    {
        _cache.Remove(CacheKey(userId));
    }

    private static string CacheKey(Guid userId)
    {
        return $"access:{userId}";
    }
}
