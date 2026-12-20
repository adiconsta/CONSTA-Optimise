using System.Collections.ObjectModel;
using System.IO;
using System.Text.Json;
using System.Text.RegularExpressions;
using ConstaOptimise.Core;
using ConstaOptimise.FiveMServer;

namespace ConstaOptimise.ViewModels;

// ============================================================
//  Server FiveM › secțiunile Haine, Iteme, Mașini (ID-uri, iconițe, ce adaugi tu)
// ============================================================

/// <summary>O haină dintr-un pachet, cu ID-ul ei și numele dat de tine.</summary>
public sealed class ClothRow : ObservableObject
{
    public string Mod { get; init; }
    public ModCloth Cloth { get; init; }
    public string GenderText => Cloth.G == "f" ? "Femei" : "Bărbați";
    public string SlotName => Cloth.SlotName;
    public string IdText => $"{Cloth.Collection} #{Cloth.Local}";
    public string TexText => Cloth.Tex == 1 ? "1 culoare" : $"{Cloth.Tex} culori";
    public string SlotText => (Cloth.Slot.StartsWith('p') ? "prop " + Cloth.Slot[1..] : "comp " + Cloth.Slot);
    public string Label
    {
        get => Cloth.Label ?? "";
        set
        {
            var v = (value ?? "").Trim();
            if (v == (Cloth.Label ?? "")) return;
            Cloth.Label = v.Length == 0 ? null : v;
            OnPropertyChanged();
            try { ClothesInstaller.Rename(Mod, Cloth.Collection, Cloth.Key, v); } catch (Exception ex) { ServerManager.Log("haine: " + ex.Message); }
        }
    }
    public string Placeholder => Cloth.DefaultLabel;
}

public sealed class ClothPackRow : ObservableObject
{
    public ModInfo Info { get; init; }
    public string Name => Info.Name;
    public string Title => Info.Title;
    public List<ClothRow> Rows { get; init; } = new();
    public string Detail
    {
        get
        {
            var m = Info.Clothes.Count(c => c.G == "m"); var f = Info.Clothes.Count(c => c.G == "f");
            var parts = new List<string> { $"{Info.Clothes.Count} haine" };
            if (m > 0) parts.Add($"{m} bărbați");
            if (f > 0) parts.Add($"{f} femei");
            parts.Add($"{Info.Bytes / 1048576.0:0.#} MB");
            parts.Add("colecții: " + string.Join(", ", Info.Clothes.Select(c => c.Collection).Distinct()));
            return string.Join("  ·  ", parts);
        }
    }
    private bool _enabled; public bool Enabled { get => _enabled; set { if (Set(ref _enabled, value)) OnPropertyChanged(nameof(ToggleText)); } }
    public string ToggleText => Enabled ? "Pornit" : "Oprit";
    public string NotesText => string.Join("\n", Info.Notes);
    public bool HasNotes => Info.Notes.Count > 0;
}

/// <summary>Un item (din joc sau adăugat de tine) în editorul de iteme.</summary>
public sealed class ItemRow : ObservableObject
{
    public CatalogItem Original { get; init; }   // null = item nou, făcut de tine
    public bool IsWeapon { get; init; }
    public bool Custom => Original == null;
    public bool Editable => !IsWeapon;
    public bool CanEditUse => Custom;

    private string _id; public string Id { get => _id; set { if (Set(ref _id, (value ?? "").Trim().ToLowerInvariant())) Changed(); } }
    private string _label; public string Label { get => _label; set { if (Set(ref _label, value)) Changed(); } }
    private string _desc; public string Desc { get => _desc; set { if (Set(ref _desc, value)) Changed(); } }
    private string _weight; public string Weight { get => _weight; set { if (Set(ref _weight, value)) Changed(); } }
    private string _price; public string Price { get => _price; set { if (Set(ref _price, value)) Changed(); } }
    private string _pawn; public string Pawn { get => _pawn; set { if (Set(ref _pawn, value)) Changed(); } }
    private string _rar; public string Rar { get => _rar; set { if (Set(ref _rar, value)) Changed(); } }
    private string _use; public string Use { get => _use; set { if (Set(ref _use, value)) Changed(); } }
    private string _img; public string Img { get => _img; set { if (Set(ref _img, value)) { OnPropertyChanged(nameof(Png)); Changed(); } } }
    private bool _shop; public bool Shop { get => _shop; set { if (Set(ref _shop, value)) Changed(); } }

