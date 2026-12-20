using System.IO;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace ConstaOptimise.FiveMServer;

/// <summary>Un item în items.json (consta_custom): item nou sau schimbări la un item din joc.</summary>
public sealed class ItemEdit
{
    [JsonPropertyName("label")] public string Label { get; set; }
    [JsonPropertyName("desc")] public string Desc { get; set; }
    [JsonPropertyName("weight")] public double? Weight { get; set; }
    [JsonPropertyName("price")] public int? Price { get; set; }
    [JsonPropertyName("rar")] public string Rar { get; set; }
    [JsonPropertyName("use")] public string Use { get; set; }
    [JsonPropertyName("img")] public string Img { get; set; }
    [JsonPropertyName("shop")] public bool Shop { get; set; }
    [JsonPropertyName("pawn")] public int? Pawn { get; set; }
    [JsonPropertyName("custom")] public bool Custom { get; set; }
}

/// <summary>Un item din joc, din catalog.json (îl scrie consta_rpg la pornire).</summary>
public sealed class CatalogItem
{
    [JsonPropertyName("id")] public string Id { get; set; }
    [JsonPropertyName("label")] public string Label { get; set; }
    [JsonPropertyName("desc")] public string Desc { get; set; }
    [JsonPropertyName("weight")] public double Weight { get; set; }
    [JsonPropertyName("price")] public int Price { get; set; }
    [JsonPropertyName("rar")] public string Rar { get; set; }
    [JsonPropertyName("use")] public string Use { get; set; }
    [JsonPropertyName("img")] public string Img { get; set; }
    [JsonPropertyName("shop")] public bool Shop { get; set; }
    [JsonPropertyName("pawn")] public int Pawn { get; set; }
    [JsonPropertyName("hash")] public string Hash { get; set; }
    [JsonPropertyName("ammo")] public string Ammo { get; set; }
}

public sealed class Catalog
{
    [JsonPropertyName("items")] public List<CatalogItem> Items { get; set; } = new();
    [JsonPropertyName("weapons")] public List<CatalogItem> Weapons { get; set; } = new();
    [JsonPropertyName("version")] public string Version { get; set; }
}

/// <summary>O iconiță din pachetul foto (categorie/fișier).</summary>
public sealed class IconEntry
{
    public string Key { get; init; }       // food/burger
    public string Label { get; init; }
    public string Category { get; init; }
    public string Png { get; init; }       // calea pe disc pentru aplicație
}

/// <summary>
/// Conținutul adăugat din aplicație, în resursa consta_custom (resources/[custom]): nu se șterge la update-ul template-ului.
/// Jocul îl citește la pornire (consta_rpg/custom.lua).
/// </summary>
public static class CustomContent
{
    public static string Dir => Path.Combine(ServerManager.Resources, "[custom]", "consta_custom");
    private static string ItemsFile => Path.Combine(Dir, "items.json");
    private static string ClothesFile => Path.Combine(Dir, "clothes.json");
    private static readonly JsonSerializerOptions Json = new() { WriteIndented = true, DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull };

    public static void EnsureResource()
    {
        Directory.CreateDirectory(Dir);
        var man = Path.Combine(Dir, "fxmanifest.lua");
        if (!File.Exists(man))
            File.WriteAllText(man,
                "-- Continutul tau adaugat din CONSTA Optimise (Server FiveM › Iteme / Haine). Nu se sterge la update.\n" +
                "fx_version 'cerulean'\ngame 'gta5'\n\nfiles {\n    'items.json',\n    'clothes.json',\n}\n", new UTF8Encoding(false));
        if (!File.Exists(ItemsFile)) File.WriteAllText(ItemsFile, "{}", new UTF8Encoding(false));
        if (!File.Exists(ClothesFile)) File.WriteAllText(ClothesFile, "{}", new UTF8Encoding(false));
    }

    // ---------------- iteme ----------------
    public static Dictionary<string, ItemEdit> LoadItems()
    {
        try { if (File.Exists(ItemsFile)) return JsonSerializer.Deserialize<Dictionary<string, ItemEdit>>(File.ReadAllText(ItemsFile)) ?? new(); }
        catch (Exception ex) { ServerManager.Log("items.json: " + ex.Message); }
        return new();
    }

    public static void SaveItems(Dictionary<string, ItemEdit> items)
    {
        EnsureResource();
        File.WriteAllText(ItemsFile, JsonSerializer.Serialize(items.OrderBy(kv => kv.Key).ToDictionary(kv => kv.Key, kv => kv.Value), Json), new UTF8Encoding(false));
    }

    /// <summary>Catalogul itemelor din joc: cel scris de server la ultima pornire, altfel cel din template.</summary>
    public static Catalog LoadCatalog()
    {
        foreach (var p in new[]
                 {
                     Path.Combine(ServerManager.Resources, "[consta]", "consta_rpg", "catalog.json"),
                     Path.Combine(ServerManager.TemplatesDir, "rpg", "resources", "consta_rpg", "catalog.json"),
                 })
        {
            try { if (File.Exists(p)) return JsonSerializer.Deserialize<Catalog>(File.ReadAllText(p)) ?? new(); }
            catch (Exception ex) { ServerManager.Log("catalog.json: " + ex.Message); }
        }
        return new Catalog();
    }

    // ---------------- iconițe ----------------
    public static bool IconsReady => Directory.Exists(Path.Combine(ServerManager.IconsDir, "png-256"));

    public static List<IconEntry> LoadIcons()
    {
        var list = new List<IconEntry>();
        var root = ServerManager.IconsDir;
        var idx = Path.Combine(root, "items.json");
        if (!File.Exists(idx)) return list;
        try
        {
            using var doc = JsonDocument.Parse(File.ReadAllText(idx));
            foreach (var cat in doc.RootElement.GetProperty("categories").EnumerateObject())
                foreach (var it in cat.Value.GetProperty("items").EnumerateArray())
                {
                    var file = it.GetProperty("file").GetString();
                    var png = Path.Combine(root, "png-256", cat.Name, file + ".png");
                    if (!File.Exists(png)) continue;
                    list.Add(new IconEntry { Key = cat.Name + "/" + file, Label = it.TryGetProperty("label", out var l) ? l.GetString() : file, Category = cat.Name, Png = png });
                }
        }
        catch (Exception ex) { ServerManager.Log("iconițe: " + ex.Message); }
        return list;
    }

    public static string IconPng(string key)
    {
        if (string.IsNullOrEmpty(key) || !key.Contains('/')) return null;
        var p = Path.Combine(ServerManager.IconsDir, "png-256", key.Replace('/', Path.DirectorySeparatorChar) + ".png");
        return File.Exists(p) ? p : null;
    }

    // ---------------- haine ----------------
    /// <summary>Rescrie clothes.json din toate pachetele de haine instalate (numele date în aplicație).</summary>
    public static void RebuildClothes()
    {
        EnsureResource();
        var db = new SortedDictionary<string, object>();
        foreach (var m in ModInstaller.List().Where(m => m.Kind == "clothes" && m.Enabled))
            foreach (var g in m.Clothes.GroupBy(c => c.Collection))
                db[g.Key] = new
                {
                    g = g.First().G,
                    title = m.Title,
                    items = g.ToDictionary(c => c.Key, c => new { label = string.IsNullOrWhiteSpace(c.Label) ? c.DefaultLabel : c.Label }),
                };
        File.WriteAllText(ClothesFile, JsonSerializer.Serialize(db, Json), new UTF8Encoding(false));
    }
}
