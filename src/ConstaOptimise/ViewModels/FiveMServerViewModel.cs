using System.Collections.ObjectModel;
using ConstaOptimise.Core;
using ConstaOptimise.FiveMServer;

namespace ConstaOptimise.ViewModels;

/// <summary>Un rând din lista de verificări.</summary>
public sealed class ServerCheckRow
{
    public string Title { get; init; }
    public string Detail { get; init; }
    public bool Ok { get; init; }
    public string Icon => Ok ? "\uE73E" : "\uE7BA";
}

/// <summary>
/// „Serverul meu FiveM” (deocamdată doar pentru administratori): asistentul care instalează serverul
/// și panoul de după, cu pornire / oprire și consola serverului.
/// </summary>
public sealed class FiveMServerViewModel : ObservableObject, IPageActivated, IDisposable
{
    private const int MaxLines = 600;
    private static string L(string ro, string en) => Loc.I.IsEnglish ? en : ro;

    public FiveMServerViewModel()
    {
        var i = ServerManager.Info;
        ServerName = i.Name;
        MaxPlayers = i.MaxPlayers.ToString();
        Template = string.IsNullOrEmpty(i.Template) ? "rpg" : i.Template;

        InstallCommand = new AsyncRelayCommand(InstallAsync, () => !Busy);
        StartCommand = new AsyncRelayCommand(StartAsync, () => !Busy && Installed && !Running);
        StopCommand = new AsyncRelayCommand(StopAsync, () => !Busy && Running);
        RestartCommand = new AsyncRelayCommand(RestartAsync, () => !Busy && Running);
        SendCommand = new RelayCommand(SendCmd, () => Running);
        JoinCommand = new RelayCommand(() => ServerManager.Connect(), () => Running);
        FolderCommand = new RelayCommand(() => ServerManager.OpenFolder());
        ModsFolderCommand = new RelayCommand(() => ServerManager.OpenFolder(Path.Combine(ServerManager.Resources, "[mods]")));
        CfgCommand = new RelayCommand(OpenCfg, () => Installed);
        PortalCommand = new RelayCommand(() => ServerManager.OpenUrl("https://portal.cfx.re/servers/registration-keys"));
        SaveKeyCommand = new RelayCommand(SaveKey);
        UpdateTemplateCommand = new RelayCommand(UpdateTemplate, () => !Busy && Installed && !Running);
        DefenderCommand = new AsyncRelayCommand(DefenderAsync, () => !Busy);
        ClearConsoleCommand = new RelayCommand(() => Lines.Clear());
        RecheckCommand = new RelayCommand(RunChecks);
        PickTemplateCommand = new RelayCommand(p => Template = p as string ?? "rpg");
        QuickCommand = new RelayCommand(p => { if (p is string c) { CommandText = c; SendCmd(); } }, _ => Running);

        ServerManager.Output += OnOutput;
        ServerManager.StateChanged += OnState;
        ServerManager.ProgressChanged += OnProgress;
        RunChecks();
        Refresh();
    }

    public void Dispose()
    {
        ServerManager.Output -= OnOutput;
        ServerManager.StateChanged -= OnState;
        ServerManager.ProgressChanged -= OnProgress;
    }

    public void OnActivated() => Refresh();

