using System.Diagnostics;
using System.Net;
using System.Net.Http;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text.Json;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

public enum SpeedPhase { Idle, Connecting, Ping, Download, Upload, Done, Failed }

public sealed class SpeedProgress
{
    public SpeedPhase Phase { get; init; }
    /// <summary>Viteza curentă în Mbps (pentru download / upload).</summary>
    public double Mbps { get; init; }
    /// <summary>0..1 cât s-a parcurs din faza curentă.</summary>
    public double Fraction { get; init; }
}

public sealed class SpeedResult
{
    public DateTime When { get; set; }
    public double PingMs { get; set; }
    public double JitterMs { get; set; }
    public double DownloadMbps { get; set; }
    public double UploadMbps { get; set; }
    public double PingDownMs { get; set; }
    public double PingUpMs { get; set; }
    public string Isp { get; set; }
    public string Server { get; set; }
    public string Ip { get; set; }
}

public sealed class ServerMeta
{
    public string Isp { get; init; }
    public string Location { get; init; }
    public string Ip { get; init; }
}

public sealed class NetAppUsage
{
    public string Name { get; init; }
    public int Connections { get; init; }
    public string Initial => string.IsNullOrEmpty(Name) ? "?" : Name.Substring(0, 1).ToUpperInvariant();
}

public sealed class AdapterInfo
{
    public string Name { get; init; }
    public string Kind { get; init; }
    public string LinkSpeed { get; init; }
    public string LocalIp { get; init; }
    public string Gateway { get; init; }
    public string Dns { get; init; }
    public string Mac { get; init; }
}

/// <summary>
/// Test de viteză (ping, jitter, download, upload și ping sub încărcare) pe rețeaua globală Cloudflare,
/// care alege automat serverul cel mai apropiat. Plus informații despre adaptor și aplicațiile conectate acum.
/// </summary>
public static class NetworkService
{
    private const string Host = "https://speed.cloudflare.com";
    private static readonly string HistoryFile = Path.Combine(AppConfig.DataDir, "speedtests.json");

    private static HttpClient NewClient(int maxConn) => new(new SocketsHttpHandler
    {
        MaxConnectionsPerServer = maxConn,
        PooledConnectionLifetime = TimeSpan.FromMinutes(2),
        AutomaticDecompression = DecompressionMethods.None,
        ConnectTimeout = TimeSpan.FromSeconds(8),
    })
    { Timeout = Timeout.InfiniteTimeSpan, DefaultRequestHeaders = { { "User-Agent", "CONSTA-Optimise/" + AppConfig.VersionText } } };

    // ---------------- test de viteză ----------------
    public static async Task<SpeedResult> RunAsync(IProgress<SpeedProgress> progress, CancellationToken ct)
    {
        using var http = NewClient(16);
        using var pinger = NewClient(2);
        var result = new SpeedResult { When = DateTime.Now };

        progress.Report(new SpeedProgress { Phase = SpeedPhase.Connecting });
        var meta = await GetMetaAsync(pinger, ct);
        result.Isp = meta?.Isp; result.Server = meta?.Location; result.Ip = meta?.Ip;

        // ---- ping (fără încărcare) ----
        await LatencyAsync(pinger, ct); // încălzire: DNS + TLS
        var samples = new List<double>();
        for (int i = 0; i < 12; i++)
        {
            double ms = await LatencyAsync(pinger, ct);
            if (ms > 0) samples.Add(ms);
            progress.Report(new SpeedProgress { Phase = SpeedPhase.Ping, Fraction = (i + 1) / 12.0 });
        }
        if (samples.Count == 0) throw new HttpRequestException("no response");
        result.PingMs = Median(samples);
        result.JitterMs = samples.Count > 1 ? samples.Zip(samples.Skip(1), (a, b) => Math.Abs(a - b)).Average() : 0;

        // ---- download ----
        var (down, pingDown) = await MeasureAsync(SpeedPhase.Download, TimeSpan.FromSeconds(10), 6, pinger, progress, ct,
            async (counter, token) =>
            {
                using var res = await http.GetAsync(Host + "/__down?bytes=25000000", HttpCompletionOption.ResponseHeadersRead, token);
                res.EnsureSuccessStatusCode();
                await using var s = await res.Content.ReadAsStreamAsync(token);
                var buf = new byte[65536]; int n;
                while ((n = await s.ReadAsync(buf, token)) > 0) Interlocked.Add(ref counter.Value, n);
            });
        result.DownloadMbps = down; result.PingDownMs = pingDown;

        // ---- upload ----
        var payload = new byte[4 * 1024 * 1024];
        Random.Shared.NextBytes(payload);
        var (up, pingUp) = await MeasureAsync(SpeedPhase.Upload, TimeSpan.FromSeconds(8), 4, pinger, progress, ct,
            async (counter, token) =>
            {
                using var content = new CountingContent(payload, counter);
                using var res = await http.PostAsync(Host + "/__up", content, token);
            });
        result.UploadMbps = up; result.PingUpMs = pingUp;

        progress.Report(new SpeedProgress { Phase = SpeedPhase.Done, Fraction = 1 });
        SaveHistory(result);
        return result;
    }

