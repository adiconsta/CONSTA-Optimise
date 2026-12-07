using System.Collections.ObjectModel;
using System.Windows;
using ConstaOptimise.Core;
using ConstaOptimise.Services;
using Microsoft.Win32;

namespace ConstaOptimise.ViewModels;

public sealed class GameCardVM : ObservableObject
{
    public GameEntry G { get; init; }
    public string Name => G.Name;
    public string Source => G.SourceText;
    public string Initial => G.Initial;
    public string ImageUrl => G.ImageUrl;
    public bool HasImage => !string.IsNullOrEmpty(G.ImageUrl);
    public bool IsCustom => G.Source == "custom";
    public bool IsFiveM => G.Id == "fivem";
    private string _stats; public string Stats { get => _stats; set => Set(ref _stats, value); }
    private bool _running; public bool Running { get => _running; set => Set(ref _running, value); }
    private bool _selected; public bool Selected { get => _selected; set => Set(ref _selected, value); }
}

public sealed class CloseAppOption : ObservableObject
{
    public string Process { get; init; }
    public string Name { get; init; }
    private bool _on;
    public bool On
    {
        get => _on;
        set
        {
            if (_on == value) return;
            if (value && Changed != null && !Views.ConfirmDialog.Show(Loc.F("lib.close.title", Name), Loc.F("lib.close.msg", Name), Loc.T("lib.close.ok")))
            {
                System.Windows.Application.Current.Dispatcher.InvokeAsync(() => OnPropertyChanged(nameof(On)));
                return;
            }
            _on = value; OnPropertyChanged(); Changed?.Invoke();
        }
    }
    public Action Changed;
}

public sealed class SessionRowVM
{
    public SessionReport R { get; init; }
    public string Game => R.GameName;
    public string When => R.Start.ToString("dd.MM  HH:mm");
    public string Duration => R.Minutes >= 60 ? $"{(int)(R.Minutes / 60)}h {(int)(R.Minutes % 60)}min" : $"{R.Minutes:0} min";
    public string Fps => R.HasFps ? R.AvgFps.ToString("0") : "—";
    public string Low => R.HasFps ? R.Low1.ToString("0") : "—";
    public string Temps => $"{(R.MaxCpuTemp > 0 ? R.MaxCpuTemp.ToString("0") : "—")}° / {(R.MaxGpuTemp > 0 ? R.MaxGpuTemp.ToString("0") : "—")}°";
    /// <summary>Cel mai grav nivel din concluzii.</summary>
    public string Level => R.Insights.Any(i => i.StartsWith("bad|")) ? "bad" : R.Insights.Any(i => i.StartsWith("warn|")) ? "warn" : "ok";
}

public sealed class InsightVM
{
    public string Level { get; init; }
    public string Text { get; init; }
}

public sealed class LibraryViewModel : ObservableObject, IPageActivated
{
    public ObservableCollection<GameCardVM> Games { get; } = new();
    public ObservableCollection<SessionRowVM> Sessions { get; } = new();
    public ObservableCollection<CloseAppOption> CloseApps { get; } = new();
    public ObservableCollection<InsightVM> Insights { get; } = new();
    public ObservableCollection<StutterEvent> Stutters { get; } = new();

    private static readonly (string proc, string name)[] CloseCandidates =
    {
        ("chrome", "Google Chrome"), ("msedge", "Microsoft Edge"), ("firefox", "Firefox"), ("opera", "Opera"),
        ("Spotify", "Spotify"), ("OneDrive", "OneDrive"), ("ms-teams", "Microsoft Teams"), ("EpicGamesLauncher", "Epic Games Launcher"),
        ("Overwolf", "Overwolf"), ("iCUE", "Corsair iCUE"), ("lghub", "Logitech G HUB"), ("Razer Synapse 3", "Razer Synapse"),
    };

