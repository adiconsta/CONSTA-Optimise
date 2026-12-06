using System.Text.Json;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

public sealed class HistoryEntry
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N")[..10];
    public DateTime When { get; set; } = DateTime.Now;
    /// <summary>"tweak" | "app" | "profile" | "plan"</summary>
    public string Kind { get; set; } = "tweak";
    public string TweakId { get; set; }
    /// <summary>Text liber pentru intrările care nu sunt optimizări (ex. numele aplicației scoase).</summary>
    public string Label { get; set; }
    public bool Value { get; set; }
    /// <summary>"manual" | "boost" | "recommended" | "profile" | "undo"</summary>
    public string Source { get; set; } = "manual";
    public bool Undone { get; set; }
}

/// <summary>
/// Jurnalul tuturor modificărilor făcute de aplicație, cu posibilitatea de a anula fiecare pas.
/// Salvat local în %LocalAppData%\CONSTA-Optimise\history.json (ultimele 400 de intrări).
/// </summary>
public static class HistoryService
{
    private static readonly string FilePath = Path.Combine(AppConfig.DataDir, "history.json");
    private static readonly object Lock = new();
    private static List<HistoryEntry> _items;
    [ThreadStatic] private static string _source;

    public static event Action Changed;

    /// <summary>Sursa modificărilor făcute în blocul curent (ex. „boost”); folosit cu using.</summary>
    public static IDisposable Source(string source)
    {
        var prev = _source; _source = source;
        return new Restore(() => _source = prev);
    }
    private sealed class Restore : IDisposable { private readonly Action _a; public Restore(Action a) => _a = a; public void Dispose() => _a(); }

    public static List<HistoryEntry> All
    {
        get { lock (Lock) { Load(); return _items.ToList(); } }
    }

    private static void Load()
    {
        if (_items != null) return;
        try { _items = File.Exists(FilePath) ? JsonSerializer.Deserialize<List<HistoryEntry>>(File.ReadAllText(FilePath)) ?? new() : new(); }
        catch { _items = new(); }
    }

    private static void Save()
    {
        try { File.WriteAllText(FilePath, JsonSerializer.Serialize(_items)); } catch { }
    }

    public static void RecordTweak(string tweakId, bool value)
    {
        if (_source == "silent") return;
        Add(new HistoryEntry { Kind = "tweak", TweakId = tweakId, Value = value, Source = _source ?? "manual" });
    }

    public static void RecordOther(string kind, string label, bool value = true)
        => Add(new HistoryEntry { Kind = kind, Label = label, Value = value, Source = _source ?? "manual" });

    private static void Add(HistoryEntry e)
    {
        lock (Lock)
        {
            Load();
            _items.Insert(0, e);
            if (_items.Count > 400) _items.RemoveRange(400, _items.Count - 400);
            Save();
        }
        Changed?.Invoke();
    }

    public static bool CanUndo(HistoryEntry e) => e.Kind == "tweak" && !e.Undone && TweakCatalog.All.Any(t => t.Id == e.TweakId);

    /// <summary>Readuce optimizarea la starea de dinainte de acest pas.</summary>
    public static bool Undo(HistoryEntry e)
    {
        if (!CanUndo(e)) return false;
        var t = TweakCatalog.All.First(x => x.Id == e.TweakId);
        bool ok;
        using (Source("undo")) ok = t.Apply(!e.Value);
        if (!ok) return false;
        lock (Lock)
        {
            Load();
            var stored = _items.FirstOrDefault(x => x.Id == e.Id);
            if (stored != null) stored.Undone = true;
            e.Undone = true;
            Save();
        }
        Changed?.Invoke();
        return true;
    }

    public static void Clear()
    {
        lock (Lock) { _items = new(); Save(); }
        Changed?.Invoke();
    }
}
