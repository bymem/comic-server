using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Models.ModelsDal;
using ComicServer.Models.ModelsDto;
using Microsoft.EntityFrameworkCore;

namespace ComicServer.Services;

/// <summary>App passwords for external (OPDS) readers, spec 5.8. Login with them comes with OPDS (Part 8).</summary>
public class AppPasswordService
{
    private const int MaxPerUser = 20;

    // No 0/o, 1/l/i: the password may be typed by hand on a phone
    private const string Alphabet = "abcdefghjkmnpqrstuvwxyz23456789";

    private readonly AppDbContext _db;

    public AppPasswordService(AppDbContext db)
    {
        _db = db;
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