    public LibraryViewModel()
    {
        SelectCommand = new RelayCommand(p => Select(p as GameCardVM));
        PlayCommand = new RelayCommand(p => { if (p is GameCardVM g) { try { GameLibraryService.Launch(g.G); } catch (Exception ex) { Toast.Show(ex.Message, ToastKind.Error); } } });
        AddCommand = new RelayCommand(AddGame);
        RemoveCommand = new RelayCommand(p => { if (p is GameCardVM g && g.IsCustom) { GameLibraryService.RemoveCustom(g.G.Exe); _ = LoadAsync(true); } });
        RefreshCommand = new AsyncRelayCommand(() => LoadAsync(true));
        OpenSessionCommand = new RelayCommand(p => OpenSession(p as SessionRowVM));
        CloseSessionCommand = new RelayCommand(() => Report = null);
        DeleteSessionCommand = new RelayCommand(p =>
        {
            if (p is not SessionRowVM s) return;
            SessionStore.Delete(s.R.Id);
            if (Report?.R.Id == s.R.Id) Report = null;
            LoadSessions();
        });
        GoFiveMCommand = new RelayCommand(() => (Application.Current.MainWindow?.DataContext as MainViewModel)?.Navigate("fivem"));
        GameModeService.Instance.GameStarted += _ => Application.Current?.Dispatcher.InvokeAsync(UpdateActive);
        GameModeService.Instance.GameEnded += (_, _) => Application.Current?.Dispatcher.InvokeAsync(() => { UpdateActive(); LoadSessions(); });
    }

    public RelayCommand SelectCommand { get; }
    public RelayCommand PlayCommand { get; }
    public RelayCommand AddCommand { get; }
    public RelayCommand RemoveCommand { get; }
    public AsyncRelayCommand RefreshCommand { get; }
    public RelayCommand OpenSessionCommand { get; }
    public RelayCommand CloseSessionCommand { get; }
    public RelayCommand DeleteSessionCommand { get; }
    public RelayCommand GoFiveMCommand { get; }

    // ---------------- setări globale ----------------
    public bool AutoMode { get => Settings.Current.GameModeAuto; set { Settings.Current.GameModeAuto = value; Settings.Save(); OnPropertyChanged(); } }
    public bool Reports { get => Settings.Current.SessionReports; set { Settings.Current.SessionReports = value; Settings.Save(); OnPropertyChanged(); } }
    public bool Overlay { get => Settings.Current.OverlayEnabled; set { Settings.Current.OverlayEnabled = value; Settings.Save(); OnPropertyChanged(); (System.Windows.Application.Current as App)?.SyncOverlay(); } }
    public bool Hybrid => CpuTopology.IsHybrid;

    private string _activeText; public string ActiveText { get => _activeText; set => Set(ref _activeText, value); }
    private bool _isLoading; public bool IsLoading { get => _isLoading; set => Set(ref _isLoading, value); }
    private bool _noSessions = true; public bool NoSessions { get => _noSessions; set => Set(ref _noSessions, value); }
    private bool _isEmpty; public bool IsEmpty { get => _isEmpty; set => Set(ref _isEmpty, value); }

    // ---------------- profilul jocului selectat ----------------
    private GameCardVM _sel; public GameCardVM Sel { get => _sel; set { Set(ref _sel, value); OnPropertyChanged(nameof(HasSel)); } }
    public bool HasSel => Sel != null;
    private GameProfile _prof;
    private bool _loadingProfile;
    private void Save() { if (_loadingProfile || Sel == null || _prof == null) return; _prof.CloseApps = CloseApps.Where(c => c.On).Select(c => c.Process).ToList(); GameLibraryService.SaveProfile(Sel.G.Id, _prof); }
    public bool PEnabled { get => _prof?.Enabled ?? true; set { if (_prof == null) return; _prof.Enabled = value; Save(); OnPropertyChanged(); } }
    public bool PPower { get => _prof?.PowerPlan ?? true; set { if (_prof == null) return; _prof.PowerPlan = value; Save(); OnPropertyChanged(); } }
    public bool PPriority { get => _prof?.HighPriority ?? true; set { if (_prof == null) return; _prof.HighPriority = value; Save(); OnPropertyChanged(); } }
    public bool PCores { get => _prof?.PCoresOnly ?? false; set { if (_prof == null) return; _prof.PCoresOnly = value; Save(); OnPropertyChanged(); } }
    public bool PRam { get => _prof?.FreeRam ?? true; set { if (_prof == null) return; _prof.FreeRam = value; Save(); OnPropertyChanged(); } }
    public bool PGuard { get => _prof?.BgGuard ?? true; set { if (_prof == null) return; _prof.BgGuard = value; Save(); OnPropertyChanged(); } }
    public bool POverlay { get => _prof?.Overlay ?? true; set { if (_prof == null) return; _prof.Overlay = value; Save(); OnPropertyChanged(); if (!_loadingProfile) (System.Windows.Application.Current as App)?.SyncOverlay(); } }
    private string _selStats; public string SelStats { get => _selStats; set => Set(ref _selStats, value); }