    // ---------------- texte (RO/EN) ----------------
    public string TTitle => L("Serverul meu FiveM", "My FiveM server");
    public string TSub => L("Creezi un server FiveM pe PC-ul tău, îl pornești de aici și îl modezi cum vrei. Etapa de test: doar pentru administratori.",
                             "Create a FiveM server on your PC, start it from here and mod it any way you like. Test stage: admins only.");
    public string TChecks => L("Verificări", "Checks");
    public string TRecheck => L("Verifică din nou", "Check again");
    public string TPick => L("Ce fel de server vrei?", "What kind of server do you want?");
    public string TRpg => L("CONSTA RPG Fun", "CONSTA RPG Fun");
    public string TRpgSub => L("Server RPG cu progres: nivele, joburi, case, clanuri, poliție și detectivi, droguri, jafuri la bănci, arene, telefon și staff cu tickete. Se joacă din prima.",
                               "RPG server with progression: levels, jobs, houses, clans, police and detectives, drugs, bank heists, arenas, phone and staff with tickets. Playable right away.");
    public string TRp => L("CONSTA Roleplay", "CONSTA Roleplay");
    public string TRpSub => L("În curând", "Coming soon");
    public string TEmpty => L("Gol", "Empty");
    public string TEmptySub => L("Doar serverul FiveM și resursele de bază, pentru cine construiește de la zero.", "Just the FiveM server and the basic resources, to build from scratch.");
    public string TDetails => L("Nume și locuri", "Name and slots");
    public string TName => L("Numele serverului", "Server name");
    public string TSlots => L("Locuri (maxim 10 pentru haine custom gratis)", "Slots (up to 10 for free custom clothing)");
    public string TKey => L("Cheia de server Cfx.re", "Cfx.re server key");
    public string TKeySub => L("Gratuită: portal.cfx.re › Servers › Generate Key, apoi Copy și lipești aici. Cheia rămâne criptată pe PC și nu ajunge în server.cfg.",
                               "Free: portal.cfx.re › Servers › Generate Key, then Copy and paste it here. The key stays encrypted on this PC and never goes into server.cfg.");
    public string TKeyOpen => L("Deschide portal.cfx.re", "Open portal.cfx.re");
    public string TKeySave => L("Salvează cheia", "Save key");
    public string TInstall => Installed ? L("Repară / reinstalează", "Repair / reinstall") : L("Creează serverul", "Create the server");
    public string TStart => L("Pornește", "Start");
    public string TStop => L("Oprește", "Stop");
    public string TRestart => L("Repornește", "Restart");
    public string TJoin => L("Intră pe server", "Join the server");
    public string TFolder => L("Folderul serverului", "Server folder");
    public string TMods => L("Folderul de mod-uri", "Mods folder");
    public string TCfg => L("Deschide server.cfg", "Open server.cfg");
    public string TConsole => L("Consola serverului", "Server console");
    public string TClear => L("Golește", "Clear");
    public string TCmdHint => L("Comandă pentru server (ex: say Salut, ensure consta_rpg) și Enter", "Server command (e.g. say Hello, ensure consta_rpg) and Enter");
    public string TSend => L("Trimite", "Send");
    public string TDefender => L("Pornire mai rapidă (Defender)", "Faster startup (Defender)");
    public string TUpdate => L("Actualizează resursele CONSTA", "Update CONSTA resources");
    public string TOwner => L("Primul jucător care intră pe server devine owner (toate drepturile de staff). În joc: M meniu, I inventar, K garaj și tuner, /adminduty, F2 noclip, /tickete, /cadmin, /car, /setrank <id> <rang>.",
                              "The first player to join becomes owner (all staff rights). In game: M menu, I inventory, K garage and tuner, /adminduty, F2 noclip, /tickete, /cadmin, /car, /setrank <id> <rank>.");

    // ---------------- stare ----------------
    private bool _installed; public bool Installed { get => _installed; set { if (Set(ref _installed, value)) { OnPropertyChanged(nameof(NotInstalled)); OnPropertyChanged(nameof(TInstall)); } } }
    public bool NotInstalled => !Installed;
    private bool _running; public bool Running { get => _running; set { if (Set(ref _running, value)) { OnPropertyChanged(nameof(StatusText)); OnPropertyChanged(nameof(StatusBrush)); Requery(); } } }
    private bool _busy; public bool Busy { get => _busy; set { Set(ref _busy, value); Requery(); } }
    private bool _hasKey; public bool HasKey { get => _hasKey; set { Set(ref _hasKey, value); OnPropertyChanged(nameof(KeyStatus)); } }
    public string KeyStatus => HasKey ? L("Cheia e salvată ✓", "Key saved ✓") : L("Nicio cheie salvată încă", "No key saved yet");
    private string _progress; public string Progress { get => _progress; set => Set(ref _progress, value); }
    private bool _updateAvailable; public bool UpdateAvailable { get => _updateAvailable; set => Set(ref _updateAvailable, value); }

