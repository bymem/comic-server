using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Security.Cryptography;
using System.Threading;
using System.Threading.Tasks;
using ComicServer.Media;
using ComicServer.Models;
using Hangfire;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Microsoft.ML.OnnxRuntime;
using Microsoft.ML.OnnxRuntime.Tensors;
using SkiaSharp;

namespace ComicServer.Services;

/// <summary>
/// The optional AI model for panel detection (spec 4.9): a small YOLO model that finds panels where the gutters
/// can't (dark pages, art across gutters, odd layouts). It isn't part of the server: it is downloaded into the
/// config folder when an admin turns it on, checked against a known hash, and run on the CPU with as many cores
/// as the admin allows, one page at a time.
/// </summary>
public class PanelModelService : IDisposable
{
    /// <summary>Goes into the stored results' name with the detector's version: another model finds panels again.</summary>
    public const string ModelVersion = "yolo26n-1";

    public const string Credits =
        "Manga panel detector (YOLO26-nano) by Leandro Narosky, ONNX export by mednasserallah, Apache-2.0. " +
        "Trained on the Manga109-s dataset (Aizawa Yamasaki Matsui Lab, University of Tokyo).";

    /// <summary>A fixed revision, so the file never changes under us; the hash proves it is that file.</summary>
    private const string ModelUrl =
        "https://huggingface.co/mednasserallah/manga-panel-detector-yolo26n-onnx/resolve/f6b7f3cb2bada1ec7d8b16501f9c984890811445/manga_panel_detector_fp32_1024.onnx";

    private const string ModelSha256 = "e66667bc6d5f00013ff27efc15d21e521825369d44dfd5d7f6e43cda2ca512b7";

    /// <summary>The model looks at pages letterboxed into a square this size.</summary>
    private const int InputSize = 1024;

    /// <summary>Boxes the model is less sure of than this are left out.</summary>
    private const float MinConfidence = 0.25f;

    /// <summary>The model's class for a panel (the other one is text).</summary>
    private const int PanelClass = 0;

    /// <summary>Smaller boxes are captions or specks (share of the page).</summary>
    private const float MinAreaShare = 0.015f;

