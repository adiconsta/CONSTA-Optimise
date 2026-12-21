using System.Diagnostics;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace ConstaOptimise.FiveMServer;

/// <summary>
/// „Joacă cu prietenii”: un tunel playit.gg (gratis) spre serverul de pe PC, fără port forwarding.
/// Agentul oficial (playit-windows-x86_64.exe, licență BSD-2-Clause, github.com/playit-cloud/playit-agent)
/// rulează ascuns în modul portabil; prima dată dă un link de activare pe care îl deschizi în browser.
/// Cheia agentului stă în %LOCALAPPDATA%\playit_gg\playit.toml (o scrie agentul) și cu ea cerem
/// adresa tunelului de la api.playit.gg. Dacă nu există tunel pentru portul serverului, încercăm să-l creăm.
/// </summary>
public static class PlayitTunnel
{
    public const string ExeUrl = "https://github.com/playit-cloud/playit-agent/releases/latest/download/playit-windows-x86_64.exe";
    public const string Api = "https://api.playit.gg";
    public static string Dir => Path.Combine(ServerManager.Root, "playit");
    public static string Exe => Path.Combine(Dir, "playit.exe");
    public static string SecretFile => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "playit_gg", "playit.toml");

    public static event Action Changed;
    public static string Status { get; private set; } = "";
    public static string Address { get; private set; } = "";
    public static string ClaimUrl { get; private set; } = "";
    public static bool NeedsManualTunnel { get; private set; }
    public static bool Running => _proc is { HasExited: false };

    private static Process _proc;
    private static CancellationTokenSource _cts;
    private static bool _triedCreate;
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(20) };

    static PlayitTunnel()
    {
        Http.DefaultRequestHeaders.UserAgent.ParseAdd("CONSTA-Optimise");
        AppDomain.CurrentDomain.ProcessExit += (_, _) => Stop();
    }

    private static void Set(string status) { Status = status; Changed?.Invoke(); }

    public static async Task StartAsync()
    {
        if (Running) return;
        Address = ""; ClaimUrl = ""; NeedsManualTunnel = false; _triedCreate = false;
        Directory.CreateDirectory(Dir);
        // agentul se descarcă o singură dată (îl actualizezi ștergând folderul playit)
        if (!File.Exists(Exe) || new FileInfo(Exe).Length < 100_000)
        {
            Set("Descarc playit.gg (o singură dată)…");
            try
            {
                using var r = await Http.GetAsync(ExeUrl, HttpCompletionOption.ResponseHeadersRead);
                r.EnsureSuccessStatusCode();
                var tmp = Exe + ".part";
                await using (var src = await r.Content.ReadAsStreamAsync())
                await using (var dst = File.Create(tmp)) await src.CopyToAsync(dst);
                File.Move(tmp, Exe, true);
            }
            catch (Exception ex) { Set("Nu am putut descărca playit: " + ex.Message); return; }
        }

        Set("Pornesc tunelul…");
        try
        {
            var psi = new ProcessStartInfo(Exe, "-s")
            {
                UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = Dir,
                RedirectStandardOutput = true, RedirectStandardError = true, RedirectStandardInput = true,
            };
            _proc = Process.Start(psi);
            _proc.OutputDataReceived += (_, e) => OnLine(e.Data);
            _proc.ErrorDataReceived += (_, e) => OnLine(e.Data);
            _proc.BeginOutputReadLine();
            _proc.BeginErrorReadLine();
            _proc.EnableRaisingEvents = true;
            _proc.Exited += (_, _) => { if (_cts is { IsCancellationRequested: false }) Set("playit s-a oprit. Apasă din nou Pornește."); _cts?.Cancel(); };
        }
        catch (Exception ex) { Set("Nu am putut porni playit: " + ex.Message); return; }

        _cts = new CancellationTokenSource();
        _ = PollAsync(_cts.Token);
    }

    public static void Stop()
    {
        _cts?.Cancel();
        try { if (_proc is { HasExited: false }) _proc.Kill(true); } catch { }
        _proc = null;
        Address = ""; ClaimUrl = "";
        Set("Tunel oprit.");
    }

    private static readonly Regex UrlRx = new(@"https://(?:www\.)?playit\.gg/\S+", RegexOptions.Compiled);
    private static void OnLine(string line)
    {
        if (string.IsNullOrWhiteSpace(line)) return;
        ServerManager.Log("[playit] " + line);
        var m = UrlRx.Match(line);
        if (m.Success && (line.Contains("claim", StringComparison.OrdinalIgnoreCase) || m.Value.Contains("/claim")) && string.IsNullOrEmpty(Address))
        {
            ClaimUrl = m.Value.TrimEnd('.', ',', ')');
            Set("Activează tunelul: deschide linkul, intră în cont pe playit.gg (gratis) și apasă Accept / Add agent.");
        }
    }

    private static string ReadSecret()
    {
        try
        {
            if (!File.Exists(SecretFile)) return null;
            var m = Regex.Match(File.ReadAllText(SecretFile), "secret_key\\s*=\\s*\"([^\"]+)\"");
            return m.Success ? m.Groups[1].Value.Trim() : null;
        }
        catch { return null; }
    }

    private static async Task<JsonElement?> CallAsync(string path, string secret, string body)
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, Api + path) { Content = new StringContent(body, Encoding.UTF8, "application/json") };
        req.Headers.TryAddWithoutValidation("Authorization", "Agent-Key " + secret);
        using var r = await Http.SendAsync(req);
        var txt = await r.Content.ReadAsStringAsync();
        using var doc = JsonDocument.Parse(txt);
        var root = doc.RootElement.Clone();
        if (root.TryGetProperty("status", out var st) && st.GetString() == "success" && root.TryGetProperty("data", out var data)) return data;
        ServerManager.Log("[playit] " + path + ": " + (txt.Length > 300 ? txt[..300] : txt));
        return null;
    }

    private static async Task PollAsync(CancellationToken ct)
    {
        var port = ServerManager.Info.Port > 0 ? ServerManager.Info.Port : 30120;
        while (!ct.IsCancellationRequested)
        {
            try
            {
                var secret = ReadSecret();
                if (secret != null)
                {
                    var run = await CallAsync("/v1/agents/rundata", secret, "{}");
                    if (run is JsonElement d)
                    {
                        var addr = FindTunnel(d, port);
                        if (addr != null)
                        {
                            if (addr != Address) { Address = addr; ClaimUrl = ""; NeedsManualTunnel = false; Set("Tunel pornit. Dă-le prietenilor adresa de mai jos."); }
                        }
                        else if (!_triedCreate)
                        {
                            _triedCreate = true;
                            Set($"Creez tunelul pentru portul {port} (TCP + UDP)…");
                            var agentId = d.TryGetProperty("agent_id", out var a) ? a.GetString() : null;
                            var body = JsonSerializer.Serialize(new
                            {
                                ports = new { type = "custom-both", details = port },
                                origin = new
                                {
                                    type = "agent",
                                    details = new
                                    {
                                        agent_id = agentId,
                                        config = new { fields = new[] { new { name = "local_ip", value = "127.0.0.1" }, new { name = "local_port", value = port.ToString() } } },
                                    },
                                },
                                enabled = true,
                                alloc = (object)null,
                                name = "CONSTA FiveM",
                                firewall_id = (object)null,
                            });
                            if (await CallAsync("/v1/tunnels/create", secret, body) == null)
                            {
                                NeedsManualTunnel = true;
                                Set($"Fă tunelul pe playit.gg: Tunnels › Add Tunnel › tip „TCP+UDP”, port local {port}. Adresa apare aici singură.");
                            }
                        }
                        else if (NeedsManualTunnel) { /* așteptăm să-l facă pe site */ }
                        else Set("Aștept să pornească tunelul…");
                    }
                }
            }
            catch (Exception ex) { ServerManager.Log("[playit] " + ex.Message); }
            try { await Task.Delay(string.IsNullOrEmpty(Address) ? 3000 : 15000, ct); } catch { }
        }
    }

    /// <summary>Tunelul care duce la portul serverului (TCP+UDP sau UDP); null dacă nu există.</summary>
    private static string FindTunnel(JsonElement d, int port)
    {
        if (!d.TryGetProperty("tunnels", out var list) || list.ValueKind != JsonValueKind.Array) return null;
        string best = null;
        foreach (var t in list.EnumerateArray())
        {
            if (t.TryGetProperty("disabled_reason", out var dis) && dis.ValueKind == JsonValueKind.String) continue;
            var type = t.TryGetProperty("port_type", out var pt) ? pt.GetString() : "";
            var addr = t.TryGetProperty("display_address", out var da) ? da.GetString() : null;
            if (string.IsNullOrEmpty(addr) || type == "tcp") continue;
            var local = "";
            if (t.TryGetProperty("agent_config", out var cfg) && cfg.TryGetProperty("fields", out var f))
                foreach (var x in f.EnumerateArray())
                    if (x.TryGetProperty("name", out var n) && n.GetString() == "local_port") local = x.GetProperty("value").GetString();
            if (local == port.ToString()) return addr;
            if (type == "both") best ??= addr;
        }
        return best;
    }
}