    public string StatusText => Running ? L("Pornit", "Running") : L("Oprit", "Stopped");
    public string StatusBrush => Running ? "#30D158" : "#8E8E93";
    public string InfoLine
    {
        get
        {
            var i = ServerManager.Info;
            if (!Installed) return "";
            var tpl = i.Template == "rpg" ? $"CONSTA RPG Fun {i.TemplateVersion}" : L("Server gol", "Empty server");
            return $"{i.Name} · {tpl} · FXServer {i.Build} · {L("port", "port")} {i.Port} · {i.MaxPlayers} {L("locuri", "slots")}";
        }
    }
    public string FolderText => ServerManager.ServerDir;

    private string _serverName; public string ServerName { get => _serverName; set => Set(ref _serverName, value); }
    private string _maxPlayers; public string MaxPlayers { get => _maxPlayers; set => Set(ref _maxPlayers, value); }
    private string _template = "rpg"; public string Template { get => _template; set { if (Set(ref _template, value)) { OnPropertyChanged(nameof(IsRpg)); OnPropertyChanged(nameof(IsEmpty)); } } }
    public bool IsRpg => Template == "rpg";
    public bool IsEmpty => Template == "empty";
    private string _keyText = ""; public string KeyText { get => _keyText; set => Set(ref _keyText, value); }
    private string _commandText = ""; public string CommandText { get => _commandText; set => Set(ref _commandText, value); }

    public ObservableCollection<ServerCheckRow> Checks { get; } = new();
    public ObservableCollection<string> Lines { get; } = new();

    // ---------------- comenzi ----------------
    public AsyncRelayCommand InstallCommand { get; }
    public AsyncRelayCommand StartCommand { get; }
    public AsyncRelayCommand StopCommand { get; }
    public AsyncRelayCommand RestartCommand { get; }
    public RelayCommand SendCommand { get; }
    public RelayCommand JoinCommand { get; }
    public RelayCommand FolderCommand { get; }
    public RelayCommand ModsFolderCommand { get; }
    public RelayCommand CfgCommand { get; }
    public RelayCommand PortalCommand { get; }
    public RelayCommand SaveKeyCommand { get; }
    public RelayCommand UpdateTemplateCommand { get; }
    public AsyncRelayCommand DefenderCommand { get; }
    public RelayCommand ClearConsoleCommand { get; }
    public RelayCommand RecheckCommand { get; }
    public RelayCommand PickTemplateCommand { get; }
    public RelayCommand QuickCommand { get; }

    private static void Requery() => System.Windows.Application.Current?.Dispatcher.InvokeAsync(System.Windows.Input.CommandManager.InvalidateRequerySuggested);

    private void Refresh()
    {
        Installed = ServerManager.IsInstalled;
        Running = ServerManager.IsRunning;
        HasKey = ServerManager.HasKey;
        UpdateAvailable = ServerManager.TemplateOutdated;
        OnPropertyChanged(nameof(InfoLine));
    }

    private void RunChecks()
    {
        Checks.Clear();
        foreach (var c in ServerManager.RunChecks(ServerManager.Info.Port))
            Checks.Add(new ServerCheckRow { Title = c.Title, Detail = c.Detail, Ok = c.Ok });
    }

    private async Task InstallAsync()
    {
        if (!int.TryParse(MaxPlayers, out var slots) || slots < 1) slots = 10;
        if (!string.IsNullOrWhiteSpace(KeyText)) { var err = ServerManager.SetKey(KeyText); if (err != null) { Toast.Show(err, ToastKind.Warning); return; } KeyText = ""; }
        Busy = true;
        try
        {
            await Task.Run(() => ServerManager.InstallAsync(ServerName, slots, Template));
            Toast.Show(L("Serverul e gata. Apasă Pornește.", "The server is ready. Press Start."), ToastKind.Success);
        }
        catch (Exception ex)
        {
            ServerManager.Log("instalare: " + ex);
            Progress = L("Nu a mers: ", "It didn't work: ") + ex.Message;
            Toast.Show(Progress, ToastKind.Error);
        }
        finally { Busy = false; Refresh(); RunChecks(); }
    }

