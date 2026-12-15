using System.IO;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Text.Json.Nodes;
using System.Windows;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

namespace ConstaOptimise.ClothStudio;

/// <summary>
/// Găzduiește editorul web (React + three.js) într-un WebView2.
/// - https://cloth.consta/ = fișierele editorului, din folderul ClothStudio de lângă aplicație
/// - https://gta.consta/   = API-ul local: lista hainelor, modele, texturi (citite din GTA V)
/// - mesaje JSON = dialogurile de fișiere, exportul și autosave-ul
/// </summary>
public static class ClothStudioHost
{
    public const string AppHost = "cloth.consta";
    public const string ApiHost = "gta.consta";
    private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

    public static string WebRoot => Path.Combine(AppContext.BaseDirectory, "ClothStudio");

    public static async Task InitAsync(WebView2 web)
    {
        var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(GtaWardrobe.CacheDir, "WebView2"));
        await web.EnsureCoreWebView2Async(env);
        var core = web.CoreWebView2;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.AreDefaultContextMenusEnabled = false;
        core.Settings.IsZoomControlEnabled = false;
        core.SetVirtualHostNameToFolderMapping(AppHost, WebRoot, CoreWebView2HostResourceAccessKind.Deny);
        core.AddWebResourceRequestedFilter($"https://{ApiHost}/*", CoreWebView2WebResourceContext.All);
        core.WebResourceRequested += (s, e) => OnApi(core, e);
        core.WebMessageReceived += (s, e) => OnMessage(core, e);
        // linkurile externe se deschid în browser, nu în aplicație
        core.NewWindowRequested += (s, e) =>
        {
            e.Handled = true;
            if (e.Uri.StartsWith("https://") && !e.Uri.Contains(AppHost)) System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(e.Uri) { UseShellExecute = true });
        };
        core.NavigationStarting += (s, e) => { if (!e.Uri.StartsWith($"https://{AppHost}/")) e.Cancel = true; };
        _ = GtaWardrobe.EnsureLoadedAsync();
        core.Navigate($"https://{AppHost}/index.html");
    }

    // ---------------- API-ul pentru haine ----------------

    private static void OnApi(CoreWebView2 core, CoreWebView2WebResourceRequestedEventArgs e)
    {
        var deferral = e.GetDeferral();
        var uri = new Uri(e.Request.Uri);
        var q = System.Web.HttpUtility.ParseQueryString(uri.Query);
        Task.Run(async () =>
        {
            await GtaWardrobe.WaitLoadedAsync(uri.AbsolutePath);
            int status = 200; string type = "application/json"; byte[] body; bool cache = false;
            try
            {
                switch (uri.AbsolutePath)
                {
                    case "/status":
                        body = JsonSerializer.SerializeToUtf8Bytes(new { state = GtaWardrobe.State, message = GtaWardrobe.Message, count = GtaWardrobe.Garments.Count, gamePath = GtaWardrobe.GamePath, checking = GtaWardrobe.Checking, checkDone = GtaWardrobe.CheckDone, checkTotal = GtaWardrobe.CheckTotal, broken = GtaWardrobe.BrokenCount }, Json);
                        break;
                    case "/list":
                        body = JsonSerializer.SerializeToUtf8Bytes(GtaWardrobe.Garments, Json);
                        break;
                    case "/mesh":
                        body = GtaWardrobe.Extracted("mesh", q["id"], q["id"], () => GtaWardrobe.Mesh(q["id"])); type = "application/octet-stream"; cache = true;
                        break;
                    case "/tex":
                    {
                        var tmax = int.TryParse(q["max"], out var mx) ? mx : 2048;
                        var tv = q["v"] ?? "a";
                        body = GtaWardrobe.Extracted("tex", q["id"], $"{q["id"]}|{tv}|{tmax}", () => { var (w, h, px) = GtaWardrobe.Texture(q["id"], tv, tmax); return GtaWardrobe.Png(w, h, px); });
                        type = "image/png"; cache = true;
                    }
                        break;
                    case "/nrm":
                    {
                        var nmax = int.TryParse(q["max"], out var nmx) ? nmx : 2048;
                        // „n-are normal map” se ține minte și el (fișier gol)
                        body = GtaWardrobe.Extracted("nrm", q["id"], $"{q["id"]}|{nmax}", () => { var nm = GtaWardrobe.NormalMap(q["id"], nmax); return nm == null ? Array.Empty<byte>() : GtaWardrobe.Png(nm.Value.w, nm.Value.h, nm.Value.rgba); });
                        if (body.Length == 0) throw new FileNotFoundException("haina n-are normal map");
                        type = "image/png"; cache = true;
                        break;
                    }
                    case "/thumb3d":
                        body = GtaWardrobe.Thumb3d(q["id"]) ?? throw new FileNotFoundException("încă nu e făcută");
                        type = "image/webp"; cache = true;
                        break;
                    case "/thumb":
                        body = GtaWardrobe.Thumb(q["id"]); type = "image/png"; cache = true;
                        break;
                    default:
                        status = 404; body = Encoding.UTF8.GetBytes("{\"error\":\"not found\"}");
                        break;
                }
            }
            catch (Exception ex)
            {
                status = ex is FileNotFoundException ? 404 : 500;
                body = JsonSerializer.SerializeToUtf8Bytes(new { error = ex.Message }, Json);
                type = "application/json";
            }
            // răspunsul se creează pe firul interfeței (cerința WebView2)
            Application.Current.Dispatcher.InvokeAsync(() =>
            {
                try
                {
                    var headers = $"Content-Type: {type}\nAccess-Control-Allow-Origin: https://{AppHost}" + (cache ? "\nCache-Control: max-age=86400" : "\nCache-Control: no-store");
                    e.Response = core.Environment.CreateWebResourceResponse(new MemoryStream(body), status, status == 200 ? "OK" : "Error", headers);
                }
                finally { deferral.Complete(); }
            });
        });
    }

    // ---------------- mesaje: fișiere, export, autosave ----------------

    /// <summary>Salvările din Cloth Studio: Documente\CONSTA Cloth Studio\Salvări (proiect + previzualizare 3D).</summary>
    private static string SavesDir => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "CONSTA Cloth Studio", "Salvări");

    private static string SafeSaveId(string id)
    {
        if (string.IsNullOrWhiteSpace(id)) return null;
        return Regex.IsMatch(id, @"^[A-Za-z0-9_\-]{1,80}$") ? id : null;
    }

    /// <summary>Înainte să suprascriem o salvare, cea veche intră în Versiuni\&lt;id&gt; (ultimele 30), cu o copertă mică.</summary>
    private static void KeepVersion(string id)
    {
        try
        {
            var cur = Path.Combine(SavesDir, id + ".cstudio");
            if (!File.Exists(cur)) return;
            var dir = Path.Combine(SavesDir, "Versiuni", id);
            Directory.CreateDirectory(dir);
            var ver = File.GetLastWriteTime(cur).ToString("yyyyMMdd-HHmmss");
            File.Copy(cur, Path.Combine(dir, ver + ".cstudio"), true);
            var pf = Path.Combine(SavesDir, id + ".preview.json");
            if (File.Exists(pf))
            {
                var p = JsonNode.Parse(File.ReadAllText(pf));
                var meta = new JsonObject { ["name"] = p?["name"]?.GetValue<string>(), ["cover"] = p?["frames"]?.AsArray().FirstOrDefault()?.GetValue<string>() };
                File.WriteAllText(Path.Combine(dir, ver + ".json"), meta.ToJsonString(), new UTF8Encoding(false));
            }
            foreach (var old in new DirectoryInfo(dir).GetFiles("*.cstudio").OrderByDescending(f => f.Name).Skip(30))
            {
                old.Delete();
                var m = Path.ChangeExtension(old.FullName, ".json");
                if (File.Exists(m)) File.Delete(m);
            }
        }
        catch (Exception ex) { GtaWardrobe.Log("Versiune salvare: " + ex.Message); }
    }

    private static object SavesList()
    {
        if (!Directory.Exists(SavesDir)) return Array.Empty<object>();
        var list = new List<object>();
        foreach (var f in new DirectoryInfo(SavesDir).GetFiles("*.cstudio").OrderByDescending(x => x.LastWriteTimeUtc))
        {
            var id = Path.GetFileNameWithoutExtension(f.Name);
            if (SafeSaveId(id) == null) continue;
            JsonNode meta = null;
            try
            {
                var pf = Path.Combine(SavesDir, id + ".preview.json");
                if (File.Exists(pf))
                {
                    var p = JsonNode.Parse(File.ReadAllText(pf));
                    meta = new JsonObject
                    {
                        ["name"] = p?["name"]?.GetValue<string>(),
                        ["pieces"] = p?["pieces"]?.DeepClone(),
                        ["cover"] = p?["frames"]?.AsArray().FirstOrDefault()?.GetValue<string>(),
                    };
                }
            }
            catch { }
            list.Add(new { id, size = f.Length, mtime = new DateTimeOffset(f.LastWriteTimeUtc).ToUnixTimeMilliseconds(), meta });
        }
        return list;
    }

    private static string AutosavePath => Path.Combine(GtaWardrobe.CacheDir, "autosave.cstudio");

    private static void OnMessage(CoreWebView2 core, CoreWebView2WebMessageReceivedEventArgs e)
    {
        JsonNode msg;
        try { msg = JsonNode.Parse(e.WebMessageAsJson); } catch { return; }
        var id = msg?["id"]?.GetValue<int>() ?? 0;
        var method = msg?["method"]?.GetValue<string>();
        var args = msg?["args"] as JsonObject ?? new JsonObject();
        object result = null; string error = null;
        try { result = Handle(method, args); }
        catch (Exception ex) { error = ex.Message; }
        core.PostWebMessageAsJson(JsonSerializer.Serialize(new { id, result, error }, Json));
    }

    /// <summary>
    /// Pachetul FiveM pentru tot outfit-ul.
    /// Hainele din joc: resursă „replace” (stream/ cu .ytd-ul nou peste varianta aleasă) + fxmanifest.lua.
    /// Hainele importate (mod-uri): copiem pachetul original întreg (.ydd, .yld cu fizica, .ymt, .meta, fxmanifest)
    /// și înlocuim doar .ytd-ul variantei, ca bandana să fluture în joc exact ca înainte.
    /// </summary>
    private static object ExportFivem(JsonNode a, Window owner)
    {
        // „Trimite pe serverul de test”: direct în resources/[cstudio] al serverului local, fără să întrebăm unde
        bool toTest = a["test"]?.GetValue<bool>() == true;
        string baseDir;
        if (toTest)
        {
            baseDir = TestServer.PacksDir;
            Directory.CreateDirectory(baseDir);
        }
        else
        {
            var dlg = new Microsoft.Win32.OpenFolderDialog { Title = "Alege folderul resources al serverului (sau orice folder)" };
            if (dlg.ShowDialog(owner) != true) return null;
            baseDir = dlg.FolderName;
        }
        var name = Regex.Replace((a["name"]?.GetValue<string>() ?? "consta_outfit").ToLowerInvariant(), "[^a-z0-9_]+", "_").Trim('_');
        if (name.Length == 0) name = "consta_outfit";
        if (toTest) name = "cs_" + name;
        var root = Path.GetFullPath(Path.Combine(baseDir, name));
        var resources = new List<string>();
        var written = new List<string>();
        var gameStream = Path.Combine(root, "stream");
        bool anyGame = false;
        foreach (var p in a["pieces"].AsArray())
        {
            var id = p["id"].GetValue<string>();
            var variant = p["variant"]?.GetValue<string>() ?? "a";
            var dds = Convert.FromBase64String(p["dds"].GetValue<string>());
            var (file, data) = GtaWardrobe.BuildYtd(id, variant, dds);
            var importRoot = GtaWardrobe.ImportRoot(id);
            if (importRoot != null && GtaWardrobe.IsReplacementMod(id))
            {
                // mod de înlocuire: intră în resursa principală, ca o haină din joc (modelul + toate texturile lui, cea editată nouă)
                anyGame = true;
                Directory.CreateDirectory(gameStream);
                var stem = System.Text.RegularExpressions.Regex.Match(Path.GetFileName(file), @"(?:\^)?([a-z]+)_diff_(\d{3})_", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
                foreach (var f in Directory.EnumerateFiles(importRoot, "*.*", SearchOption.AllDirectories))
                {
                    var fn = Path.GetFileName(f).ToLowerInvariant();
                    if (!stem.Success || !(fn.StartsWith($"{stem.Groups[1].Value.ToLowerInvariant()}_{stem.Groups[2].Value}_") || fn.StartsWith($"{stem.Groups[1].Value.ToLowerInvariant()}_diff_{stem.Groups[2].Value}_"))) continue;
                    var t0 = Path.Combine(gameStream, GtaWardrobe.ReplacementStreamName(f));
                    if (!File.Exists(t0)) File.Copy(f, t0);
                }
                var tr = Path.Combine(gameStream, file);
                File.WriteAllBytes(tr, data);
                written.Add(tr);
                continue;
            }
            var escrowRes = importRoot != null && GtaWardrobe.IsProtected(id) ? GtaWardrobe.ResourceDir(id) : null;
            if (escrowRes != null)
            {
                // mod cumpărat (Asset Escrow): copia resursei cu ACELAȘI nume și cu .fxap, doar texturile noastre înlocuite
                var destName = Path.GetFileName(escrowRes.TrimEnd('\\', '/'));
                var dest = Path.Combine(baseDir, destName);
                if (!resources.Contains(destName)) resources.Add(destName);
                foreach (var f in Directory.EnumerateFiles(escrowRes, "*", SearchOption.AllDirectories))
                {
                    var t = Path.Combine(dest, Path.GetRelativePath(escrowRes, f));
                    Directory.CreateDirectory(Path.GetDirectoryName(t));
                    if (!File.Exists(t)) File.Copy(f, t);
                }
                var orig = GtaWardrobe.ImportTexturePath(id, variant);
                var target = Path.Combine(dest, Path.GetRelativePath(escrowRes, orig));
                File.WriteAllBytes(target, data);
                written.Add(target);
            }
            else if (importRoot != null)
            {
                // copia pachetului importat, ca resursă separată lângă cea principală
                var destName = Path.GetFileName(importRoot.TrimEnd('\\', '/')) + "_" + name;
                var dest = Path.Combine(baseDir, destName);
                if (!resources.Contains(destName)) resources.Add(destName);
                foreach (var f in Directory.EnumerateFiles(importRoot, "*", SearchOption.AllDirectories))
                {
                    var rel = Path.GetRelativePath(importRoot, f);
                    var t = Path.Combine(dest, rel);
                    Directory.CreateDirectory(Path.GetDirectoryName(t));
                    if (!File.Exists(t)) File.Copy(f, t);
                }
                var orig = GtaWardrobe.ImportTexturePath(id, variant);
                var target = Path.Combine(dest, Path.GetRelativePath(importRoot, orig));
                File.WriteAllBytes(target, data);
                written.Add(target);
            }
            else
            {
                anyGame = true;
                Directory.CreateDirectory(gameStream);
                var t = Path.Combine(gameStream, file);
                File.WriteAllBytes(t, data);
                written.Add(t);
            }
        }
        if (anyGame)
        {
            File.WriteAllText(Path.Combine(root, "fxmanifest.lua"),
                "fx_version 'cerulean'\r\ngame 'gta5'\r\n\r\nauthor 'CONSTA Cloth Studio'\r\ndescription '" + name + "'\r\n\r\n-- texturile din stream/ înlocuiesc variantele alese ale hainelor originale\r\n",
                new UTF8Encoding(false));
            if (a["readme"] != null) File.WriteAllText(Path.Combine(root, "CITESTE.txt"), a["readme"].GetValue<string>(), new UTF8Encoding(false));
        }
        if (anyGame) resources.Insert(0, name);
        GtaWardrobe.Log($"Export FiveM: {written.Count} texturi în {baseDir}");
        if (toTest)
        {
            bool live = false;
            foreach (var r in resources) live |= TestServer.RegisterPack(r);
            return new { folder = baseDir, files = written.Count, restarted = live, resources };
        }
        System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(baseDir) { UseShellExecute = true });
        return new { folder = baseDir, files = written.Count };
    }

    private static string Filter(JsonNode filters)
    {
        var parts = new List<string>();
        foreach (var f in filters?.AsArray() ?? new JsonArray())
        {
            var exts = string.Join(";", f["extensions"].AsArray().Select(x => "*." + x.GetValue<string>()));
            parts.Add($"{f["name"].GetValue<string>()} ({exts})|{exts}");
        }
        return string.Join("|", parts);
    }

    private static object Handle(string method, JsonObject a)
    {
        var owner = Application.Current.MainWindow;
        switch (method)
        {
            case "saveFile":
            {
                var dlg = new Microsoft.Win32.SaveFileDialog { FileName = a["defaultPath"]?.GetValue<string>(), Filter = Filter(a["filters"]) };
                if (dlg.ShowDialog(owner) != true) return null;
                File.WriteAllBytes(dlg.FileName, Convert.FromBase64String(a["data"].GetValue<string>()));
                return dlg.FileName;
            }
            case "openFile":
            {
                var dlg = new Microsoft.Win32.OpenFileDialog { Filter = Filter(a["filters"]) };
                if (dlg.ShowDialog(owner) != true) return null;
                var bytes = File.ReadAllBytes(dlg.FileName);
                if (dlg.FileName.EndsWith(".cstudio", StringComparison.OrdinalIgnoreCase) && bytes.Length > 20_000_000) bytes = PruneProject(bytes);
                return new { path = dlg.FileName, name = Path.GetFileName(dlg.FileName), data = Convert.ToBase64String(bytes) };
            }
            case "exportFiles":
            {
                var dlg = new Microsoft.Win32.OpenFolderDialog { Title = "Alege folderul pentru export" };
                if (dlg.ShowDialog(owner) != true) return null;
                var root = Path.GetFullPath(dlg.FolderName);
                foreach (var f in a["files"].AsArray())
                {
                    var target = Path.GetFullPath(Path.Combine(root, f["path"].GetValue<string>()));
                    if (!target.StartsWith(root + Path.DirectorySeparatorChar)) throw new InvalidOperationException("Cale invalidă");
                    Directory.CreateDirectory(Path.GetDirectoryName(target));
                    if (f["text"] != null) File.WriteAllText(target, f["text"].GetValue<string>(), new UTF8Encoding(false));
                    else File.WriteAllBytes(target, Convert.FromBase64String(f["data"].GetValue<string>()));
                }
                System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(root) { UseShellExecute = true });
                return root;
            }
            case "exportFivem":
                return ExportFivem(a, owner);
            case "saveThumb3d":
            {
                var url = a["data"].GetValue<string>();
                GtaWardrobe.SaveThumb3d(a["id"].GetValue<string>(), Convert.FromBase64String(url[(url.IndexOf(',') + 1)..]));
                return true;
            }
            case "importFolder":
            {
                var dlg = new Microsoft.Win32.OpenFolderDialog { Title = "Alege folderul cu hainele descărcate (.ydd / .ytd)" };
                if (dlg.ShowDialog(owner) != true) return null;
                var addedCount = GtaWardrobe.ImportFolder(dlg.FolderName);
                // serverul de test merge: punem mod-ul nou pe el imediat (FiveM îl descarcă la următoarea intrare)
                try { if (TestServer.IsRunning()) TestServer.Preview.SyncMods(live: true); } catch (Exception ex) { GtaWardrobe.Log("mod pe server: " + ex.Message); }
                return new { added = addedCount, folder = dlg.FolderName };
            }
            case "exitStudio":
                // butonul „Ieși” din editor: închidem pagina și eliberăm tot (după ce răspundem editorului)
                System.Windows.Application.Current?.Dispatcher.BeginInvoke(new Action(() =>
                {
                    if (System.Windows.Application.Current?.MainWindow?.DataContext is ViewModels.MainViewModel m) m.CloseClothStudio();
                }), System.Windows.Threading.DispatcherPriority.Background);
                return true;
            case "log":
                GtaWardrobe.Log("editor: " + a["text"]?.GetValue<string>());
                return true;
            // ---- serverul FiveM de test + proba live ----
            case "testServerStatus":
                return TestServer.Status();
            case "testServerInstall":
                TestServer.BeginInstall(a["key"]?.GetValue<string>());
                return TestServer.Status();
            case "testServerSetKey":
                TestServer.SetKey(a["key"]?.GetValue<string>());
                return TestServer.Status();
            case "testServerVmenu":
                TestServer.BeginVMenu();
                return TestServer.Status();
            case "testServerStart":
                TestServer.Start();
                return TestServer.Status();
            case "testServerStop":
                _ = Task.Run(() => TestServer.StopAsync());
                return true;
            case "testServerConnect":
                TestServer.Connect();
                return true;
            case "testServerFolder":
                TestServer.OpenFolder();
                return true;
            case "previewStart":
                TestServer.RefreshResource();
                TestServer.Preview.Start();
                return TestServer.Status();
            case "previewSize":
                TestServer.Preview.SetSize(a["size"]?.GetValue<int>() ?? 2048);
                return TestServer.Status();
            case "previewLook":
                TestServer.Preview.SetLook(a["look"]?.GetValue<string>());
                return TestServer.Status();
            case "previewStop":
                TestServer.Preview.Stop();
                return true;
            case "previewPush":
            {
                var list = a["pieces"]!.AsArray().Select(p => (
                    p!["id"]!.GetValue<string>(),
                    p["variant"]?.GetValue<string>() ?? "a",
                    p["name"]?.GetValue<string>() ?? "",
                    Convert.FromBase64String(p["png"]!.GetValue<string>()))).ToList();
                return new { ok = TestServer.Preview.Push(list, a["all"]?.GetValue<bool>() ?? true), status = TestServer.Status() };
            }
            case "savesList":
                return SavesList();
            case "savesWrite":
            {
                Directory.CreateDirectory(SavesDir);
                var id = SafeSaveId(a["id"]?.GetValue<string>()) ?? DateTime.Now.ToString("yyyyMMdd-HHmmss");
                KeepVersion(id);
                File.WriteAllText(Path.Combine(SavesDir, id + ".cstudio"), a["text"].GetValue<string>(), new UTF8Encoding(false));
                File.WriteAllText(Path.Combine(SavesDir, id + ".preview.json"), a["preview"]?.ToJsonString() ?? "{}", new UTF8Encoding(false));
                return new { id };
            }
            case "savesRead":
            {
                var id = SafeSaveId(a["id"]?.GetValue<string>()) ?? throw new InvalidOperationException("Salvare invalidă");
                var bytes = File.ReadAllBytes(Path.Combine(SavesDir, id + ".cstudio"));
                if (bytes.Length > 20_000_000) bytes = PruneProject(bytes);
                return new { text = Encoding.UTF8.GetString(bytes) };
            }
            case "savesVersions":
            {
                var id = SafeSaveId(a["id"]?.GetValue<string>()) ?? throw new InvalidOperationException("Salvare invalidă");
                var dir = Path.Combine(SavesDir, "Versiuni", id);
                if (!Directory.Exists(dir)) return Array.Empty<object>();
                return new DirectoryInfo(dir).GetFiles("*.cstudio").OrderByDescending(f => f.Name).Select(f =>
                {
                    var ver = Path.GetFileNameWithoutExtension(f.Name);
                    string cover = null, name = null;
                    try
                    {
                        var m = Path.Combine(dir, ver + ".json");
                        if (File.Exists(m)) { var j = JsonNode.Parse(File.ReadAllText(m)); cover = j?["cover"]?.GetValue<string>(); name = j?["name"]?.GetValue<string>(); }
                    }
                    catch { }
                    return (object)new { ver, size = f.Length, mtime = new DateTimeOffset(f.LastWriteTimeUtc).ToUnixTimeMilliseconds(), cover, name };
                }).ToList();
            }
            case "savesReadVersion":
            {
                var id = SafeSaveId(a["id"]?.GetValue<string>()) ?? throw new InvalidOperationException("Salvare invalidă");
                var ver = SafeSaveId(a["ver"]?.GetValue<string>()) ?? throw new InvalidOperationException("Versiune invalidă");
                var bytes = File.ReadAllBytes(Path.Combine(SavesDir, "Versiuni", id, ver + ".cstudio"));
                if (bytes.Length > 20_000_000) bytes = PruneProject(bytes);
                return new { text = Encoding.UTF8.GetString(bytes) };
            }
            case "savesPreviewWrite":
            {
                // doar imaginile de previzualizare (de ex. refăcute cu pedul real), fără o versiune nouă
                var id = SafeSaveId(a["id"]?.GetValue<string>()) ?? throw new InvalidOperationException("Salvare invalidă");
                if (!File.Exists(Path.Combine(SavesDir, id + ".cstudio"))) return false;
                File.WriteAllText(Path.Combine(SavesDir, id + ".preview.json"), a["preview"]?.ToJsonString() ?? "{}", new UTF8Encoding(false));
                return true;
            }
            case "savesPreview":
            {
                var id = SafeSaveId(a["id"]?.GetValue<string>()) ?? throw new InvalidOperationException("Salvare invalidă");
                var f = Path.Combine(SavesDir, id + ".preview.json");
                return File.Exists(f) ? JsonNode.Parse(File.ReadAllText(f)) : null;
            }
            case "savesDelete":
            {
                var id = SafeSaveId(a["id"]?.GetValue<string>()) ?? throw new InvalidOperationException("Salvare invalidă");
                foreach (var ext in new[] { ".cstudio", ".preview.json" })
                {
                    var f = Path.Combine(SavesDir, id + ext);
                    // nu ștergem definitiv: mutăm în „Șterse”, de unde se pot recupera
                    if (!File.Exists(f)) continue;
                    var bin = Path.Combine(SavesDir, "Șterse");
                    Directory.CreateDirectory(bin);
                    File.Move(f, Path.Combine(bin, Path.GetFileName(f)), true);
                }
                return true;
            }
            case "savesFolder":
                Directory.CreateDirectory(SavesDir);
                System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("explorer.exe", "\"" + SavesDir + "\"") { UseShellExecute = true });
                return true;
            case "autosaveWrite":
                File.WriteAllText(AutosavePath, a["text"].GetValue<string>(), new UTF8Encoding(false));
                return true;
            case "autosaveRead":
                if (!File.Exists(AutosavePath)) return null;
                var auto = File.ReadAllBytes(AutosavePath);
                if (auto.Length > 20_000_000) auto = PruneProject(auto);
                return new { text = Encoding.UTF8.GetString(auto), mtime = new DateTimeOffset(File.GetLastWriteTimeUtc(AutosavePath)).ToUnixTimeMilliseconds() };
            case "autosaveClear":
                if (File.Exists(AutosavePath)) File.Delete(AutosavePath);
                return true;
            default:
                throw new InvalidOperationException("Metodă necunoscută: " + method);
        }
    }
    /// <summary>Proiectele vechi țineau toate recolorările (sute de MB) și nu se mai deschideau: păstrăm doar imaginile folosite.</summary>
    private static byte[] PruneProject(byte[] bytes)
    {
        try
        {
            var doc = System.Text.Json.Nodes.JsonNode.Parse(bytes) as System.Text.Json.Nodes.JsonObject;
            if (doc?["images"] is not System.Text.Json.Nodes.JsonObject images) return bytes;
            var used = new HashSet<string>();
            void Collect(System.Text.Json.Nodes.JsonNode layers)
            {
                if (layers is not System.Text.Json.Nodes.JsonArray arr) return;
                foreach (var l in arr) { var id = l?["imageId"]?.GetValue<string>(); if (id != null) used.Add(id); }
            }
            Collect(doc["layers"]);
            if (doc["others"] is System.Text.Json.Nodes.JsonArray others) foreach (var p in others) Collect(p?["layers"]);
            foreach (var k in images.Select(kv => kv.Key).ToList()) if (!used.Contains(k)) images.Remove(k);
            var outBytes = System.Text.Encoding.UTF8.GetBytes(doc.ToJsonString());
            GtaWardrobe.Log($"Proiect curățat la deschidere: {bytes.Length / 1048576} MB → {outBytes.Length / 1048576} MB");
            return outBytes;
        }
        catch (Exception ex) { GtaWardrobe.Log("Curățarea proiectului a eșuat: " + ex.Message); return bytes; }
    }
}
