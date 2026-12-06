using System;
using System.IO;
using SkiaSharp;

namespace ComicServer.Media;

/// <summary>Profile pictures (spec 5.7): cropped to a centred square, 256 px, WebP.</summary>
public static class AvatarImage
{
    public const int Size = 256;
    private const int WebpQuality = 85;

    /// <summary>The avatar file's bytes for an uploaded image (JPEG, PNG, WebP, HEIF where supported, …).</summary>
    public static byte[] Create(Stream upload)
    {
        using var data = SKData.Create(upload);
        using var codec = data == null ? null : SKCodec.Create(data);
        if (codec == null)
        {
            throw ApiException.BadRequest("That file isn't a picture this server can read.");
        }

        // Decode smaller when the format allows it (JPEG), keeping at least Size px on the short side
        var full = codec.Info.Size;
        int shortSide = Math.Min(full.Width, full.Height);
        var scaled = codec.GetScaledDimensions(Math.Min(1f, (float)Size / shortSide));
        var size = Math.Min(scaled.Width, scaled.Height) >= Math.Min(Size, shortSide) ? scaled : full;

        using var bitmap = SKBitmap.Decode(codec, new SKImageInfo(size.Width, size.Height, SKColorType.Rgba8888, SKAlphaType.Premul))
                           ?? throw ApiException.BadRequest("That file isn't a picture this server can read.");
        using var image = SKImage.FromBitmap(bitmap);

        int side = Math.Min(bitmap.Width, bitmap.Height);
        var source = SKRect.Create((bitmap.Width - side) / 2f, (bitmap.Height - side) / 2f, side, side);

        using var surface = SKSurface.Create(new SKImageInfo(Size, Size, SKColorType.Rgba8888, SKAlphaType.Premul));
        var canvas = surface.Canvas;

        // Phone photos are often stored sideways with an EXIF note saying how to turn them
        canvas.Translate(Size / 2f, Size / 2f);
        canvas.RotateDegrees(codec.EncodedOrigin switch
        {
            SKEncodedOrigin.BottomRight => 180,
            SKEncodedOrigin.RightTop => 90,
            SKEncodedOrigin.LeftBottom => 270,
            _ => 0
        });
        canvas.Translate(-Size / 2f, -Size / 2f);
        canvas.DrawImage(image, source, SKRect.Create(Size, Size), new SKSamplingOptions(SKCubicResampler.Mitchell));

        using var snapshot = surface.Snapshot();
        using var encoded = snapshot.Encode(SKEncodedImageFormat.Webp, WebpQuality);
        return encoded.ToArray();
    }
}