    public string Png => CustomContent.IconPng(Img);
    public string UseText => FiveMServerViewModel.UseName(Use);
    public string Tag => IsWeapon ? "ARMĂ" : Custom ? "AL TĂU" : Modified ? "SCHIMBAT" : "DIN JOC";
    public string TagColor => IsWeapon ? "#FF8A5C" : Custom ? "#5EE38E" : Modified ? "#FFC24B" : "#A9B4C6";
    public string Detail => IsWeapon
        ? $"{Weight} kg · {(string.IsNullOrEmpty(Original?.Hash) ? "" : Original.Hash)}"
        : $"{Weight} kg · {(Num(Price) > 0 ? Num(Price).ToString("N0") + " $" : "nu se vinde")}{(Shop ? " · în magazin" : "")}{(Num(Pawn) > 0 ? " · amanet " + Num(Pawn).ToString("N0") + " $" : "")} · {UseText}";

    public bool Modified => Original != null && !IsWeapon &&
        (Label != Original.Label || (Desc ?? "") != (Original.Desc ?? "") || Dbl(Weight) != Original.Weight || Num(Price) != Original.Price ||
         (Img ?? "") != (Original.Img ?? "") || Shop != Original.Shop || Num(Pawn) != Original.Pawn);

    public static int Num(string s) => int.TryParse((s ?? "").Replace(".", "").Replace(" ", ""), out var v) ? Math.Max(0, v) : 0;
    public static double Dbl(string s) => double.TryParse((s ?? "").Replace(',', '.'), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var v) ? Math.Max(0, Math.Round(v, 2)) : 0;

    private void Changed()
    {
        OnPropertyChanged(nameof(Tag)); OnPropertyChanged(nameof(TagColor)); OnPropertyChanged(nameof(Detail)); OnPropertyChanged(nameof(UseText)); OnPropertyChanged(nameof(Modified));
        Dirty?.Invoke();
    }
    public Action Dirty { get; set; }

    public static ItemRow From(CatalogItem c, bool weapon) => new()
    {
        Original = c, IsWeapon = weapon, _id = c.Id, _label = c.Label, _desc = c.Desc, _weight = c.Weight.ToString(System.Globalization.CultureInfo.InvariantCulture),
        _price = c.Price.ToString(), _rar = c.Rar ?? "Comun", _use = c.Use, _img = c.Img, _shop = c.Shop, _pawn = c.Pawn.ToString(),
    };
}

/// <summary>O mașină din mod-uri, cu numele de spawn și ce ai marcat în /carcheck.</summary>
public sealed class CarRow
{
    public string Model { get; init; }
    public string Pack { get; init; }
    public string Mark { get; init; }    // ok / bad / null
    public string MarkText => Mark == "ok" ? "BUNĂ" : Mark == "bad" ? "STRICATĂ" : "NEVERIFICATĂ";
    public string MarkColor => Mark == "ok" ? "#5EE38E" : Mark == "bad" ? "#FF6B5A" : "#A9B4C6";
}

public sealed record UseOption(string Id, string Name);

public sealed partial class FiveMServerViewModel
{
    // ---------------- tab-uri ----------------
    private string _tab = "server";
    public string Tab { get => _tab; set { if (Set(ref _tab, value)) { foreach (var n in new[] { nameof(TabServer), nameof(TabMods), nameof(TabClothes), nameof(TabItems), nameof(TabCars), nameof(ShowServerBits) }) OnPropertyChanged(n); LoadTab(); } } }
    public bool TabServer { get => Tab == "server"; set { if (value) Tab = "server"; } }
    public bool TabMods { get => Tab == "mods"; set { if (value) Tab = "mods"; } }
    public bool TabClothes { get => Tab == "clothes"; set { if (value) Tab = "clothes"; } }
    public bool TabItems { get => Tab == "items"; set { if (value) Tab = "items"; } }
    public bool TabCars { get => Tab == "cars"; set { if (value) Tab = "cars"; } }
    public bool ShowServerBits => NotInstalled || TabServer;