    /// <summary>A box mostly inside a bigger one (this share of it) is left out: the bigger one is read.</summary>
    private const float InsideShare = 0.8f;

    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromMinutes(5) };

    private readonly string _modelFile;
    private readonly ILogger<PanelModelService> _logger;

    // One page at a time: the cores the admin allows go to that page
    private readonly SemaphoreSlim _running = new(1, 1);
    private InferenceSession _session;
    private int _sessionThreads;
    private volatile bool _downloading;
    private volatile string _downloadError;

    public PanelModelService(IOptions<StorageSettings> storage, ILogger<PanelModelService> logger)
    {
        _modelFile = Path.Combine(storage.Value.ConfigPath, "models", "panel-detector-yolo26n.onnx");
        _logger = logger;
    }

    public PanelModelState State =>
        _downloading ? PanelModelState.Downloading
        : File.Exists(_modelFile) ? PanelModelState.Ready
        : _downloadError != null ? PanelModelState.Failed
        : PanelModelState.NotDownloaded;

    public string DownloadError => _downloadError;

    /// <summary>Downloads the model unless it is there or on its way (Hangfire job, queued when an admin turns the model on).</summary>
    [AutomaticRetry(Attempts = 0)]
    public async Task DownloadAsync()
    {
        if (File.Exists(_modelFile) || _downloading)
        {
            return;
        }

        _downloading = true;
        _downloadError = null;
        string temp = $"{_modelFile}.{Guid.NewGuid():N}.tmp";
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(_modelFile)!);
            await using (var response = await Http.GetStreamAsync(ModelUrl))
            await using (var file = File.Create(temp))
            {
                await response.CopyToAsync(file);
            }

            string hash;
            await using (var file = File.OpenRead(temp))
            {
                hash = Convert.ToHexStringLower(await SHA256.HashDataAsync(file));
            }

            if (hash != ModelSha256)
            {
                throw new InvalidDataException("The downloaded model isn't the expected file.");
            }

            File.Move(temp, _modelFile, overwrite: true);
            _logger.LogInformation("Panel detection model downloaded to {File}", _modelFile);
        }
        catch (Exception ex)
        {
            _downloadError = ex.Message;
            _logger.LogWarning(ex, "Downloading the panel detection model failed");
            File.Delete(temp);
        }
        finally
        {
            _downloading = false;
        }
    }

    /// <summary>The panels the model finds on a page, in reading order; none when it finds none or isn't ready.</summary>
    public PanelLayout Detect(byte[] image, PanelCpuUse cpuUse)
    {
        if (State != PanelModelState.Ready)
        {
            return PanelLayout.None;
        }

        var input = Letterbox(image, out float scale, out int padX, out int padY, out int width, out int height);
        if (input == null)
        {
            return PanelLayout.None;
        }

        float[] output;
        _running.Wait();
        try
        {
            var session = Session(Threads(cpuUse));
            using var results = session.Run([NamedOnnxValue.CreateFromTensor(session.InputMetadata.Keys.First(), input)]);
            output = results.First().AsEnumerable<float>().ToArray();
        }
        finally
        {
            _running.Release();
        }

        return PanelDetector.InReadingOrder(Panels(output, scale, padX, padY, width, height));
    }

    /// <summary>
    /// The model's boxes (rows of x1, y1, x2, y2, confidence, class in the letterboxed square) as panels of the
    /// page: panels it is sure enough of, not tiny, not inside a bigger one; none when that leaves one (a cover or
    /// splash page, read whole like the gutters do).
    /// </summary>
    private static List<PanelRect> Panels(float[] output, float scale, int padX, int padY, int width, int height)
    {
        var boxes = new List<PanelRect>();
        for (int row = 0; row + 5 < output.Length; row += 6)
        {
            if (output[row + 4] < MinConfidence || (int)output[row + 5] != PanelClass)
            {
                continue;
            }

            float left = Math.Clamp((output[row] - padX) / scale / width, 0, 1);
            float top = Math.Clamp((output[row + 1] - padY) / scale / height, 0, 1);
            float right = Math.Clamp((output[row + 2] - padX) / scale / width, 0, 1);
            float bottom = Math.Clamp((output[row + 3] - padY) / scale / height, 0, 1);
            if ((right - left) * (bottom - top) >= MinAreaShare)
            {
                boxes.Add(new PanelRect(Round(left), Round(top), Round(right - left), Round(bottom - top)));
            }
        }

        boxes = boxes.Where(box => !boxes.Any(other => other != box && Area(other) > Area(box) && Overlap(box, other) >= InsideShare * Area(box))).ToList();
        if (boxes.Count < 2)
        {
            return [];
        }

        return boxes;
    }

    private static float Area(PanelRect box)
    {
        return box.Width * box.Height;
    }

    private static float Overlap(PanelRect a, PanelRect b)
    {
        float width = Math.Min(a.X + a.Width, b.X + b.Width) - Math.Max(a.X, b.X);
        float height = Math.Min(a.Y + a.Height, b.Y + b.Height) - Math.Max(a.Y, b.Y);
        return width > 0 && height > 0 ? width * height : 0;
    }

    private static float Round(float value)
    {
        return MathF.Round(value, 4);
    }

    /// <summary>
    /// The page shrunk into the model's square (grey bars on the short side), as the model's input: RGB planes of
    /// 0–1 values. Also how it was placed, to bring the boxes back to the page.
    /// </summary>
    private static DenseTensor<float> Letterbox(byte[] image, out float scale, out int padX, out int padY, out int width, out int height)
    {
        scale = 1;
        padX = padY = width = height = 0;
        if (image == null || image.Length == 0)
        {
            return null;
        }

        using var codec = SKCodec.Create(new SKMemoryStream(image));
        if (codec == null)
        {
            return null;
        }

        width = codec.Info.Width;
        height = codec.Info.Height;
        scale = Math.Min(InputSize / (float)width, InputSize / (float)height);
        int scaledWidth = Math.Max(1, (int)Math.Round(width * scale));
        int scaledHeight = Math.Max(1, (int)Math.Round(height * scale));
        padX = (InputSize - scaledWidth) / 2;
        padY = (InputSize - scaledHeight) / 2;

        // The decoder shrinks big JPEGs on the way; the rest of the way is a resize
        var decodeSize = codec.GetScaledDimensions(Math.Min(1, scale * 2));
        using var decoded = SKBitmap.Decode(codec, new SKImageInfo(decodeSize.Width, decodeSize.Height, SKColorType.Rgba8888, SKAlphaType.Premul));
        if (decoded == null)
        {
            return null;
        }

        using var square = new SKBitmap(new SKImageInfo(InputSize, InputSize, SKColorType.Rgba8888, SKAlphaType.Premul));
        using (var canvas = new SKCanvas(square))
        using (var pixels = SKImage.FromBitmap(decoded))
        {
            canvas.Clear(new SKColor(114, 114, 114));
            canvas.DrawImage(pixels, new SKRect(padX, padY, padX + scaledWidth, padY + scaledHeight), new SKSamplingOptions(SKFilterMode.Linear, SKMipmapMode.None));
        }

        var tensor = new DenseTensor<float>([1, 3, InputSize, InputSize]);
        var span = square.GetPixelSpan();
        int plane = InputSize * InputSize;
        var buffer = tensor.Buffer.Span;
        for (int i = 0; i < plane; i++)
        {
            buffer[i] = span[i * 4] / 255f;
            buffer[plane + i] = span[i * 4 + 1] / 255f;
            buffer[2 * plane + i] = span[i * 4 + 2] / 255f;
        }

        return tensor;
    }

    private static int Threads(PanelCpuUse cpuUse)
    {
        return cpuUse switch
        {
            PanelCpuUse.Low => 1,
            PanelCpuUse.High => Math.Max(1, Environment.ProcessorCount / 2),
            _ => Math.Min(2, Environment.ProcessorCount)
        };
    }

    /// <summary>The loaded model, loaded again when the admin changes how many cores it may use.</summary>
    private InferenceSession Session(int threads)
    {
        if (_session != null && _sessionThreads == threads)
        {
            return _session;
        }

        _session?.Dispose();
        var options = new SessionOptions { IntraOpNumThreads = threads, InterOpNumThreads = 1, ExecutionMode = ExecutionMode.ORT_SEQUENTIAL };
        _session = new InferenceSession(_modelFile, options);
        _sessionThreads = threads;
        return _session;
    }

    public void Dispose()
    {
        _session?.Dispose();
        _running.Dispose();
        GC.SuppressFinalize(this);
    }
}
