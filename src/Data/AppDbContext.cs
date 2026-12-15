using System;
using System.Collections.Generic;
using ComicServer.Models;
using ComicServer.Models.ModelsDal;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ComicServer.Data;

/// <summary>
/// The application's Postgres database. Entities live in Models/ModelsDal.
/// </summary>
public class AppDbContext : DbContext
{
    /// <summary>
    /// Names of the global query filters on Book. Every normal query only sees Ready books that aren't
    /// marked for deletion; admin screens switch a filter off with IgnoreQueryFilters([name]).
    /// </summary>
    public static class BookFilters
    {
        public const string NotMarkedForDeletion = "NotMarkedForDeletion";
        public const string Ready = "Ready";

        /// <summary>The user's hidden libraries and age limit (spec 5.5, 5.6). Also on Series and Library.</summary>
        public const string Access = "Access";
    }

    private readonly UserAccess _access;

    public AppDbContext(DbContextOptions<AppDbContext> options, UserAccess access) : base(options)
    {
        _access = access;
    }

    // Read by the Access filters on every query (EF passes them as parameters, so one cached query plan serves all users)
    private bool AccessRestricted => _access?.Restricted == true;
    private List<Guid> HiddenLibraryIds => _access?.HiddenLibraryIds ?? new List<Guid>();
    private int AgeLimit => _access?.AgeLimit ?? int.MaxValue;
    private bool HideUnrated => _access?.HideUnrated == true;

