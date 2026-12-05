using System;
using System.Buffers.Text;
using System.Text.Json;

namespace ComicServer;

/// <summary>
/// Opaque paging cursors: the sort values of the last item on a page, as base64url JSON.
/// The next page starts right after those values (keyset paging), so deep pages stay fast.
/// </summary>
public static class Cursor
{
    public static string Encode<T>(T value)
    {
        return Base64Url.EncodeToString(JsonSerializer.SerializeToUtf8Bytes(value));
    }

    public static T Decode<T>(string cursor)
    {
        try
        {
            return JsonSerializer.Deserialize<T>(Base64Url.DecodeFromChars(cursor))
                   ?? throw ApiException.BadRequest("Invalid cursor.");
        }
        catch (Exception e) when (e is FormatException or JsonException)
        {
            throw ApiException.BadRequest("Invalid cursor.");
        }
    }
}