    // ---------------- raportul deschis ----------------
    private SessionRowVM _report; public SessionRowVM Report { get => _report; set { Set(ref _report, value); OnPropertyChanged(nameof(HasReport)); } }
    public bool HasReport => Report != null;
    private double[] _reportSeries; public double[] ReportSeries { get => _reportSeries; set => Set(ref _reportSeries, value); }
    private double _reportMax = 100; public double ReportMax { get => _reportMax; set => Set(ref _reportMax, value); }

    private bool _loaded;
    public void OnActivated()
    {
        if (!_loaded) { _loaded = true; _ = LoadAsync(false); }
        else { UpdateActive(); LoadSessions(); }
    }

    private async Task LoadAsync(bool refresh)
    {
        IsLoading = true;
        var games = await Task.Run(() => GameLibraryService.All(refresh));
        var sessions = SessionStore.All();
        string selId = Sel?.G.Id;
        Games.Clear();
        foreach (var g in games)
        {
            var mine = sessions.Where(s => s.GameId == g.Id).ToList();
            var vm = new GameCardVM { G = g };
            vm.Stats = mine.Count == 0 ? Loc.T("lib.never") : Loc.F("lib.stats", Fmt.Hours(mine.Sum(s => s.Minutes)), mine.Count(s => s.HasFps) > 0 ? mine.Where(s => s.HasFps).First().AvgFps.ToString("0") : "—");
            Games.Add(vm);
        }
        IsEmpty = Games.Count == 0;
        IsLoading = false;
        Select(Games.FirstOrDefault(x => x.G.Id == selId) ?? Games.FirstOrDefault());
        UpdateActive();
        LoadSessions();
    }

    private void UpdateActive()
    {
        var a = GameModeService.Instance.ActiveGame;
        ActiveText = a == null ? null : Loc.F("lib.active", a.Name);
        foreach (var g in Games) g.Running = a != null && g.G.Id == a.Id;
    }

    private void Select(GameCardVM g)
    {
        foreach (var x in Games) x.Selected = x == g;
        Sel = g;
        if (g == null) return;
        _loadingProfile = true;
        _prof = GameLibraryService.ProfileFor(g.G.Id);
        CloseApps.Clear();
        foreach (var (proc, name) in CloseCandidates)
            CloseApps.Add(new CloseAppOption { Process = proc, Name = name, On = _prof.CloseApps.Contains(proc, StringComparer.OrdinalIgnoreCase), Changed = Save });
        foreach (var n in new[] { nameof(PEnabled), nameof(PPower), nameof(PPriority), nameof(PCores), nameof(PRam), nameof(PGuard), nameof(POverlay) }) OnPropertyChanged(n);
        var mine = SessionStore.All().Where(s => s.GameId == g.G.Id).ToList();
        SelStats = mine.Count == 0 ? Loc.T("lib.nosessions") : Loc.F("lib.selstats", mine.Count, Fmt.Hours(mine.Sum(s => s.Minutes)),
            mine.Where(s => s.HasFps).Select(s => s.AvgFps).DefaultIfEmpty(0).Average().ToString("0"));
        _loadingProfile = false;
    }

    private void AddGame()
    {
        var d = new OpenFileDialog { Filter = "Executabil (*.exe)|*.exe", Title = Loc.T("lib.add") };
        if (d.ShowDialog() != true) return;
        var info = System.Diagnostics.FileVersionInfo.GetVersionInfo(d.FileName);
        string name = !string.IsNullOrWhiteSpace(info.ProductName) ? info.ProductName : Path.GetFileNameWithoutExtension(d.FileName);
        GameLibraryService.AddCustom(name, d.FileName);
        _ = LoadAsync(true);
    }

    private void LoadSessions()
    {
        Sessions.Clear();
        foreach (var s in SessionStore.All().Take(40)) Sessions.Add(new SessionRowVM { R = s });
        NoSessions = Sessions.Count == 0;
    }

    private void OpenSession(SessionRowVM s)
    {
        if (s == null) return;
        Report = s;
        Insights.Clear();
        foreach (var i in s.R.Insights)
        {
            int k = i.IndexOf('|');
            Insights.Add(new InsightVM { Level = k > 0 ? i[..k] : "info", Text = k > 0 ? i[(k + 1)..] : i });
        }
        Stutters.Clear();
        foreach (var st in s.R.StutterEvents) Stutters.Add(st);
        ReportSeries = s.R.FpsPerMinute;
        ReportMax = Math.Max(30, s.R.FpsPerMinute.DefaultIfEmpty(0).Max() * 1.1);
    }
}
