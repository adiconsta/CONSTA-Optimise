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
    /// <summary>Ultima valoare citită, nefomatată.</summary>
    public float? Raw { get; set; }
    /// <summary>Eticheta din rezumat: la date (GB) spunem ce sunt, nu doar „Date”.</summary>
    public string Label => RawType != "Data" ? Type
        : Name.Contains("Written", StringComparison.OrdinalIgnoreCase) ? Loc.T("sens.written")
        : Name.Contains("Read", StringComparison.OrdinalIgnoreCase) ? Loc.T("sens.read")
        : Name.Contains("Upload", StringComparison.OrdinalIgnoreCase) ? Loc.T("sens.sent")
        : Name.Contains("Download", StringComparison.OrdinalIgnoreCase) ? Loc.T("sens.recv")
        : Name.Contains("Used", StringComparison.OrdinalIgnoreCase) ? Loc.T("sens.used") : Type;
    private string _min = "—"; public string Min { get => _min; set => Set(ref _min, value); }
    private string _max = "—"; public string Max { get => _max; set => Set(ref _max, value); }

    public string Format(float? v)
    {
        if (!v.HasValue) return "—";
        if (Unit == "B/s") return Fmt.Speed(v.Value);
        if (Unit == "GB" && v.Value >= 1000) return (v.Value / 1000).ToString("0.00", CultureInfo.InvariantCulture) + " TB";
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

    /// <summary>Adaptoarele de rețea nefolosite (VPN oprit, Bluetooth, conexiuni virtuale) sunt ascunse.</summary>
    private bool _active = true; public bool IsActive { get => _active; set => Set(ref _active, value); }
    public bool IsNetwork { get; init; }
    public void UpdateActive()
    {
        if (!IsNetwork) return;
        IsActive = Items.Any(i => (i.RawType == "Data" && i.Raw > 0.01f) || (i.RawType == "Throughput" && i.Raw > 0));
    }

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
            // un senzor de temperatură care arată 0 nu există de fapt (ex: memoria RAM fără senzor): nu-l afișăm în rezumat
            var ofType = Items.Where(i => i.RawType == type && !(type == "Temperature" && (i.Raw is null or <= 0))).ToList();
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
    private int _hidden; public int Hidden { get => _hidden; set { Set(ref _hidden, value); OnPropertyChanged(nameof(HiddenText)); OnPropertyChanged(nameof(HasHidden)); } }
    public bool HasHidden => Hidden > 0;
    public string HiddenText => Loc.F("sens.hidden", Hidden);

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
                    g = new SensorGroupVM { Title = r.Hardware, Kind = r.HardwareKind, Icon = IconFor(r.HardwareKind), IsNetwork = r.HardwareKind == Loc.T("Rețea") };
                    _groups[gKey] = g;
                    Groups.Add(g);
                }
                item = new SensorItemVM { Name = r.Name, Type = r.Type, RawType = r.RawType, Unit = r.Unit };
                _items[r.Key] = item;
                g.Items.Add(item);
                dirty.Add(g);
            }
            item.Raw = r.Value;
            item.Value = item.Format(r.Value);
            item.Min = item.Format(r.Min);
            item.Max = item.Format(r.Max);
        }
        foreach (var g in dirty) { g.BuildHighlights(); g.CountChanged(); }
        foreach (var g in Groups) g.UpdateActive();
        Hidden = Groups.Count(g => !g.IsActive);
        Count = _items.Count;
    }
}
