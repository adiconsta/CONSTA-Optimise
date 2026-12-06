using System.Collections.ObjectModel;
using System.Windows;
using ConstaOptimise.Core;
using ConstaOptimise.Services;

namespace ConstaOptimise.ViewModels;

public sealed class AppGroup
{
    public string Title { get; init; }
    public ObservableCollection<GameApp> Apps { get; } = new();
}

public sealed class AppsViewModel : ObservableObject, IPageActivated
{
    private readonly List<GameApp> _all = AppInstallService.Catalog();
    public ObservableCollection<AppGroup> Groups { get; } = new();

    public AppsViewModel()
    {
        foreach (var g in _all.GroupBy(a => a.Category))
        {
            var grp = new AppGroup { Title = Loc.T("apps2.cat." + g.Key) };
            foreach (var a in g) { grp.Apps.Add(a); a.PropertyChanged += (_, e) => { if (e.PropertyName == nameof(GameApp.IsChecked)) OnPropertyChanged(nameof(SelectedText)); }; }
            Groups.Add(grp);
        }
        InstallCommand = new AsyncRelayCommand(InstallAsync, () => !IsBusy && WingetOk && _all.Any(a => a.IsChecked && !a.Installed));
        RecommendedCommand = new RelayCommand(() => { foreach (var a in _all) a.IsChecked = a.Recommended && !a.Installed; });
        NoneCommand = new RelayCommand(() => { foreach (var a in _all) a.IsChecked = false; });
        GetWingetCommand = new RelayCommand(() => AppConfig.OpenUrl("ms-windows-store://pdp/?productid=9NBLGGH4NNS1"));
        DriverCommand = new RelayCommand(p => AppConfig.OpenUrl((p as string) switch
        {
            "nvidia" => "https://www.nvidia.com/en-us/software/nvidia-app/",
            "amd" => "https://www.amd.com/en/support/download/drivers.html",
            _ => "https://www.intel.com/content/www/us/en/support/detect.html",
        }));
    }

    public AsyncRelayCommand InstallCommand { get; }
    public RelayCommand RecommendedCommand { get; }
    public RelayCommand NoneCommand { get; }
    public RelayCommand GetWingetCommand { get; }
    public RelayCommand DriverCommand { get; }

    private bool _wingetOk = true; public bool WingetOk { get => _wingetOk; set { Set(ref _wingetOk, value); OnPropertyChanged(nameof(WingetMissing)); } }
    public bool WingetMissing => !WingetOk;
    private bool _busy; public bool IsBusy { get => _busy; set { Set(ref _busy, value); System.Windows.Input.CommandManager.InvalidateRequerySuggested(); } }
    private bool _detecting; public bool Detecting { get => _detecting; set => Set(ref _detecting, value); }
    private string _status; public string Status { get => _status; set => Set(ref _status, value); }
    private double _progress; public double Progress { get => _progress; set => Set(ref _progress, value); }
    public string SelectedText => Loc.F("apps2.selected", _all.Count(a => a.IsChecked && !a.Installed));

    public void OnActivated()
    {
        // reverificăm la fiecare intrare pe pagină: poate ai instalat sau dezinstalat ceva între timp
        if (Detecting || IsBusy) return;
        _ = DetectAsync();
    }

    private async Task DetectAsync()
    {
        Detecting = true;
        WingetOk = await Task.Run(AppInstallService.WingetAvailable);
        // detectăm și fără WinGet (registru + fișiere), ca „Instalat” să fie corect pe orice PC
        await Task.Run(() => AppInstallService.DetectInstalled(_all, WingetOk));
        Detecting = false;
        System.Windows.Input.CommandManager.InvalidateRequerySuggested();
    }

    private async Task InstallAsync()
    {
        var sel = _all.Where(a => a.IsChecked && !a.Installed).ToList();
        if (!Views.ConfirmDialog.Show(Loc.T("apps2.confirm.title"), Loc.F("apps2.confirm.msg", string.Join("\n", sel.Select(a => "•  " + a.Name))), Loc.T("apps2.install"))) return;
        IsBusy = true;
        foreach (var a in sel) a.State = "queued";
        int ok = 0, i = 0;
        foreach (var a in sel)
        {
            i++;
            a.State = "installing";
            Status = Loc.F("apps2.progress", i, sel.Count, a.Name);
            Progress = (i - 1) / (double)sel.Count;
            bool done = await Task.Run(() => AppInstallService.Install(a));
            a.State = done ? "done" : "failed";
            if (done) { a.Installed = true; a.IsChecked = false; ok++; HistoryService.RecordOther("install", Loc.F("apps2.hist", a.Name)); }
        }
        Progress = 1;
        Status = Loc.F("apps2.finished", ok, sel.Count);
        Toast.Show(Status, ok == sel.Count ? ToastKind.Success : ToastKind.Warning);
        IsBusy = false;
        OnPropertyChanged(nameof(SelectedText));
    }
}
