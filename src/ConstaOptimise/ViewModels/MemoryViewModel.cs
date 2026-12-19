using System.Collections.ObjectModel;
using System.Text.RegularExpressions;
using System.Windows.Media;
using ConstaOptimise.Controls;
using ConstaOptimise.Core;
using ConstaOptimise.Services;

namespace ConstaOptimise.ViewModels;

public sealed class MemLegend
{
    public string Name { get; init; }
    public string Size { get; init; }
    public string Desc { get; init; }
    public Brush Brush { get; init; }
}

public sealed class MemTag
{
    public string Text { get; init; }
    public string Level { get; init; }
}

public sealed class MemWarn
{
    public string Text { get; init; }
    public string Level { get; init; }
}

/// <summary>Un rând din lista „Ce folosește memoria”.</summary>
public sealed class MemAppRow : ObservableObject
{
    public string Key { get; init; }
    public MemApp App { get; private set; }
    private string _title; public string Title { get => _title; set => Set(ref _title, value); }
    private string _sub; public string Sub { get => _sub; set => Set(ref _sub, value); }
    private string _size; public string Size { get => _size; set => Set(ref _size, value); }
    private double _pct; public double Pct { get => _pct; set => Set(ref _pct, value); }
    private ImageSource _icon; public ImageSource Icon { get => _icon; set { Set(ref _icon, value); OnPropertyChanged(nameof(HasIcon)); } }
    public bool HasIcon => Icon != null;
    public string Initial => string.IsNullOrEmpty(Title) ? "?" : Title.Substring(0, 1).ToUpperInvariant();
    private List<MemTag> _tags = new(); public List<MemTag> Tags { get => _tags; set => Set(ref _tags, value); }
    private bool _canClose; public bool CanClose { get => _canClose; set => Set(ref _canClose, value); }

    public void Update(MemApp a, string size, double pct, string sub, List<MemTag> tags, ImageSource icon)
    {
        App = a; Title = a.Title ?? a.Exe; Sub = sub; Size = size; Pct = pct; CanClose = !a.System;
        if (icon != null && Icon == null) Icon = icon;
        if (!SameTags(tags)) Tags = tags;
        OnPropertyChanged(nameof(Initial));
    }
    private bool SameTags(List<MemTag> t) => t.Count == _tags.Count && t.Zip(_tags).All(z => z.First.Text == z.Second.Text);
}

/// <summary>
/// Pagina „Memorie”: cum e împărțită memoria RAM, ce aplicații o folosesc (grupate) și cine ocupă memoria video.
/// Se actualizează la 3 secunde cât timp pagina e deschisă.
/// </summary>
public sealed class MemoryViewModel : ObservableObject
{
    private static readonly Dictionary<string, Brush> Colors = new()
    {
        ["apps"] = B("#4C8DFF"), ["services"] = B("#8B6CFF"), ["kernel"] = B("#FF9F43"), ["compressed"] = B("#1ECBC0"),
        ["modified"] = B("#F7C948"), ["other"] = B("#8E95A3"), ["standby"] = B("#3FA46A"), ["free"] = B("#2A2F3A"),
    };
    private static Brush B(string hex) { var b = (SolidColorBrush)new BrushConverter().ConvertFrom(hex); b.Freeze(); return b; }
    private static readonly HashSet<string> Browsers = new(StringComparer.OrdinalIgnoreCase) { "chrome", "msedge", "firefox", "opera", "opera_gx", "brave", "vivaldi" };

    public ObservableCollection<MemLegend> Legend { get; } = new();
    public ObservableCollection<MemWarn> Warnings { get; } = new();
    public ObservableCollection<MemAppRow> Apps { get; } = new();
    public ObservableCollection<MemAppRow> VramApps { get; } = new();

    private List<BarSeg> _segments = new(); public List<BarSeg> Segments { get => _segments; set => Set(ref _segments, value); }
    private List<BarSeg> _vramSegments = new(); public List<BarSeg> VramSegments { get => _vramSegments; set => Set(ref _vramSegments, value); }

