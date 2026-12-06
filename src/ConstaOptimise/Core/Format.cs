namespace ConstaOptimise.Core;

public static class Fmt
{
    public static string Bytes(double bytes)
    {
        if (bytes < 0) bytes = 0;
        string[] u = { "B", "KB", "MB", "GB", "TB" };
        int i = 0;
        while (bytes >= 1024 && i < u.Length - 1) { bytes /= 1024; i++; }
        return i == 0 ? $"{bytes:0} {u[i]}" : $"{bytes:0.##} {u[i]}";
    }

    public static string Speed(double bytesPerSec)
    {
        double bits = bytesPerSec * 8;
        if (bits >= 1_000_000_000) return $"{bits / 1_000_000_000:0.0} Gbps";
        if (bits >= 1_000_000) return $"{bits / 1_000_000:0.0} Mbps";
        if (bits >= 1_000) return $"{bits / 1_000:0} Kbps";
        return $"{bits:0} bps";
    }

    /// <summary>Timp jucat: „45 min”, „3,5 h”.</summary>
    public static string Hours(double minutes) => minutes < 60 ? $"{minutes:0} min" : $"{minutes / 60:0.#} h";

    public static string Uptime(TimeSpan t)
        => t.TotalDays >= 1 ? $"{(int)t.TotalDays}z {t.Hours}h {t.Minutes}m" : $"{t.Hours}h {t.Minutes}m";
}