    public string TTabServer => L("Server", "Server");
    public string TTabMods => L("Mod-uri", "Mods");
    public string TTabClothes => L("Haine", "Clothes");
    public string TTabItems => L("Iteme", "Items");
    public string TTabCars => L("Mașini", "Cars");

    private void InitContent()
    {
        AddClothesCommand = new AsyncRelayCommand(PickClothesAsync, () => !ModBusy && Installed);
        ToggleClothesCommand = new RelayCommand(p => { if (p is ClothPackRow r) { ModInstaller.Enable(r.Name, !r.Enabled); r.Enabled = !r.Enabled; CustomContent.RebuildClothes(); } });
        DeleteClothesCommand = new RelayCommand(p => DeleteClothes(p as ClothPackRow));
        CopyClothIdCommand = new RelayCommand(p => { if (p is ClothRow r) Copy(r.IdText); });
        NewItemCommand = new RelayCommand(NewItem, () => Installed);
        DeleteItemCommand = new RelayCommand(DeleteItem, () => SelectedItem != null && !SelectedItem.IsWeapon);
        SaveItemsCommand = new RelayCommand(() => SaveItems(false), () => Installed);
        SaveItemsRestartCommand = new AsyncRelayCommand(async () => { if (SaveItems(true)) await RestartAsync(); }, () => Installed && Running && !Busy);
        PickIconCommand = new RelayCommand(PickIcon, () => SelectedItem != null && SelectedItem.Editable);
        CopyItemIdCommand = new RelayCommand(p => { if (p is ItemRow r) Copy(r.IsWeapon ? r.Original?.Hash ?? r.Id : r.Id); });
        DownloadIconsCommand = new AsyncRelayCommand(DownloadIconsAsync, () => Installed && !Busy);
        CopyCarModelCommand = new RelayCommand(p => { if (p is CarRow r) Copy("/car " + r.Model); });
        RefreshContentCommand = new RelayCommand(() => { _itemsLoaded = false; LoadTab(); });
        QuickUrlCommand = new RelayCommand(p => { if (p is string u) ServerManager.OpenUrl(u); });
    }

    private void LoadTab()
    {
        try
        {
            if (Tab == "clothes") LoadClothes();
            else if (Tab == "items" && !_itemsLoaded) LoadItems();
            else if (Tab == "cars") LoadCars();
            else if (Tab == "mods") LoadMods();
        }
        catch (Exception ex) { ServerManager.Log("secțiune: " + ex.Message); }
    }

    private static void Copy(string text)
    {
        try { System.Windows.Clipboard.SetText(text); Toast.Show(L("Copiat: ", "Copied: ") + text, ToastKind.Info); } catch { }
    }

    // ================= HAINE =================
    public ObservableCollection<ClothPackRow> ClothPacks { get; } = new();
    public bool HasClothes => ClothPacks.Count > 0;
    private int _clothGender; public int ClothGender { get => _clothGender; set => Set(ref _clothGender, value); }
    private string _clothSearch = "";
    public string ClothSearch { get => _clothSearch; set { if (Set(ref _clothSearch, value)) LoadClothes(); } }
    public AsyncRelayCommand AddClothesCommand { get; private set; }
    public RelayCommand ToggleClothesCommand { get; private set; }
    public RelayCommand DeleteClothesCommand { get; private set; }
    public RelayCommand CopyClothIdCommand { get; private set; }