    private string _inUse, _total, _available, _cache, _load, _reserved, _vramText, _commit;
    public string InUseText { get => _inUse; set => Set(ref _inUse, value); }
    public string TotalText { get => _total; set => Set(ref _total, value); }
    public string AvailableText { get => _available; set => Set(ref _available, value); }
    public string CacheText { get => _cache; set => Set(ref _cache, value); }
    public string LoadText { get => _load; set => Set(ref _load, value); }
    public string ReservedText { get => _reserved; set { Set(ref _reserved, value); OnPropertyChanged(nameof(HasReserved)); } }
    public bool HasReserved => !string.IsNullOrEmpty(ReservedText);
    public string CommitText { get => _commit; set => Set(ref _commit, value); }
    public string VramText { get => _vramText; set => Set(ref _vramText, value); }
    private bool _hasVram; public bool HasVram { get => _hasVram; set => Set(ref _hasVram, value); }
    private bool _loading = true; public bool Loading { get => _loading; set => Set(ref _loading, value); }

    private bool _showSystem;
    public bool ShowSystem { get => _showSystem; set { Set(ref _showSystem, value); _ = RefreshAsync(); } }

    public RelayCommand CloseCommand { get; }

    private System.Windows.Threading.DispatcherTimer _timer;
    private bool _busy;

    // istoric pentru „crește continuu”: un punct la 30 de secunde pe aplicație
    private readonly Dictionary<string, List<(DateTime t, long v)>> _hist = new(StringComparer.OrdinalIgnoreCase);
    private DateTime _lastHist = DateTime.MinValue;
    private HashSet<string> _startup = new(StringComparer.OrdinalIgnoreCase);
    private DateTime _startupAt = DateTime.MinValue;

    public MemoryViewModel()
    {
        CloseCommand = new RelayCommand(p =>
        {
            if (p is not MemAppRow r || r.App == null || r.App.System) return;
            if (!Views.ConfirmDialog.Show(Loc.T("mem.close.title"), Loc.F("mem.close.msg", r.Title, r.Size), Loc.T("mem.close.go"))) return;
            int n = MemoryService.Close(r.App);
            Toast.Show(n > 0 ? Loc.F("mem.closed", r.Title, r.Size) : Loc.F("mem.close.fail", r.Title), n > 0 ? ToastKind.Success : ToastKind.Warning);
            _ = RefreshAsync();
        });
    }

    public void Start()
    {
        _timer ??= new System.Windows.Threading.DispatcherTimer { Interval = TimeSpan.FromSeconds(3) };
        _timer.Tick -= Tick; _timer.Tick += Tick;
        _timer.Start();
        _ = RefreshAsync();
    }
    public void Stop() => _timer?.Stop();
    private async void Tick(object s, EventArgs e) => await RefreshAsync();

    private sealed class Snap
    {
        public MemBreakdown B;
        public List<MemApp> Apps;
        public long VramUsed;
        public Dictionary<string, System.Windows.Media.ImageSource> Icons = new();
    }

    private async Task RefreshAsync()
    {
        if (_busy) return;
        _busy = true;
        try
        {
            bool reloadStartup = DateTime.Now - _startupAt > TimeSpan.FromMinutes(2);
            bool showSys = ShowSystem;
            var snap = await Task.Run(() =>
            {
                var procs = MemoryService.Processes();
                var (vram, used) = MemoryService.Vram();
                var s = new Snap { B = MemoryService.Breakdown(procs), Apps = MemoryService.Apps(procs, vram), VramUsed = used };
                // descriem doar ce ajunge în listă (titlu + iconiță), restul nu costă nimic
                foreach (var a in s.Apps.Where(a => showSys || !a.System).Take(40).Concat(s.Apps.Where(a => a.Vram > 0).OrderByDescending(a => a.Vram).Take(12)))
                {
                    MemoryService.Describe(a);
                    var ic = MemoryService.IconOf(a);
                    if (ic != null) s.Icons[a.Key] = ic;
                }
                if (reloadStartup)
                {
                    try
                    {
                        _startup = new HashSet<string>(StartupService.Load()
                            .Select(i => Regex.Match(i.Command ?? "", @"([^\\/""]+?)\.exe", RegexOptions.IgnoreCase))
                            .Where(m => m.Success).Select(m => m.Groups[1].Value), StringComparer.OrdinalIgnoreCase);
                    }
                    catch { }
                }
                return s;
            });
            if (reloadStartup) _startupAt = DateTime.Now;
            Apply(snap);
        }
        catch { }
        finally { _busy = false; Loading = false; }
    }