    public DbSet<User> Users => Set<User>();
    public DbSet<Device> Devices => Set<Device>();
    public DbSet<UserHiddenLibrary> UserHiddenLibraries => Set<UserHiddenLibrary>();
    public DbSet<AppPassword> AppPasswords => Set<AppPassword>();
    public DbSet<Library> Libraries => Set<Library>();
    public DbSet<Job> Jobs => Set<Job>();
    public DbSet<ServerSetting> ServerSettings => Set<ServerSetting>();
    public DbSet<Series> Series => Set<Series>();
    public DbSet<Book> Books => Set<Book>();
    public DbSet<BookMetadata> BookMetadata => Set<BookMetadata>();
    public DbSet<RemovedBook> RemovedBooks => Set<RemovedBook>();
    public DbSet<ReadingSession> ReadingSessions => Set<ReadingSession>();
    public DbSet<ReadingActivityDay> ReadingActivityDays => Set<ReadingActivityDay>();
    public DbSet<ReaderPreference> ReaderPreferences => Set<ReaderPreference>();
    public DbSet<Bookmark> Bookmarks => Set<Bookmark>();
    public DbSet<Tag> Tags => Set<Tag>();
    public DbSet<BookTag> BookTags => Set<BookTag>();
    public DbSet<SeriesTag> SeriesTags => Set<SeriesTag>();
    public DbSet<SmartList> SmartLists => Set<SmartList>();
    public DbSet<SmartListPin> SmartListPins => Set<SmartListPin>();
    public DbSet<Favorite> Favorites => Set<Favorite>();
    public DbSet<WantToRead> WantToRead => Set<WantToRead>();
    public DbSet<ReadingList> ReadingLists => Set<ReadingList>();
    public DbSet<ReadingListItem> ReadingListItems => Set<ReadingListItem>();

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        // Enums as readable strings in the database (and safe to reorder in code)
        configurationBuilder.Properties<LibrarySource>().HaveConversion<string>().HaveMaxLength(32);
        configurationBuilder.Properties<SeriesKind>().HaveConversion<string>().HaveMaxLength(32);
        configurationBuilder.Properties<LibraryType>().HaveConversion<string>().HaveMaxLength(32);
        configurationBuilder.Properties<ScanSchedule>().HaveConversion<string>().HaveMaxLength(32);
        configurationBuilder.Properties<DevicePlatform>().HaveConversion<string>().HaveMaxLength(32);
        configurationBuilder.Properties<ReaderDevice>().HaveConversion<string>().HaveMaxLength(32);
        configurationBuilder.Properties<JobType>().HaveConversion<string>().HaveMaxLength(32);
        configurationBuilder.Properties<JobStatus>().HaveConversion<string>().HaveMaxLength(32);
        configurationBuilder.Properties<DayOfWeek>().HaveConversion<string>().HaveMaxLength(16);
        configurationBuilder.Properties<BookKind>().HaveConversion<string>().HaveMaxLength(32);
        configurationBuilder.Properties<SmartListGrouping>().HaveConversion<string>().HaveMaxLength(32);
        configurationBuilder.Properties<SmartListSort>().HaveConversion<string>().HaveMaxLength(32);
        configurationBuilder.Properties<BookStatus>().HaveConversion<string>().HaveMaxLength(32);
        configurationBuilder.Properties<ReadingStatus>().HaveConversion<string>().HaveMaxLength(32);
    }

    /// <summary>ICU collation that sorts numbers by value: "Batman 2" before "Batman 10".</summary>
    public const string NaturalCollation = "natural";

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasCollation(NaturalCollation, locale: "und-u-kn-true", provider: "icu", deterministic: true);

        // Trigram indexes make search's "contains" (ILIKE '%text%') fast
        modelBuilder.HasPostgresExtension("pg_trgm");

        modelBuilder.Entity<User>(entity =>
        {
            entity.Property(x => x.Username).HasMaxLength(64).IsRequired();
            entity.Property(x => x.NormalizedUsername).HasMaxLength(64).IsRequired();
            entity.Property(x => x.PasswordHash).IsRequired();
            entity.HasIndex(x => x.NormalizedUsername).IsUnique();
        });

        modelBuilder.Entity<Device>(entity =>
        {
            entity.Property(x => x.Name).HasMaxLength(128).IsRequired();
            entity.Property(x => x.RefreshTokenHash).HasMaxLength(64);
            entity.HasIndex(x => x.RefreshTokenHash).IsUnique();
            entity.HasIndex(x => x.UserId);
            entity.HasIndex(x => x.InstallId);
            entity.Property(x => x.InstallId).HasMaxLength(64);
            entity.HasOne(x => x.User).WithMany(x => x.Devices).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Library>(entity =>
        {
            entity.Property(x => x.Name).HasMaxLength(128).IsRequired();
            entity.Property(x => x.Path).IsRequired();
            entity.HasIndex(x => x.Path).IsUnique();
            entity.HasQueryFilter(BookFilters.Access, x => !AccessRestricted || !HiddenLibraryIds.Contains(x.Id));
        });

        modelBuilder.Entity<AppPassword>(entity =>
        {
            entity.Property(x => x.Name).HasMaxLength(64).IsRequired();
            entity.Property(x => x.Hash).HasMaxLength(64).IsRequired();
            entity.HasIndex(x => x.Hash).IsUnique();
            entity.HasIndex(x => x.UserId);
            entity.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<UserHiddenLibrary>(entity =>
        {
            entity.HasKey(x => new { x.UserId, x.LibraryId });
            entity.HasIndex(x => x.LibraryId);
            entity.HasOne<User>().WithMany(x => x.HiddenLibraries).HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne<Library>().WithMany().HasForeignKey(x => x.LibraryId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Job>(entity =>
        {
            // At most one queued/running job of each type per library, enforced by the database
            entity.HasIndex(x => new { x.LibraryId, x.Type })
                .IsUnique()
                .HasFilter("\"Status\" IN ('Queued', 'Running')")
                .HasDatabaseName("IX_Jobs_OneActivePerLibrary");

            entity.HasOne(x => x.Library).WithMany().OnDelete(DeleteBehavior.SetNull);
            entity.OwnsOne(x => x.ScanSummary, summary => summary.ToJson());
        });

        // Deleting a library removes its series, books and metadata (never the files on disk)
        modelBuilder.Entity<Series>(entity =>
        {
            entity.Property(x => x.Name).IsRequired();
            entity.Property(x => x.SortName).IsRequired().UseCollation(NaturalCollation);
            entity.Property(x => x.Path).IsRequired();
            entity.HasIndex(x => x.Path).IsUnique();
            entity.HasIndex(x => new { x.LibraryId, x.SortName });
            entity.HasIndex(x => x.Name).HasMethod("gin").HasOperators("gin_trgm_ops");
            entity.HasOne(x => x.Library).WithMany().OnDelete(DeleteBehavior.Cascade);
            // The scanner rebuilds the folder links on every scan; a parent going away just unlinks
            entity.HasOne(x => x.Parent).WithMany(x => x.Children).HasForeignKey(x => x.ParentId).OnDelete(DeleteBehavior.SetNull);
            entity.HasIndex(x => x.ParentId);
            entity.HasQueryFilter(BookFilters.Access, x => !AccessRestricted || !HiddenLibraryIds.Contains(x.LibraryId));
        });

        modelBuilder.Entity<Book>(entity =>
        {
            entity.Property(x => x.Path).IsRequired();
            entity.HasIndex(x => x.Path).IsUnique();
            entity.HasIndex(x => x.SeriesId);
            entity.HasIndex(x => new { x.LibraryId, x.Status });
            entity.HasIndex(x => x.CreatedAt);
            entity.HasOne<Library>().WithMany().HasForeignKey(x => x.LibraryId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.Series).WithMany(x => x.Books).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.Metadata).WithOne().HasForeignKey<BookMetadata>(x => x.BookId).OnDelete(DeleteBehavior.Cascade);

            entity.HasQueryFilter(BookFilters.NotMarkedForDeletion, x => x.MarkedForDeletionAt == null);
            entity.HasQueryFilter(BookFilters.Ready, x => x.Status == BookStatus.Ready);
            entity.HasQueryFilter(BookFilters.Access, x => !AccessRestricted
                                                         || (!HiddenLibraryIds.Contains(x.LibraryId)
                                                             && (x.MinimumAge == null ? !HideUnrated : x.MinimumAge <= AgeLimit)));
        });

        modelBuilder.Entity<BookMetadata>(entity =>
        {
            entity.HasKey(x => x.BookId);
            entity.Property(x => x.Title).IsRequired();
            entity.Property(x => x.SortTitle).IsRequired().UseCollation(NaturalCollation);
            entity.HasIndex(x => x.Title).HasMethod("gin").HasOperators("gin_trgm_ops");
        });

        modelBuilder.Entity<RemovedBook>(entity =>
        {
            entity.Property(x => x.Path).IsRequired();
            entity.HasIndex(x => x.Path).IsUnique();
            entity.HasIndex(x => x.LibraryId);
            entity.HasOne<Library>().WithMany().HasForeignKey(x => x.LibraryId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ReadingSession>(entity =>
        {
            entity.HasIndex(x => new { x.UserId, x.BookId, x.ReadthroughNumber }).IsUnique();
            entity.HasIndex(x => new { x.UserId, x.LastReadAt });
            entity.Property(x => x.Locator).HasColumnType("jsonb");
            entity.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
            // Deleting a book keeps its reading history
            entity.HasOne(x => x.Book).WithMany(x => x.ReadingSessions).HasForeignKey(x => x.BookId).OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<ReadingActivityDay>(entity =>
        {
            entity.HasIndex(x => new { x.UserId, x.Date, x.BookId }).IsUnique();
            entity.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne<Book>().WithMany().HasForeignKey(x => x.BookId).OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<ReaderPreference>(entity =>
        {
            entity.HasKey(x => new { x.UserId, x.LibraryId, x.Device });
            entity.Property(x => x.Settings).IsRequired().HasColumnType("jsonb");
            entity.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne<Library>().WithMany().HasForeignKey(x => x.LibraryId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Bookmark>(entity =>
        {
            entity.HasIndex(x => new { x.UserId, x.BookId });
            entity.Property(x => x.Locator).HasColumnType("jsonb");
            entity.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne<Book>().WithMany().HasForeignKey(x => x.BookId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Tag>(entity =>
        {
            entity.Property(x => x.Name).IsRequired().HasMaxLength(50);
            entity.Property(x => x.NormalizedName).IsRequired().HasMaxLength(50);
            entity.HasIndex(x => x.NormalizedName).IsUnique();
        });

        modelBuilder.Entity<BookTag>(entity =>
        {
            entity.HasKey(x => new { x.BookId, x.TagId });
            entity.HasIndex(x => x.TagId);
            entity.HasOne<Book>().WithMany(x => x.Tags).HasForeignKey(x => x.BookId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.Tag).WithMany().HasForeignKey(x => x.TagId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SeriesTag>(entity =>
        {
            entity.HasKey(x => new { x.SeriesId, x.TagId });
            entity.HasIndex(x => x.TagId);
            entity.HasOne<Series>().WithMany(x => x.Tags).HasForeignKey(x => x.SeriesId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.Tag).WithMany().HasForeignKey(x => x.TagId).OnDelete(DeleteBehavior.Cascade);
        });

        // Favorites and want to read: one mark per user and book (or series)
        ConfigureMark(modelBuilder.Entity<Favorite>());
        ConfigureMark(modelBuilder.Entity<WantToRead>());

        modelBuilder.Entity<ReadingList>(entity =>
        {
            entity.HasIndex(x => x.UserId);
            entity.Property(x => x.Name).IsRequired().HasMaxLength(100);
            entity.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
            entity.HasMany(x => x.Items).WithOne().HasForeignKey(x => x.ListId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SmartList>(entity =>
        {
            entity.HasIndex(x => x.UserId);
            entity.Property(x => x.Name).IsRequired().HasMaxLength(100);
            entity.Property(x => x.Description).HasMaxLength(500);
            entity.Property(x => x.Filter).IsRequired().HasColumnType("jsonb");
            entity.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SmartListPin>(entity =>
        {
            entity.HasKey(x => x.SmartListId);
            entity.HasIndex(x => new { x.UserId, x.Position });
            entity.HasOne<SmartList>().WithOne().HasForeignKey<SmartListPin>(x => x.SmartListId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ReadingListItem>(entity =>
        {
            // A book is in a list once
            entity.HasIndex(x => new { x.ListId, x.BookId }).IsUnique();
            entity.HasIndex(x => x.BookId);
            entity.HasOne<Book>().WithMany().HasForeignKey(x => x.BookId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ServerSetting>(entity =>
        {
            entity.HasKey(x => x.Key);
            entity.Property(x => x.Key).HasMaxLength(128);
        });
    }

    /// <summary>A mark is on a book or a series; unique per user and target; goes with the user, book or series.</summary>
    private static void ConfigureMark<T>(EntityTypeBuilder<T> entity) where T : UserMark
    {
        entity.HasIndex(x => new { x.UserId, x.BookId }).IsUnique().HasFilter("\"BookId\" IS NOT NULL");
        entity.HasIndex(x => new { x.UserId, x.SeriesId }).IsUnique().HasFilter("\"SeriesId\" IS NOT NULL");
        entity.HasIndex(x => new { x.UserId, x.CreatedAt });
        entity.HasOne<User>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        entity.HasOne<Book>().WithMany().HasForeignKey(x => x.BookId).OnDelete(DeleteBehavior.Cascade);
        entity.HasOne<Series>().WithMany().HasForeignKey(x => x.SeriesId).OnDelete(DeleteBehavior.Cascade);
        entity.ToTable(t => t.HasCheckConstraint($"CK_{typeof(T).Name}_OneTarget", "(\"BookId\" IS NULL) <> (\"SeriesId\" IS NULL)"));
    }
}
