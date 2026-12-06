using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Models.ModelsDal;
using ComicServer.Models.ModelsDto;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace ComicServer.Services;

/// <summary>App passwords for external (OPDS) readers, spec 5.8; they log in with HTTP Basic (spec 8.2).</summary>
public class AppPasswordService
{
    private const int MaxPerUser = 20;

    // No 0/o, 1/l/i: the password may be typed by hand on a phone
    private const string Alphabet = "abcdefghjkmnpqrstuvwxyz23456789";

    // "Last used" is written at most this often: reader apps send the password with every page
    private static readonly TimeSpan LastUsedResolution = TimeSpan.FromMinutes(10);

    // A verified login is remembered this long, so page streaming doesn't hit the database twice per page
    private static readonly TimeSpan VerifiedFor = TimeSpan.FromMinutes(1);

    private readonly AppDbContext _db;
    private readonly IMemoryCache _cache;

    public AppPasswordService(AppDbContext db, IMemoryCache cache)
    {
        _db = db;
        _cache = cache;
    }

    public record VerifiedUser(Guid UserId, string Username, bool IsAdmin);

    /// <summary>The user for a username + app password, or null. A revoked password stops working within a minute.</summary>
    public async Task<VerifiedUser> VerifyAsync(string username, string password)
    {
        string normalized = AuthService.NormalizeUsername(username);
        string hash = TokenService.HashRefreshToken(password.Trim().ToLowerInvariant());
        var key = ("app-password", normalized, hash);
        if (_cache.TryGetValue(key, out VerifiedUser cached))
        {
            return cached;
        }

        var match = await _db.AppPasswords.AsNoTracking()
            .Where(x => x.Hash == hash)
            .Join(_db.Users.Where(u => u.NormalizedUsername == normalized), x => x.UserId, u => u.Id,
                (x, u) => new { x.Id, x.LastUsedAt, User = new VerifiedUser(u.Id, u.Username, u.IsAdmin) })
            .FirstOrDefaultAsync();
        if (match == null)
        {
            return null;
        }

        var now = DateTime.UtcNow;
        if (match.LastUsedAt == null || now - match.LastUsedAt > LastUsedResolution)
        {
            await _db.AppPasswords.Where(x => x.Id == match.Id).ExecuteUpdateAsync(s => s.SetProperty(x => x.LastUsedAt, now));
        }

        _cache.Set(key, match.User, new MemoryCacheEntryOptions { Size = 1, AbsoluteExpirationRelativeToNow = VerifiedFor });
        return match.User;
    }

    public async Task<List<AppPasswordDto>> ListAsync(Guid userId)
    {
        return await _db.AppPasswords.AsNoTracking()
            .Where(x => x.UserId == userId)
            .OrderBy(x => x.CreatedAt)
            .Select(x => new AppPasswordDto { Id = x.Id, Name = x.Name, CreatedAt = x.CreatedAt, LastUsedAt = x.LastUsedAt })
            .ToListAsync();
    }

    public async Task<CreatedAppPasswordDto> CreateAsync(Guid userId, string name)
    {
        if (await _db.AppPasswords.CountAsync(x => x.UserId == userId) >= MaxPerUser)
        {
            throw ApiException.BadRequest($"You can have at most {MaxPerUser} app passwords. Revoke one you no longer use.");
        }

        string password = Generate();
        var entity = new AppPassword
        {
            Id = Guid.CreateVersion7(),
            UserId = userId,
            Name = name.Trim(),
            Hash = TokenService.HashRefreshToken(password),
            CreatedAt = DateTime.UtcNow
        };
        _db.AppPasswords.Add(entity);
        await _db.SaveChangesAsync();

        return new CreatedAppPasswordDto
        {
            AppPassword = new AppPasswordDto { Id = entity.Id, Name = entity.Name, CreatedAt = entity.CreatedAt },
            Password = password
        };
    }

    public async Task DeleteAsync(Guid userId, Guid id)
    {
        int deleted = await _db.AppPasswords.Where(x => x.Id == id && x.UserId == userId).ExecuteDeleteAsync();
        if (deleted == 0)
        {
            throw ApiException.NotFound("App password not found.");
        }
    }

    /// <summary>"abcd-efgh-jkmn-pqrs": 16 random characters (80 bits) in groups of four.</summary>
    private static string Generate()
    {
        var chars = Enumerable.Range(0, 16).Select(_ => Alphabet[RandomNumberGenerator.GetInt32(Alphabet.Length)]).ToArray();
        return string.Join("-", chars.Chunk(4).Select(group => new string(group)));
    }
}