    private void Apply(Snap s)
    {
        var b = s.B;
        double total = Math.Max(1, b.Total);
        InUseText = Fmt.Bytes(b.InUse);
        TotalText = Loc.F("mem.of", Fmt.Bytes(b.Total));
        AvailableText = Fmt.Bytes(b.Available);
        CacheText = Fmt.Bytes(b.Standby);
        LoadText = $"{b.InUse * 100 / total:0}%";
        ReservedText = b.Reserved >= 256L << 20 ? Loc.F("mem.reserved", Fmt.Bytes(b.Reserved), Fmt.Bytes(b.Installed)) : null;
        CommitText = b.CommitLimit > 0 ? Loc.F("mem.commit", Fmt.Bytes(b.CommitUsed), Fmt.Bytes(b.CommitLimit)) : "";

        var parts = new (string id, long v)[]
        {
            ("apps", b.Apps), ("services", b.Services), ("kernel", b.Kernel), ("compressed", b.Compressed),
            ("modified", b.Modified), ("other", b.Other), ("standby", b.Standby), ("free", b.Free),
        };
        Segments = parts.Select(p => new BarSeg { Fraction = p.v / total, Brush = Colors[p.id] }).ToList();
        Legend.Clear();
        foreach (var p in parts)
            Legend.Add(new MemLegend { Name = Loc.T("mem.l." + p.id), Desc = Loc.T("mem.l." + p.id + ".d"), Size = Fmt.Bytes(p.v), Brush = Colors[p.id] });

        // ---------------- istoric (crește continuu?) ----------------
        bool sample = DateTime.Now - _lastHist >= TimeSpan.FromSeconds(30);
        if (sample)
        {
            _lastHist = DateTime.Now;
            foreach (var a in s.Apps.Where(a => !a.System && a.Private >= 100L << 20))
            {
                if (!_hist.TryGetValue(a.Key, out var h)) _hist[a.Key] = h = new();
                h.Add((DateTime.Now, a.Private));
                if (h.Count > 180) h.RemoveAt(0); // ~90 de minute
            }
        }

        // ---------------- lista aplicațiilor ----------------
        var list = s.Apps.Where(a => ShowSystem || !a.System).Take(40).ToList();
        Sync(Apps, list, a =>
        {
            var tags = new List<MemTag>();
            if (a.System) tags.Add(new MemTag { Text = Loc.T("mem.tag.system"), Level = "same" });
            if (!a.System && _startup.Contains(a.Exe)) tags.Add(new MemTag { Text = Loc.T("mem.tag.startup"), Level = "info" });
            if (Growth(a.Key) is { } g) tags.Add(new MemTag { Text = Loc.F("mem.tag.grow", Fmt.Bytes(g.delta), g.minutes), Level = "warn" });
            if (a.Vram >= 200L << 20) tags.Add(new MemTag { Text = Loc.F("mem.tag.vram", Fmt.Bytes(a.Vram)), Level = "same" });
            string sub = a.Count > 1 ? Loc.F("mem.sub.n", a.Exe, a.Count) : Loc.F("mem.sub.1", a.Exe);
            return (Fmt.Bytes(a.Private), a.Private * 100 / total, sub, tags);
        }, s.Icons);

        // ---------------- memoria video ----------------
        long vramTotal = GpuTier.VramMb * 1024 * 1024;
        var vlist = s.Apps.Where(a => a.Vram >= 16L << 20).OrderByDescending(a => a.Vram).Take(10).ToList();
        HasVram = vlist.Count > 0 || s.VramUsed > 0;
        if (HasVram)
        {
            long used = Math.Max(s.VramUsed, vlist.Sum(a => a.Vram));
            VramText = vramTotal > 0 ? Loc.F("mem.vram.of", Fmt.Bytes(used), Fmt.Bytes(vramTotal)) : Fmt.Bytes(used);
            double vt = Math.Max(1, vramTotal > 0 ? vramTotal : used);
            VramSegments = new List<BarSeg> { new() { Fraction = used / vt, Brush = used / vt >= 0.9 ? B("#FF5A5F") : Colors["apps"] } };
            Sync(VramApps, vlist, a =>
            {
                string sub = Loc.F("mem.sub.1", a.Exe);
                return (Fmt.Bytes(a.Vram), a.Vram * 100 / vt, sub, new List<MemTag>());
            }, s.Icons);
        }

        // ---------------- avertismente ----------------
        Warnings.Clear();
        double availPct = b.Available * 100 / total;
        var top = s.Apps.FirstOrDefault(a => !a.System);
        if (b.Available < 2L << 30 || availPct < 10)
            Warnings.Add(new MemWarn { Level = "bad", Text = top != null ? Loc.F("mem.w.low.top", Fmt.Bytes(b.Available), top.Title ?? top.Exe, Fmt.Bytes(top.Private)) : Loc.F("mem.w.low", Fmt.Bytes(b.Available)) });
        if (b.CommitLimit > 0 && b.CommitUsed > b.CommitLimit * 0.9)
            Warnings.Add(new MemWarn { Level = "warn", Text = Loc.F("mem.w.commit", Fmt.Bytes(b.CommitUsed), Fmt.Bytes(b.CommitLimit)) });
        var br = s.Apps.Where(a => Browsers.Contains(a.Exe) && a.Private >= 2L << 30).OrderByDescending(a => a.Private).FirstOrDefault();
        if (br != null) Warnings.Add(new MemWarn { Level = "info", Text = Loc.F("mem.w.browser", br.Title ?? br.Exe, Fmt.Bytes(br.Private), br.Count) });
        foreach (var a in s.Apps.Where(a => !a.System))
            if (Growth(a.Key) is { } g && g.delta >= 1L << 30)
                Warnings.Add(new MemWarn { Level = "warn", Text = Loc.F("mem.w.grow", a.Title ?? a.Exe, Fmt.Bytes(g.delta), g.minutes) });
        if (b.Compressed > total * 0.15)
            Warnings.Add(new MemWarn { Level = "info", Text = Loc.F("mem.w.compressed", Fmt.Bytes(b.Compressed)) });
        if (vramTotal > 0 && s.VramUsed > vramTotal * 0.9)
            Warnings.Add(new MemWarn { Level = "warn", Text = Loc.F("mem.w.vram", Fmt.Bytes(s.VramUsed), Fmt.Bytes(vramTotal)) });
        if (Warnings.Count == 0)
            Warnings.Add(new MemWarn { Level = "ok", Text = Loc.F("mem.w.ok", Fmt.Bytes(b.Available), Fmt.Bytes(b.Standby)) });
    }