    private sealed class Counter { public long Value; }

    /// <summary>Rulează mai multe fluxuri în paralel pe durata dată și raportează viteza live. Primele 1,5 s sunt ignorate (pornire TCP).</summary>
    private static async Task<(double mbps, double loadedPing)> MeasureAsync(SpeedPhase phase, TimeSpan duration, int streams, HttpClient pinger,
        IProgress<SpeedProgress> progress, CancellationToken ct, Func<Counter, CancellationToken, Task> worker)
    {
        var counter = new Counter();
        using var stop = CancellationTokenSource.CreateLinkedTokenSource(ct);
        var sw = Stopwatch.StartNew();
        var tasks = Enumerable.Range(0, streams).Select(async _ =>
        {
            while (!stop.IsCancellationRequested)
            {
                try { await worker(counter, stop.Token); }
                catch when (stop.IsCancellationRequested) { return; }
                catch { await Task.Delay(200); }
            }
        }).ToList();

        // ping sub încărcare
        var loaded = new List<double>();
        var pingTask = Task.Run(async () =>
        {
            while (!stop.IsCancellationRequested)
            {
                await Task.Delay(500);
                if (stop.IsCancellationRequested) break;
                double ms = await LatencyAsync(pinger, stop.Token);
                if (ms > 0) lock (loaded) loaded.Add(ms);
            }
        });

        const double warm = 1.5;
        long warmBytes = 0; double warmAt = 0;
        long lastBytes = 0; double lastT = 0;
        var window = new Queue<(double t, long b)>();
        while (sw.Elapsed < duration)
        {
            await Task.Delay(150, ct);
            double t = sw.Elapsed.TotalSeconds; long b = Interlocked.Read(ref counter.Value);
            if (warmAt == 0 && t >= warm) { warmAt = t; warmBytes = b; }
            window.Enqueue((t, b));
            while (window.Count > 1 && t - window.Peek().t > 2) window.Dequeue();
            var first = window.Peek();
            double live = t - first.t > 0.1 ? (b - first.b) * 8 / (t - first.t) / 1e6 : (b - lastBytes) * 8 / Math.Max(0.001, t - lastT) / 1e6;
            lastBytes = b; lastT = t;
            progress.Report(new SpeedProgress { Phase = phase, Mbps = live, Fraction = t / duration.TotalSeconds });
        }
        double total = sw.Elapsed.TotalSeconds; long bytes = Interlocked.Read(ref counter.Value);
        stop.Cancel();
        try { await Task.WhenAll(tasks.Append(pingTask)); } catch { }

        double mbps = warmAt > 0 && total > warmAt ? (bytes - warmBytes) * 8 / (total - warmAt) / 1e6 : bytes * 8 / total / 1e6;
        double lp; lock (loaded) lp = loaded.Count > 0 ? Median(loaded) : 0;
        return (mbps, lp);
    }

