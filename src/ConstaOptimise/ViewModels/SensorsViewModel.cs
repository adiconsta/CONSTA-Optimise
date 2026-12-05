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

public sealed class SensorGroupVM
{
    public string Title { get; init; }
    public string Kind { get; init; }
    public string Icon { get; init; }
    public ObservableCollection<SensorItemVM> Items { get; } = new();
}

public sealed class SensorsViewModel : ObservableObject
{
    private readonly Dictionary<string, SensorItemVM> _items = new();
    private readonly Dictionary<string, SensorGroupVM> _groups = new();

    public ObservableCollection<SensorGroupVM> Groups { get; } = new();

    private int _count; public int Count { get => _count; set => Set(ref _count, value); }

    public SensorsViewModel()
    {
        HardwareMonitorService.Instance.Updated += s => Application.Current?.Dispatcher.InvokeAsync(() => Apply(s));
        if (HardwareMonitorService.Instance.Last != null) Apply(HardwareMonitorService.Instance.Last);
    }

    private static string IconFor(string kind)
        => kind == Loc.T("Procesor") ? "" : kind == Loc.T("Placă video") ? "" : kind == Loc.T("Memorie") ? ""
         : kind == Loc.T("Stocare") ? "" : kind == Loc.T("Rețea") ? "" : "";

    private void Apply(HwSnapshot s)
    {
        if (s?.Sensors == null) return;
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
                item = new SensorItemVM { Name = r.Name, Type = r.Type, Unit = r.Unit };
                _items[r.Key] = item;
                g.Items.Add(item);
            }
            item.Value = item.Format(r.Value);
            item.Min = item.Format(r.Min);
            item.Max = item.Format(r.Max);
        }
        Count = _items.Count;
    }
}
