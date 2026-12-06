using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using ComicServer.Models;
using SharpCompress.Archives;

namespace ComicServer.Media;

/// <summary>
/// Packs a CBR or an image folder into a CBZ while it is sent (spec 8.4): nothing is stored. Pages are named
/// 0001.jpg, 0002.jpg, … so every reader sorts them in our reading order. Images are stored, not compressed:
/// they are compressed already, and it keeps the CPU free.
/// </summary>
public static class CbzPacker
{
    /// <param name="pages">Page names in reading order (from BookPages.ListPages).</param>
    public static void Write(string path, BookKind kind, List<string> pages, Stream output)
    {
        using var zip = new ZipArchive(output, ZipArchiveMode.Create, leaveOpen: true);
        var order = pages.Select((name, index) => (name, index)).ToDictionary(x => x.name, x => x.index);

        if (kind == BookKind.ImageFolder)
        {
            foreach (string file in pages)
            {
                using var source = File.OpenRead(file);
                Add(zip, order[file], file, source);
            }

            return;
        }

        using var archive = ArchiveFactory.Open(path);
        if (archive.IsSolid)
        {
            // Solid RAR: entries can only be read front to back, so go through it once in archive order
            using var reader = archive.ExtractAllEntries();
            while (reader.MoveToNextEntry())
            {
                if (!reader.Entry.IsDirectory && reader.Entry.Key != null && order.TryGetValue(reader.Entry.Key, out int index))
                {
                    using var source = reader.OpenEntryStream();
                    Add(zip, index, reader.Entry.Key, source);
                }
            }

            return;
        }

        var entries = archive.Entries.Where(x => !x.IsDirectory && x.Key != null && order.ContainsKey(x.Key)).ToDictionary(x => x.Key);
        foreach (string name in pages)
        {
            using var source = entries[name].OpenEntryStream();
            Add(zip, order[name], name, source);
        }
    }

    private static void Add(ZipArchive zip, int index, string originalName, Stream source)
    {
        var entry = zip.CreateEntry($"{index + 1:D4}{Path.GetExtension(originalName).ToLowerInvariant()}", CompressionLevel.NoCompression);
        using var target = entry.Open();
        source.CopyTo(target);
    }
}