    public string TClothesTitle => L("Haine add-on", "Add-on clothing");
    public string TClothesSub => L("Trage aici haine de pe gta5-mods (.zip, .rar, .7z, dlc.rpf sau folder). Merg și mod-urile de single player care înlocuiesc haine: le fac add-on, cu colecția lor, deci nu se schimbă nimic din joc. Apar în /personaj la capătul listei, cu eticheta NOU. În joc, /haineid îți arată ID-urile hainelor de pe tine.",
        "Drop clothing from gta5-mods here (.zip, .rar, .7z, dlc.rpf or folder). Single player replacement mods work too: I turn them into add-ons with their own collection, so nothing in the game changes. They show up at the end of the lists in /personaj, tagged NEW. In game, /haineid shows the IDs of what you wear.");
    public string TClothesId => L("ID-ul unei haine = colecția + numărul ei în colecție (ex. mp_m_cs_geci #3). Nu se schimbă când adaugi alte pachete. Numele pe care i-l dai aici apare în /personaj și /haineid după repornirea serverului.",
        "A clothing ID = collection + its number in the collection (e.g. mp_m_cs_jackets #3). It doesn't change when you add other packs. The name you give it here shows in /personaj and /haineid after the server restarts.");
    public string TClothesLimit => L("Atenție: FiveM dă haine custom gratis doar pe servere de cel mult 10 locuri; peste, cere abonamentul Element Club Argentum.",
        "Note: FiveM allows custom clothing for free only on servers with up to 10 slots; above that it needs the Element Club Argentum subscription.");
    public string TClothesEmpty => L("Niciun pachet de haine încă. Pe gta5-mods caută la Player › Clothing mod-urile marcate „FiveM” sau „Add-On”.",
        "No clothing packs yet. On gta5-mods look in Player › Clothing for mods tagged \"FiveM\" or \"Add-On\".");
    public List<string> GenderOptions { get; } = new() { "Bărbați sau femei: după numele folderelor", "Toate sunt pentru bărbați", "Toate sunt pentru femei" };

    private void LoadClothes()
    {
        ClothPacks.Clear();
        var q = (ClothSearch ?? "").Trim().ToLowerInvariant();
        foreach (var m in ModInstaller.List().Where(m => m.Kind == "clothes"))
        {
            var rows = m.Clothes.Select(c => new ClothRow { Mod = m.Name, Cloth = c })
                .Where(r => q.Length == 0 || r.IdText.Contains(q) || r.SlotName.ToLowerInvariant().Contains(q) || (r.Cloth.Label ?? "").ToLowerInvariant().Contains(q) || m.Title.ToLowerInvariant().Contains(q))
                .ToList();
            if (q.Length > 0 && rows.Count == 0) continue;
            ClothPacks.Add(new ClothPackRow { Info = m, Rows = rows, Enabled = m.Enabled });
        }
        OnPropertyChanged(nameof(HasClothes));
    }

    private async Task PickClothesAsync()
    {
        var d = new Microsoft.Win32.OpenFileDialog
        {
            Multiselect = true, Title = L("Alege hainele", "Choose the clothing"),
            Filter = L("Haine GTA V", "GTA V clothing") + "|*.zip;*.rar;*.7z;*.oiv;*.rpf;*.ydd;*.ytd|" + L("Toate fișierele", "All files") + "|*.*",
        };
        if (d.ShowDialog() == true) await InstallClothesAsync(d.FileNames);
    }

    public async Task InstallClothesAsync(string[] paths)
    {
        if (paths == null || paths.Length == 0 || ModBusy) return;
        if (!Installed) { Toast.Show(L("Creează întâi serverul.", "Create the server first."), ToastKind.Warning); return; }
        ModBusy = true;
        var gender = ClothGender == 1 ? "m" : ClothGender == 2 ? "f" : null;
        var msgs = new List<string>();
        bool allOk = true;
        try
        {
            foreach (var p in paths)
            {
                var r = await Task.Run(() => ClothesInstaller.Install(p, gender, s => System.Windows.Application.Current?.Dispatcher.InvokeAsync(() => ClothStatus = s)));
                allOk &= r.Ok;
                msgs.Add((r.Ok ? "✓ " : "✕ ") + r.Message);
            }
        }
        finally { ModBusy = false; }
        ClothStatus = string.Join("\n", msgs);
        LoadClothes();
        Toast.Show(allOk ? L("Hainele au fost adăugate. Repornește serverul ca să apară.", "Clothing added. Restart the server for it to show up.") : L("Unele haine nu s-au putut adăuga. Vezi detaliile.", "Some clothing couldn't be added. See details."), allOk ? ToastKind.Success : ToastKind.Warning);
    }
    private string _clothStatus = ""; public string ClothStatus { get => _clothStatus; set => Set(ref _clothStatus, value); }

