using System.Collections.ObjectModel;
using ConstaOptimise.Core;
using ConstaOptimise.Services;

namespace ConstaOptimise.ViewModels;

public sealed class StabilityViewModel : ObservableObject, IPageActivated
{
    public ObservableCollection<StabilityEvent> Events { get; } = new();
    public ObservableCollection<string> Advice { get; } = new();
    private StabilityReport _r; public StabilityReport R { get => _r; set { Set(ref _r, value); OnPropertyChanged(nameof(HasEvents)); OnPropertyChanged(nameof(NoEvents)); OnPropertyChanged(nameof(HasAdvice)); } }
    public bool HasEvents => R?.Events.Count > 0;
    public bool NoEvents => R != null && R.Events.Count == 0;
    public bool HasAdvice => R?.Advice.Count > 0;
    private bool _loading; public bool IsLoading { get => _loading; set => Set(ref _loading, value); }

    public StabilityViewModel()
    {
        RefreshCommand = new AsyncRelayCommand(LoadAsync);
        ReliabilityCommand = new RelayCommand(() => { try { System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("perfmon.exe", "/rel") { UseShellExecute = true }); } catch { } });
        MemTestCommand = new RelayCommand(() => { try { System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("mdsched.exe") { UseShellExecute = true }); } catch { } });
    }

    public AsyncRelayCommand RefreshCommand { get; }
    public RelayCommand ReliabilityCommand { get; }
    public RelayCommand MemTestCommand { get; }

    private bool _loaded;
    public void OnActivated() { if (!_loaded) _ = LoadAsync(); }

    private async Task LoadAsync()
    {
        IsLoading = true;
        var r = await Task.Run(() => StabilityService.Run());
        Events.Clear();
        // aceeași eroare repetată (ex: 148 de resetări ale driverului video) apare o singură dată, cu numărul de apariții
        foreach (var g in r.Events.GroupBy(e => (e.Kind, e.Title, e.Detail)).OrderByDescending(g => g.Max(e => e.When)))
        {
            var last = g.OrderByDescending(e => e.When).First();
            Events.Add(g.Count() == 1 ? last : new StabilityEvent { When = last.When, First = g.Min(e => e.When), Count = g.Count(),
                Kind = last.Kind, Title = last.Title, Detail = last.Detail, Level = last.Level });
        }
        Advice.Clear(); foreach (var a in r.Advice) Advice.Add(a);
        R = r;
        _loaded = true;
        IsLoading = false;
    }
}