    private static async Task<double> LatencyAsync(HttpClient c, CancellationToken ct)
    {
        try
        {
            var sw = Stopwatch.StartNew();
            using var res = await c.GetAsync(Host + "/__down?bytes=0", HttpCompletionOption.ResponseHeadersRead, ct);
            sw.Stop();
            double ms = sw.Elapsed.TotalMilliseconds;
            // Cloudflare raportează cât a durat procesarea pe server; o scădem ca să rămână doar drumul prin rețea
            if (res.Headers.TryGetValues("Server-Timing", out var st))
            {
                var m = System.Text.RegularExpressions.Regex.Match(string.Join(",", st), @"dur=([\d.]+)");
                if (m.Success && double.TryParse(m.Groups[1].Value, System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var d) && d < ms) ms -= d;
            }
            return ms;
        }
        catch { return -1; }
    }

    private static async Task<ServerMeta> GetMetaAsync(HttpClient c, CancellationToken ct)
    {
        try
        {
            using var doc = JsonDocument.Parse(await c.GetStringAsync(Host + "/meta", ct));
            var r = doc.RootElement;
            string S(string k) => r.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
            string city = S("city"), colo = S("colo"), country = S("country");
            return new ServerMeta
            {
                Isp = S("asOrganization"),
                Ip = S("clientIp"),
                Location = string.Join(", ", new[] { city, country }.Where(x => !string.IsNullOrEmpty(x))) + (colo != null ? $" · Cloudflare {colo}" : ""),
            };
        }
        catch { return null; }
    }

    private static double Median(List<double> v)
    {
        var s = v.OrderBy(x => x).ToList();
        return s.Count % 2 == 1 ? s[s.Count / 2] : (s[s.Count / 2 - 1] + s[s.Count / 2]) / 2;
    }

    /// <summary>Conținut de upload care numără octeții pe măsură ce pleacă efectiv spre server.</summary>
    private sealed class CountingContent : HttpContent
    {
        private readonly byte[] _data; private readonly Counter _counter;
        public CountingContent(byte[] data, Counter counter) { _data = data; _counter = counter; Headers.ContentType = new("application/octet-stream"); }
        protected override async Task SerializeToStreamAsync(Stream stream, TransportContext context)
        {
            const int chunk = 65536;
            for (int i = 0; i < _data.Length; i += chunk)
            {
                int n = Math.Min(chunk, _data.Length - i);
                await stream.WriteAsync(_data.AsMemory(i, n));
                Interlocked.Add(ref _counter.Value, n);
            }
        }
        protected override bool TryComputeLength(out long length) { length = _data.Length; return true; }
    }

    // ---------------- istoric ----------------
    public static List<SpeedResult> History()
    {
        try { return File.Exists(HistoryFile) ? JsonSerializer.Deserialize<List<SpeedResult>>(File.ReadAllText(HistoryFile)) ?? new() : new(); }
        catch { return new(); }
    }

    private static void SaveHistory(SpeedResult r)
    {
        try
        {
            var list = History();
            list.Insert(0, r);
            File.WriteAllText(HistoryFile, JsonSerializer.Serialize(list.Take(15).ToList()));
        }
        catch { }
    }

    // ---------------- adaptor ----------------
    public static AdapterInfo PrimaryAdapter()
    {
        try
        {
            var nic = NetworkInterface.GetAllNetworkInterfaces()
                .Where(n => n.OperationalStatus == OperationalStatus.Up && n.NetworkInterfaceType != NetworkInterfaceType.Loopback && n.NetworkInterfaceType != NetworkInterfaceType.Tunnel)
                .OrderByDescending(n => n.GetIPProperties().GatewayAddresses.Any(g => g.Address.AddressFamily == AddressFamily.InterNetwork && !g.Address.Equals(IPAddress.Any)))
                .ThenByDescending(n => n.Speed)
                .FirstOrDefault();
            if (nic == null) return null;
            var ip = nic.GetIPProperties();
            string kind = nic.NetworkInterfaceType == NetworkInterfaceType.Wireless80211 ? "Wi-Fi" : nic.NetworkInterfaceType == NetworkInterfaceType.Ethernet ? "Ethernet" : nic.NetworkInterfaceType.ToString();
            return new AdapterInfo
            {
                Name = nic.Description,
                Kind = kind,
                LinkSpeed = nic.Speed > 0 ? (nic.Speed >= 1_000_000_000 ? $"{nic.Speed / 1e9:0.#} Gbps" : $"{nic.Speed / 1e6:0} Mbps") : "—",
                LocalIp = ip.UnicastAddresses.FirstOrDefault(a => a.Address.AddressFamily == AddressFamily.InterNetwork)?.Address.ToString() ?? "—",
                Gateway = ip.GatewayAddresses.FirstOrDefault(a => a.Address.AddressFamily == AddressFamily.InterNetwork)?.Address.ToString() ?? "—",
                Dns = string.Join(", ", ip.DnsAddresses.Where(a => a.AddressFamily == AddressFamily.InterNetwork).Take(2)),
                Mac = string.Join(":", nic.GetPhysicalAddress().GetAddressBytes().Select(b => b.ToString("X2"))),
            };
        }
        catch { return null; }
    }