    private void DeleteClothes(ClothPackRow r)
    {
        if (r == null) return;
        if (System.Windows.MessageBox.Show(L($"Ștergi pachetul de haine „{r.Title}”? Cine le poartă rămâne cu haina de bază.", $"Delete the clothing pack \"{r.Title}\"?"),
                "CONSTA Optimise", System.Windows.MessageBoxButton.YesNo, System.Windows.MessageBoxImage.Question) != System.Windows.MessageBoxResult.Yes) return;
        try { ModInstaller.Delete(r.Name); CustomContent.RebuildClothes(); LoadClothes(); }
        catch (Exception ex) { Toast.Show(ex.Message, ToastKind.Error); }
    }

    // ================= ITEME =================
    private readonly List<ItemRow> _allItems = new();
    private bool _itemsLoaded;
    public ObservableCollection<ItemRow> Items { get; } = new();
    private ItemRow _selectedItem;
    public ItemRow SelectedItem { get => _selectedItem; set { if (Set(ref _selectedItem, value)) { OnPropertyChanged(nameof(HasSelectedItem)); Requery(); } } }
    public bool HasSelectedItem => SelectedItem != null;
    private string _itemSearch = ""; public string ItemSearch { get => _itemSearch; set { if (Set(ref _itemSearch, value)) FilterItems(); } }
    private int _itemFilter; public int ItemFilter { get => _itemFilter; set { if (Set(ref _itemFilter, value)) FilterItems(); } }
    public List<string> ItemFilters { get; } = new() { "Toate", "Adăugate sau schimbate de mine", "Doar iteme", "Doar arme" };
    private bool _itemsDirty; public bool ItemsDirty { get => _itemsDirty; set => Set(ref _itemsDirty, value); }
    public bool IconsMissing => !CustomContent.IconsReady;
    public string ItemsSummary => $"{_allItems.Count(i => !i.IsWeapon)} iteme · {_allItems.Count(i => i.IsWeapon)} arme · {_allItems.Count(i => i.Custom)} adăugate de tine · {_allItems.Count(i => i.Modified)} schimbate";

    public static List<UseOption> UseOptions { get; } = new()
    {
        new("none", "Nu face nimic (doar se ține / se dă)"), new("snack", "Mâncare: +40 viață"), new("heal", "Trusă: viața plină"),
        new("armor", "Armură plină"), new("speed", "Energizant: alergi mai repede 90 s"), new("repair", "Repară mașina în care ești"),
        new("parachute", "Primești o parașută"), new("fireworks", "Artificii"), new("pawn", "Se vinde la amanet"),
    };
    public static string UseName(string id) => UseOptions.FirstOrDefault(u => u.Id == id)?.Name ?? id switch
    {
        "material" => "Material de crafting", "ammo" => "Gloanțe", "crate" => "Cutie specială", "box" => "Cutie misterioasă", "boost" => "Booster XP",
        "drug" => "Drog (se vinde la NPC)", "drugraw" => "Drog crud (se procesează)", "seed" => "Se plantează", "dirty" => "Bani murdari", "chest" => "Cufăr",
        "tool" => "Unealtă", "plate" => "Plăcuță", "wallet" => "Portofel", "tpticket" => "Bilet de teleport", "nitro" => "Nitro", null => "", _ => id,
    };
    public List<UseOption> UseList => UseOptions;
    public List<string> Rarities { get; } = new() { "Comun", "Rar", "Epic", "Legendar" };

