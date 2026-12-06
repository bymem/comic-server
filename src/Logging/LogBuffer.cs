using System;
using System.Collections.Generic;
using System.Linq;
using ComicServer.Models.ModelsDto;
using Microsoft.Extensions.Logging;

namespace ComicServer.Logging;

/// <summary>
/// The newest server log lines, kept in memory for Settings → Logs (admin). Nothing is written to disk;
/// a restart starts with an empty list. Which lines arrive here follows the normal "Logging" settings.
/// </summary>
public class LogBuffer
{
    /// <summary>How many lines are kept; older ones drop off.</summary>
    public const int Capacity = 1000;

    private readonly Queue<LogEntryDto> _entries = new(Capacity);
    private readonly object _lock = new();

    public void Add(LogEntryDto entry)
    {
        lock (_lock)
        {
            if (_entries.Count == Capacity)
            {
                _entries.Dequeue();
            }

            _entries.Enqueue(entry);
        }
    }

    /// <summary>Lines at or above the level, newest first.</summary>
    public List<LogEntryDto> List(LogLevel minLevel, int limit)
    {
        lock (_lock)
        {
            return _entries.Where(x => x.Level >= minLevel).Reverse().Take(Math.Clamp(limit, 1, Capacity)).ToList();
        }
    }
}

/// <summary>Hands every log line to the <see cref="LogBuffer"/>. Registered next to the console logger.</summary>
public sealed class MemoryLoggerProvider : ILoggerProvider
{
    private readonly LogBuffer _buffer;

    public MemoryLoggerProvider(LogBuffer buffer)
    {
        _buffer = buffer;
    }

    public ILogger CreateLogger(string categoryName)
    {
        return new MemoryLogger(_buffer, categoryName);
    }

    public void Dispose()
    {
    }

    private sealed class MemoryLogger : ILogger
    {
        private readonly LogBuffer _buffer;
        private readonly string _category;

        public MemoryLogger(LogBuffer buffer, string category)
        {
            _buffer = buffer;
            _category = category;
        }

        public IDisposable BeginScope<TState>(TState state) where TState : notnull
        {
            return null;
        }

        public bool IsEnabled(LogLevel logLevel)
        {
            return logLevel != LogLevel.None;
        }

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception exception, Func<TState, Exception, string> formatter)
        {
            if (!IsEnabled(logLevel))
            {
                return;
            }

            _buffer.Add(new LogEntryDto
            {
                Time = DateTime.UtcNow,
                Level = logLevel,
                Category = _category,
                Message = formatter(state, exception),
                Exception = exception?.ToString()
            });
        }
    }
}