    // ---------------- aplicații conectate ----------------
    [DllImport("iphlpapi.dll", SetLastError = true)]
    private static extern uint GetExtendedTcpTable(IntPtr table, ref int size, bool order, int af, int tableClass, uint reserved);
    private const int AF_INET = 2, AF_INET6 = 23, TCP_TABLE_OWNER_PID_ALL = 5, MIB_TCP_STATE_ESTAB = 5;

    /// <summary>Aplicațiile cu conexiuni active spre internet, ordonate după numărul de conexiuni.</summary>
    public static List<NetAppUsage> ConnectedApps(int top = 10)
    {
        var perPid = new Dictionary<int, int>();
        Collect(AF_INET, 24, 0, 4, 20, perPid);       // MIB_TCPROW_OWNER_PID: state, localAddr, localPort, remoteAddr, remotePort, pid
        Collect(AF_INET6, 56, 0, 24, 52, perPid, v6: true); // MIB_TCP6ROW_OWNER_PID
        var names = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        foreach (var (pid, n) in perPid)
        {
            string name;
            try { name = pid == 0 || pid == 4 ? "System" : Process.GetProcessById(pid).ProcessName; } catch { continue; }
            names[name] = names.GetValueOrDefault(name) + n;
        }
        return names.OrderByDescending(kv => kv.Value).Take(top).Select(kv => new NetAppUsage { Name = kv.Key, Connections = kv.Value }).ToList();
    }

    private static void Collect(int af, int rowSize, int _, int remoteOffset, int pidOffset, Dictionary<int, int> perPid, bool v6 = false)
    {
        int size = 0;
        GetExtendedTcpTable(IntPtr.Zero, ref size, false, af, TCP_TABLE_OWNER_PID_ALL, 0);
        if (size <= 0) return;
        IntPtr buf = Marshal.AllocHGlobal(size);
        try
        {
            if (GetExtendedTcpTable(buf, ref size, false, af, TCP_TABLE_OWNER_PID_ALL, 0) != 0) return;
            int count = Marshal.ReadInt32(buf);
            IntPtr row = buf + 4;
            for (int i = 0; i < count; i++, row += rowSize)
            {
                // IPv4: state e primul câmp. IPv6: state vine după adresele locale/remote (offset 48).
                int state = Marshal.ReadInt32(row, v6 ? 48 : 0);
                if (state != MIB_TCP_STATE_ESTAB) continue;
                bool loopback;
                if (v6)
                {
                    var b = new byte[16]; Marshal.Copy(row + remoteOffset, b, 0, 16);
                    var a = new IPAddress(b);
                    loopback = IPAddress.IsLoopback(a) || (a.IsIPv4MappedToIPv6 && IPAddress.IsLoopback(a.MapToIPv4()));
                }
                else loopback = (Marshal.ReadInt32(row, 12) & 0xFF) == 127;
                if (loopback) continue;
                int pid = Marshal.ReadInt32(row, pidOffset);
                perPid[pid] = perPid.GetValueOrDefault(pid) + 1;
            }
        }
        finally { Marshal.FreeHGlobal(buf); }
    }
}