    public RelayCommand NewItemCommand { get; private set; }
    public RelayCommand DeleteItemCommand { get; private set; }
    public RelayCommand SaveItemsCommand { get; private set; }
    public AsyncRelayCommand SaveItemsRestartCommand { get; private set; }
    public RelayCommand PickIconCommand { get; private set; }
    public RelayCommand CopyItemIdCommand { get; private set; }
    public AsyncRelayCommand DownloadIconsCommand { get; private set; }
    public RelayCommand RefreshContentCommand { get; private set; }
    public RelayCommand QuickUrlCommand { get; private set; }

    public string TItemsTitle => L("Iteme și arme", "Items and weapons");
    public string TItemsSub => L("Toate itemele de pe server, cu ID-ul lor (pentru /give, crafting, cutii). Le poți schimba numele, prețul, greutatea și poza, sau poți face iteme noi. Se aplică după repornirea serverului.",
        "Every item on the server with its ID (for /give, crafting, crates). Change their name, price, weight and picture, or make new items. Applies after the server restarts.");
    public string TIconsMissing => L("Iconițele foto nu sunt descărcate încă (~110 MB, o singură dată). Fără ele, itemele au desenele simple.", "The photo icons aren't downloaded yet (~110 MB, once). Without them items use the simple drawings.");

    private void LoadItems()
    {
        _allItems.Clear();
        var cat = CustomContent.LoadCatalog();
        var edits = CustomContent.LoadItems();
        foreach (var c in cat.Items)
        {
            var r = ItemRow.From(c, false);
            if (edits.TryGetValue(c.Id, out var e) && !e.Custom)
            {
                if (e.Label != null) r.Label = e.Label;
                if (e.Desc != null) r.Desc = e.Desc;
                if (e.Weight != null) r.Weight = e.Weight.Value.ToString(System.Globalization.CultureInfo.InvariantCulture);
                if (e.Price != null) r.Price = e.Price.Value.ToString();
                if (e.Img != null) r.Img = e.Img;
                if (e.Shop) r.Shop = true;
                if (e.Pawn != null) r.Pawn = e.Pawn.Value.ToString();
            }
            _allItems.Add(r);
        }
        foreach (var (id, e) in edits.Where(kv => kv.Value.Custom && cat.Items.All(c => c.Id != kv.Key)))
            _allItems.Add(new ItemRow
            {
                Id = id, Label = e.Label ?? id, Desc = e.Desc ?? "", Weight = (e.Weight ?? 0.5).ToString(System.Globalization.CultureInfo.InvariantCulture),
                Price = (e.Price ?? 0).ToString(), Rar = e.Rar ?? "Comun", Use = e.Use ?? "none", Img = e.Img, Shop = e.Shop, Pawn = (e.Pawn ?? 0).ToString(),
            });
        foreach (var w in cat.Weapons) _allItems.Add(ItemRow.From(w, true));
        foreach (var r in _allItems) r.Dirty = () => { ItemsDirty = true; OnPropertyChanged(nameof(ItemsSummary)); };
        _itemsLoaded = true;
        ItemsDirty = false;
        OnPropertyChanged(nameof(IconsMissing));
        if (cat.Items.Count == 0) Toast.Show(L("Pornește serverul o dată ca să apară lista de iteme.", "Start the server once to see the item list."), ToastKind.Info);
        FilterItems();
    }

    private void FilterItems()
    {
        var q = (ItemSearch ?? "").Trim().ToLowerInvariant();
        var keep = SelectedItem;
        Items.Clear();
        foreach (var r in _allItems.OrderBy(r => r.IsWeapon).ThenByDescending(r => r.Custom).ThenBy(r => r.Label, StringComparer.CurrentCultureIgnoreCase))
        {
            if (ItemFilter == 1 && !(r.Custom || r.Modified)) continue;
            if (ItemFilter == 2 && r.IsWeapon) continue;
            if (ItemFilter == 3 && !r.IsWeapon) continue;
            if (q.Length > 0 && !(r.Id ?? "").Contains(q) && !(r.Label ?? "").ToLowerInvariant().Contains(q)) continue;
            Items.Add(r);
        }
        SelectedItem = keep != null && Items.Contains(keep) ? keep : null;
        OnPropertyChanged(nameof(ItemsSummary));
    }

