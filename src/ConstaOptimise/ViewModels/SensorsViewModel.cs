using System.Collections.ObjectModel;
using System.Globalization;
using System.Windows;
using ConstaOptimise.Core;
using ConstaOptimise.Services;

namespace ConstaOptimise.ViewModels;

public sealed class SensorItemVM : ObservableObject
{
    public string Name { get; init; }
    public string Type { get; init; }
    public string RawType { get; init; }
    public string Unit { get; init; }

    private string _value = "—"; public string Value { get => _value; set => Set(ref _value, value); }
    private string _min = "—"; public string Min { get => _min; set => Set(ref _min, value); }
    private string _max = "—"; public string Max { get => _max; set => Set(ref _max, value); }

    public string Format(float? v)
    {
        if (!v.HasValue) return "—";
        if (Unit == "B/s") return Fmt.Speed(v.Value);
        string num = Unit switch
        {
            "V" => v.Value.ToString("0.000", CultureInfo.InvariantCulture),
            "GB" or "W" or "A" => v.Value.ToString("0.0", CultureInfo.InvariantCulture),
            _ => v.Value.ToString("0", CultureInfo.InvariantCulture),
        };
        return $"{num} {Unit}".Trim();
    }
}

public sealed class SensorGroupVM : ObservableObject
{
    public string Title { get; init; }
    public string Kind { get; init; }
    public string Icon { get; init; }
    public ObservableCollection<SensorItemVM> Items { get; } = new();
    /// <summary>Cele mai importante valori, afișate în rezumat când grupul e restrâns.</summary>
    public ObservableCollection<SensorItemVM> Highlights { get; } = new();

    private bool _expanded; public bool IsExpanded { get => _expanded; set { Set(ref _expanded, value); OnPropertyChanged(nameof(ToggleText)); } }
    public string ToggleText => IsExpanded ? Loc.T("sens.less") : Loc.F("sens.all", Items.Count);
    public void CountChanged() => OnPropertyChanged(nameof(ToggleText));

    // ordinea tipurilor din rezumat + numele preferate pentru fiecare tip
    private static readonly (string type, string[] prefer)[] Order =
    {
        ("Temperature", new[] { "Package", "Core (Tctl/Tdie)", "GPU Core", "Hot Spot", "Composite", "Temperature" }),
        ("Load", new[] { "CPU Total", "GPU Core", "Memory", "Total Activity", "Used Space" }),
        ("Power", new[] { "CPU Package", "Package", "GPU Package", "GPU Power" }),
        ("Clock", new[] { "GPU Core", "Core #1", "P-Core #1", "Memory" }),
        ("Throughput", new[] { "Download Speed", "Read Rate" }),
        ("Data", new[] { "Memory Used", "Data Read" }),
    };

    public void BuildHighlights()
    {
        Highlights.Clear();
        foreach (var (type, prefer) in Order)
        {
            var ofType = Items.Where(i => i.RawType == type).ToList();
            if (ofType.Count == 0) continue;
            var pick = prefer.Select(p => ofType.FirstOrDefault(i => i.Name.Contains(p, StringComparison.OrdinalIgnoreCase))).FirstOrDefault(i => i != null) ?? ofType[0];
            Highlights.Add(pick);
            if (Highlights.Count == 4) break;
        }
    }
}

public sealed class SensorsViewModel : ObservableObject, IDisposable
{
    private readonly Dictionary<string, SensorItemVM> _items = new();
    private readonly Dictionary<string, SensorGroupVM> _groups = new();

    public ObservableCollection<SensorGroupVM> Groups { get; } = new();

    private int _count; public int Count { get => _count; set => Set(ref _count, value); }

    public RelayCommand ExpandAllCommand { get; }
    public RelayCommand CollapseAllCommand { get; }
    public RelayCommand ToggleCommand { get; }

    public SensorsViewModel()
    {
        ExpandAllCommand = new RelayCommand(() => { foreach (var g in Groups) g.IsExpanded = true; });
        CollapseAllCommand = new RelayCommand(() => { foreach (var g in Groups) g.IsExpanded = false; });
        ToggleCommand = new RelayCommand(p => { if (p is SensorGroupVM g) g.IsExpanded = !g.IsExpanded; });
        _onSnap = s => Application.Current?.Dispatcher.InvokeAsync(() => Apply(s));
        HardwareMonitorService.Instance.Updated += _onSnap;
        if (HardwareMonitorService.Instance.Last != null) Apply(HardwareMonitorService.Instance.Last);
    }

    private readonly Action<HwSnapshot> _onSnap;
    public void Dispose() => HardwareMonitorService.Instance.Updated -= _onSnap;

    private static string IconFor(string kind)
        => kind == Loc.T("Procesor") ? "" : kind == Loc.T("Placă video") ? "" : kind == Loc.T("Memorie") ? ""
         : kind == Loc.T("Stocare") ? "" : kind == Loc.T("Rețea") ? "" : "";

    private void Apply(HwSnapshot s)
    {
        if (s?.Sensors == null) return;
        var dirty = new HashSet<SensorGroupVM>();
        foreach (var r in s.Sensors)
        {
            if (!_items.TryGetValue(r.Key, out var item))
            {
                string gKey = r.Hardware + "|" + r.HardwareKind;
                if (!_groups.TryGetValue(gKey, out var g))
                {
                    g = new SensorGroupVM { Title = r.Hardware, Kind = r.HardwareKind, Icon = IconFor(r.HardwareKind) };
                    _groups[gKey] = g;
                    Groups.Add(g);
                }
                item = new SensorItemVM { Name = r.Name, Type = r.Type, RawType = r.RawType, Unit = r.Unit };
                _items[r.Key] = item;
                g.Items.Add(item);
                dirty.Add(g);
            }
            item.Value = item.Format(r.Value);
            item.Min = item.Format(r.Min);
            item.Max = item.Format(r.Max);
        }
        foreach (var g in dirty) { g.BuildHighlights(); g.CountChanged(); }
        Count = _items.Count;
    }
}