    /// <summary>A crescut aplicația continuu în ultimele minute? (≥ 10 min urmărite, +300 MB și +40%, aproape fără scăderi)</summary>
    private (long delta, int minutes)? Growth(string key)
    {
        if (!_hist.TryGetValue(key, out var h) || h.Count < 21) return null;
        var first = h[0]; var last = h[^1];
        long delta = last.v - first.v;
        if (delta < 300L << 20 || last.v < first.v * 1.4) return null;
        int ups = 0;
        for (int i = 1; i < h.Count; i++) if (h[i].v >= h[i - 1].v - (20L << 20)) ups++;
        if (ups < (h.Count - 1) * 0.85) return null;
        return (delta, (int)Math.Round((last.t - first.t).TotalMinutes));
    }

    /// <summary>Actualizează rândurile pe loc (fără să reconstruiască lista dacă ordinea nu s-a schimbat), ca să nu clipească.</summary>
    private static void Sync(ObservableCollection<MemAppRow> rows, List<MemApp> apps, Func<MemApp, (string size, double pct, string sub, List<MemTag> tags)> fill,
                             Dictionary<string, ImageSource> icons)
    {
        var byKey = rows.ToDictionary(r => r.Key);
        var ordered = new List<MemAppRow>(apps.Count);
        foreach (var a in apps)
        {
            if (!byKey.TryGetValue(a.Key, out var r)) r = new MemAppRow { Key = a.Key };
            var f = fill(a);
            r.Update(a, f.size, f.pct, f.sub, f.tags, icons.GetValueOrDefault(a.Key));
            ordered.Add(r);
        }
        if (ordered.Count == rows.Count && ordered.Zip(rows).All(z => ReferenceEquals(z.First, z.Second))) return;
        rows.Clear();
        foreach (var r in ordered) rows.Add(r);
    }
}