    private void NewItem()
    {
        if (!_itemsLoaded) LoadItems();
        var id = "item_nou"; int i = 2;
        while (_allItems.Any(r => r.Id == id)) id = "item_nou_" + i++;
        var r = new ItemRow { Id = id, Label = "Item nou", Desc = "", Weight = "0.5", Price = "0", Rar = "Comun", Use = "none", Pawn = "0" };
        r.Dirty = () => { ItemsDirty = true; OnPropertyChanged(nameof(ItemsSummary)); };
        _allItems.Add(r);
        ItemSearch = ""; ItemFilter = 0;
        FilterItems();
        SelectedItem = r;
        ItemsDirty = true;
    }

    private void DeleteItem()
    {
        var r = SelectedItem;
        if (r == null) return;
        if (r.Custom)
        {
            if (System.Windows.MessageBox.Show(L($"Ștergi itemul „{r.Label}” ({r.Id})? Cine îl are în inventar îl pierde la repornire.", $"Delete the item \"{r.Label}\"?"),
                    "CONSTA Optimise", System.Windows.MessageBoxButton.YesNo, System.Windows.MessageBoxImage.Question) != System.Windows.MessageBoxResult.Yes) return;
            _allItems.Remove(r);
        }
        else
        {
            // item din joc: îl readucem cum era
            var o = r.Original;
            r.Label = o.Label; r.Desc = o.Desc; r.Weight = o.Weight.ToString(System.Globalization.CultureInfo.InvariantCulture); r.Price = o.Price.ToString();
            r.Img = o.Img; r.Shop = o.Shop; r.Pawn = o.Pawn.ToString();
        }
        ItemsDirty = true;
        FilterItems();
    }

    /// <summary>Scrie items.json. Întoarce false dacă ceva nu e în regulă (ID greșit / dublat).</summary>
    private bool SaveItems(bool quiet)
    {
        if (!_itemsLoaded) return true;
        var dict = new Dictionary<string, ItemEdit>();
        foreach (var r in _allItems.Where(r => !r.IsWeapon))
        {
            if (r.Custom)
            {
                if (!Regex.IsMatch(r.Id ?? "", "^[a-z][a-z0-9_]{1,39}$")) { Toast.Show(L($"ID-ul „{r.Id}” nu e bun: doar litere mici, cifre și _ (ex. sticla_apa).", $"ID \"{r.Id}\" is not valid."), ToastKind.Warning); SelectedItem = r; return false; }
                if (_allItems.Count(x => x.Id == r.Id) > 1) { Toast.Show(L($"Există deja un item cu ID-ul „{r.Id}”.", $"An item with ID \"{r.Id}\" already exists."), ToastKind.Warning); SelectedItem = r; return false; }
                dict[r.Id] = new ItemEdit
                {
                    Custom = true, Label = string.IsNullOrWhiteSpace(r.Label) ? r.Id : r.Label.Trim(), Desc = r.Desc ?? "", Weight = ItemRow.Dbl(r.Weight), Price = ItemRow.Num(r.Price),
                    Rar = r.Rar ?? "Comun", Use = r.Use ?? "none", Img = r.Img, Shop = r.Shop && ItemRow.Num(r.Price) > 0, Pawn = ItemRow.Num(r.Pawn) > 0 ? ItemRow.Num(r.Pawn) : null,
                };
            }
            else if (r.Modified)
            {
                var o = r.Original;
                dict[r.Id] = new ItemEdit
                {
                    Label = r.Label != o.Label ? r.Label : null, Desc = (r.Desc ?? "") != (o.Desc ?? "") ? r.Desc : null,
                    Weight = ItemRow.Dbl(r.Weight) != o.Weight ? ItemRow.Dbl(r.Weight) : null, Price = ItemRow.Num(r.Price) != o.Price ? ItemRow.Num(r.Price) : null,
                    Img = (r.Img ?? "") != (o.Img ?? "") ? r.Img : null, Shop = r.Shop && !o.Shop, Pawn = ItemRow.Num(r.Pawn) != o.Pawn ? ItemRow.Num(r.Pawn) : null,
                };
            }
        }
        try
        {
            CustomContent.SaveItems(dict);
            ItemsDirty = false;
            if (!quiet) Toast.Show(Running ? L("Salvat. Repornește serverul ca să intre schimbările.", "Saved. Restart the server to apply.") : L("Salvat. Intră la următoarea pornire a serverului.", "Saved. Applies on the next server start."), ToastKind.Success);
            return true;
        }
        catch (Exception ex) { Toast.Show(ex.Message, ToastKind.Error); return false; }
    }

