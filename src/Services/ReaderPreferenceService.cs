using System;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Models;
using ComicServer.Models.ModelsDal;
using ComicServer.Models.ModelsDto;
using Microsoft.EntityFrameworkCore;

namespace ComicServer.Services;

/// <summary>
/// Reader settings per user, library and kind of device (spec 4.7). A device kind without its own settings starts from
/// the ones last saved on another kind; with none saved at all, the library's type gives the defaults.
/// </summary>
public class ReaderPreferenceService : ContextService
{
    /// <summary>Stored JSON: enums as names, so the column stays readable and safe if enums are reordered.</summary>
    private static readonly JsonSerializerOptions JsonOptions = new() { Converters = { new JsonStringEnumConverter() } };

    private readonly AppDbContext _db;

    public ReaderPreferenceService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<ReaderSettingsDto> GetAsync(Guid userId, Guid libraryId, ReaderDevice device)
    {
        var library = await _db.Libraries.AsNoTracking()
                          .Where(x => x.Id == libraryId)
                          .Select(x => new { x.Type })
                          .FirstOrDefaultAsync()
                      ?? throw ApiException.NotFound("Library not found.");

        // This device kind's own row first, then the most recently saved one
        string json = await _db.ReaderPreferences.AsNoTracking()
            .Where(x => x.UserId == userId && x.LibraryId == libraryId)
            .OrderByDescending(x => x.Device == device)
            .ThenByDescending(x => x.UpdatedAt)
            .Select(x => x.Settings)
            .FirstOrDefaultAsync();

        if (json == null)
        {
            return Defaults(library.Type);
        }

        // Settings saved before the e-book reader have no e-book part: the defaults fill it in
        var settings = JsonSerializer.Deserialize<ReaderSettingsDto>(json, JsonOptions);
        settings.Epub ??= new EpubSettingsDto();
        return settings;
    }

    /// <summary>The settings a user starts with in this library, for "reset to defaults".</summary>
    public async Task<ReaderSettingsDto> GetDefaultsAsync(Guid libraryId)
    {
        var library = await _db.Libraries.AsNoTracking()
                          .Where(x => x.Id == libraryId)
                          .Select(x => new { x.Type })
                          .FirstOrDefaultAsync()
                      ?? throw ApiException.NotFound("Library not found.");

        return Defaults(library.Type);
    }

    public async Task<ReaderSettingsDto> SaveAsync(Guid userId, Guid libraryId, ReaderDevice device, ReaderSettingsDto settings)
    {
        if (!await _db.Libraries.AnyAsync(x => x.Id == libraryId))
        {
            throw ApiException.NotFound("Library not found.");
        }

        var row = await _db.ReaderPreferences.FirstOrDefaultAsync(x => x.UserId == userId && x.LibraryId == libraryId && x.Device == device);
        if (row == null)
        {
            row = new ReaderPreference { UserId = userId, LibraryId = libraryId, Device = device };
            _db.ReaderPreferences.Add(row);
        }

        settings.Epub ??= new EpubSettingsDto();
        row.Settings = JsonSerializer.Serialize(settings, JsonOptions);
        row.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();
        return settings;
    }

    /// <summary>
    /// Manga reads right to left; everything else left to right. Whole pages, spreads on wide screens.
    /// E-books: the book's own fonts and spacing on white, turning pages.
    /// </summary>
    private static ReaderSettingsDto Defaults(LibraryType type)
    {
        return new ReaderSettingsDto
        {
            Direction = type == LibraryType.Manga ? ReadingDirection.RightToLeft : ReadingDirection.LeftToRight,
            Fit = PageFit.Screen,
            Mode = ReaderMode.Paged,
            Spreads = true
        };
    }
}
