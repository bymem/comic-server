using System;
using System.Collections.Generic;

namespace ComicServer.Media;

/// <summary>
/// Compares strings the way people expect file names to sort: runs of digits are compared as numbers,
/// so "2.jpg" comes before "10.jpg". Case-insensitive.
/// </summary>
public class NaturalStringComparer : IComparer<string>
{
    public static readonly NaturalStringComparer Instance = new();

    public int Compare(string x, string y)
    {
        if (ReferenceEquals(x, y))
        {
            return 0;
        }

        if (x == null)
        {
            return -1;
        }

        if (y == null)
        {
            return 1;
        }

        int i = 0, j = 0;
        while (i < x.Length && j < y.Length)
        {
            if (char.IsAsciiDigit(x[i]) && char.IsAsciiDigit(y[j]))
            {
                // Compare the two digit runs as numbers, ignoring leading zeros
                int startX = i, startY = j;
                while (i < x.Length && char.IsAsciiDigit(x[i])) { i++; }
                while (j < y.Length && char.IsAsciiDigit(y[j])) { j++; }

                var runX = x.AsSpan(startX, i - startX).TrimStart('0');
                var runY = y.AsSpan(startY, j - startY).TrimStart('0');

                // A longer run (without leading zeros) is a bigger number
                if (runX.Length != runY.Length)
                {
                    return runX.Length.CompareTo(runY.Length);
                }

                int digits = runX.SequenceCompareTo(runY);
                if (digits != 0)
                {
                    return digits;
                }
            }
            else
            {
                int chars = char.ToLowerInvariant(x[i]).CompareTo(char.ToLowerInvariant(y[j]));
                if (chars != 0)
                {
                    return chars;
                }

                i++;
                j++;
            }
        }

        // Equal so far: the shorter string first, then an ordinal tie-break so the order is stable
        int length = (x.Length - i).CompareTo(y.Length - j);
        return length != 0 ? length : string.CompareOrdinal(x, y);
    }
}