    private async Task StartAsync()
    {
        if (ServerManager.ModsMissing)
        {
            Busy = true;
            try
            {
                var warn = await Task.Run(() => ServerManager.EnsureModsAsync());
                if (warn != null) Toast.Show(warn, ToastKind.Warning);
            }
            finally { Busy = false; }
        }
        var err = ServerManager.Start();
        if (err != null) Toast.Show(err, ToastKind.Warning);
        Refresh();
    }

    private async Task StopAsync()
    {
        Busy = true;
        try { await ServerManager.StopAsync(); } finally { Busy = false; Refresh(); }
    }

    private async Task RestartAsync()
    {
        Busy = true;
        try { await ServerManager.StopAsync(); await Task.Delay(800); } finally { Busy = false; }
        await StartAsync();
    }

    private void SendCmd()
    {
        var c = CommandText?.Trim();
        if (string.IsNullOrEmpty(c)) return;
        if (!ServerManager.Send(c)) Toast.Show(L("Serverul nu e pornit din aplicație.", "The server wasn't started from the app."), ToastKind.Warning);
        else Lines.Add("> " + c);
        CommandText = "";
    }

    private void SaveKey()
    {
        var err = ServerManager.SetKey(KeyText);
        if (err != null) { Toast.Show(err, ToastKind.Warning); return; }
        KeyText = "";
        HasKey = true;
        Toast.Show(L("Cheia a fost salvată.", "Key saved."), ToastKind.Success);
    }

    private void UpdateTemplate()
    {
        try { ServerManager.UpdateTemplate(); Toast.Show(L("Resursele CONSTA sunt la zi.", "CONSTA resources are up to date."), ToastKind.Success); }
        catch (Exception ex) { Toast.Show(ex.Message, ToastKind.Error); }
        Refresh();
    }

    private void OpenCfg()
    {
        try { System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("notepad.exe", "\"" + ServerManager.Cfg + "\"") { UseShellExecute = false }); }
        catch (Exception ex) { Toast.Show(ex.Message, ToastKind.Error); }
    }

    private async Task DefenderAsync()
    {
        if (!Views.ConfirmDialog.Show(L("Pornire mai rapidă", "Faster startup"),
            L("Windows Defender verifică miile de fișiere mici ale serverului la fiecare pornire. Adaug o excludere doar pentru folderul:\n\n", "Windows Defender scans the server's thousands of small files on every start. I'll add an exclusion only for this folder:\n\n") + ServerManager.Root +
            L("\n\nRestul PC-ului rămâne protejat. Poți scoate excluderea oricând din Securitate Windows.", "\n\nThe rest of your PC stays protected. You can remove it any time in Windows Security."),
            L("Adaugă excluderea", "Add exclusion"))) return;
        var err = await ServerManager.AddDefenderExclusionAsync();
        Toast.Show(err ?? L("Gata: serverul va porni mai repede.", "Done: the server will start faster."), err == null ? ToastKind.Success : ToastKind.Warning);
    }

    // ---------------- evenimente din ServerManager ----------------
    private void OnOutput(string line)
    {
        System.Windows.Application.Current?.Dispatcher.InvokeAsync(() =>
        {
            Lines.Add(line);
            while (Lines.Count > MaxLines) Lines.RemoveAt(0);
        });
    }

    private void OnState() => System.Windows.Application.Current?.Dispatcher.InvokeAsync(Refresh);
    private void OnProgress(string s) => System.Windows.Application.Current?.Dispatcher.InvokeAsync(() => Progress = s);
}