    private void PickIcon()
    {
        if (SelectedItem == null) return;
        if (!CustomContent.IconsReady) { Toast.Show(TIconsMissing, ToastKind.Info); return; }
        var w = new Views.IconPickerWindow(CustomContent.LoadIcons(), SelectedItem.Img, SelectedItem.Label) { Owner = System.Windows.Application.Current.MainWindow };
        if (w.ShowDialog() == true) SelectedItem.Img = w.Result;
    }

    private async Task DownloadIconsAsync()
    {
        Busy = true;
        try
        {
            var warn = await Task.Run(() => ServerManager.EnsureModsAsync());
            Toast.Show(warn ?? L("Iconițele sunt gata.", "Icons are ready."), warn == null ? ToastKind.Success : ToastKind.Warning);
        }
        finally { Busy = false; }
        OnPropertyChanged(nameof(IconsMissing));
        _itemsLoaded = false; LoadItems();
    }

    // ================= MAȘINI =================
    public ObservableCollection<CarRow> Cars { get; } = new();
    private string _carSearch = ""; public string CarSearch { get => _carSearch; set { if (Set(ref _carSearch, value)) LoadCars(); } }
    private string _carsSummary = ""; public string CarsSummary { get => _carsSummary; set => Set(ref _carsSummary, value); }
    public RelayCommand CopyCarModelCommand { get; private set; }
    public string TCarsTitle => L("Mașinile din mod-uri", "Cars from mods");
    public string TCarsSub => L("Numele de spawn al fiecărei mașini adăugate (click = copiază /car nume). Marcajul vine din /carcheck din joc (admin): 1 = bună, 2 = stricată.",
        "The spawn name of every added car (click = copy /car name). The mark comes from /carcheck in game (admin): 1 = good, 2 = broken.");

    private void LoadCars()
    {
        Cars.Clear();
        var marks = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        try
        {
            var f = Path.Combine(ServerManager.Resources, "[consta]", "consta_rpg", "carcheck.json");
            if (File.Exists(f))
            {
                using var doc = JsonDocument.Parse(File.ReadAllText(f));
                foreach (var p in doc.RootElement.EnumerateObject())
                    if (p.Value.ValueKind == JsonValueKind.Object && p.Value.TryGetProperty("mark", out var m)) marks[p.Name] = m.GetString();
            }
        }
        catch { }
        var q = (CarSearch ?? "").Trim().ToLowerInvariant();
        var all = new List<CarRow>();
        foreach (var m in ModInstaller.List().Where(m => m.Kind == "vehicle"))
            foreach (var model in m.Models.Distinct(StringComparer.OrdinalIgnoreCase))
                all.Add(new CarRow { Model = model, Pack = m.Title, Mark = marks.TryGetValue(model, out var k) ? k : null });
        foreach (var c in all.Where(c => q.Length == 0 || c.Model.ToLowerInvariant().Contains(q) || c.Pack.ToLowerInvariant().Contains(q)).OrderBy(c => c.Mark == "bad" ? 0 : c.Mark == null ? 1 : 2).ThenBy(c => c.Model))
            Cars.Add(c);
        CarsSummary = $"{all.Count} mașini · {all.Count(c => c.Mark == "ok")} bune · {all.Count(c => c.Mark == "bad")} stricate · {all.Count(c => c.Mark == null)} neverificate";
    }
}
