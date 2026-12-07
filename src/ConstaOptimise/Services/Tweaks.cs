using System.Diagnostics;
using ConstaOptimise.Core;
using Microsoft.Win32;

namespace ConstaOptimise.Services;

public enum TweakCategory { Fps, Debloat, Privacy, Interface }

/// <summary>O valoare de registry: ce scriem la „activat” și la „dezactivat” (null = ștergem valoarea, ca în Windows-ul curat).</summary>
public sealed class RegValue
{
    public RegistryHive Hive { get; init; } = RegistryHive.CurrentUser;
    public string Path { get; init; }
    public string Name { get; init; }
    public object On { get; init; }
    public object Off { get; init; }
    public bool MissingMeansOn { get; init; }
    public RegistryValueKind Kind => On is string ? RegistryValueKind.String : RegistryValueKind.DWord;
}

public sealed class TweakItem : ObservableObject
{
    public string Id { get; init; }
    public TweakCategory Category { get; init; }
    public string Icon { get; init; }
    /// <summary>"low" | "medium" | "high"</summary>
    public string Risk { get; init; } = "low";
    public bool Recommended { get; init; }
    public bool NeedsRestart { get; init; }
    public bool NeedsExplorer { get; init; }
    public bool Win11Only { get; init; }
    public Func<bool> Read { get; init; }
    public Action<bool> Write { get; init; }

    public string Name => Loc.T($"tw.{Id}.n");
    public string Description => Loc.T($"tw.{Id}.d");
    public string Details => Loc.T($"tw.{Id}.x");
    public string RiskText => Loc.T("risk." + Risk);
    public string RestartText => NeedsRestart ? Loc.T("tw.restart") : NeedsExplorer ? Loc.T("tw.explorer") : null;

    public TweakItem() => Loc.Changed += () => OnPropertyChanged(null);

    private bool _isOn;
    public bool IsOn
    {
        get => _isOn;
        set
        {
            if (_isOn == value) return;
            // confirmare pentru schimbările mai importante (risc mediu/mare sau care cer repornire)
            if ((Risk != "low" || NeedsRestart) && System.Windows.Application.Current?.Dispatcher.CheckAccess() == true)
            {
                string msg = Description + "\n\n" + Loc.F("tw.confirm.risk", RiskText) + (RestartText != null ? "\n" + RestartText : "") + "\n\n" + Loc.T("tw.confirm.undo");
                if (!Views.ConfirmDialog.Show(Loc.F(value ? "tw.confirm.on" : "tw.confirm.off", Name), msg, Loc.T(value ? "tw.confirm.okon" : "tw.confirm.okoff")))
                {
                    // readuce comutatorul la poziția reală după ce binding-ul termină
                    System.Windows.Application.Current.Dispatcher.InvokeAsync(() => OnPropertyChanged(nameof(IsOn)));
                    return;
                }
            }
            if (Apply(value)) Toast.Show(Loc.F(value ? "tw.enabled" : "tw.disabled", Name) + (RestartText != null ? " · " + RestartText : ""), ToastKind.Success);
            OnPropertyChanged();
        }
    }

    /// <summary>Aplică fără notificare (folosit de profiluri și de „Aplică recomandate”).</summary>
    public bool Apply(bool value)
    {
        try
        {
            _ = SafetyService.EnsureRestorePointAsync();
            bool before = _isOn;
            Write(value);
            _isOn = value;
            if (before != value) HistoryService.RecordTweak(Id, value);
            OnPropertyChanged(nameof(IsOn));
            return true;
        }
        catch (Exception ex)
        {
            Toast.Show(Loc.F("tw.failed", Name, ex.Message), ToastKind.Error);
            return false;
        }
    }

    public void Refresh()
    {
        try { _isOn = Read(); } catch { _isOn = false; }
        OnPropertyChanged(nameof(IsOn));
    }
}

/// <summary>Catalogul tuturor optimizărilor. O singură instanță, folosită de FPS Boost, Optimizare Windows și Profiluri.</summary>
public static class TweakCatalog
{
    private static List<TweakItem> _all;
    public static List<TweakItem> All => _all ??= Build().Where(t => t.Id != "fpscap" || SystemProfile.Gpus().Any(g => g.Nvidia)).ToList();
    public static IEnumerable<TweakItem> In(TweakCategory c) => All.Where(t => t.Category == c);

    public static void RefreshAll() { foreach (var t in All) t.Refresh(); }

    // ---------------- registry ----------------
    private static RegistryKey Root(RegistryHive h) => RegistryKey.OpenBaseKey(h, RegistryView.Registry64);

    private static object Get(RegistryHive h, string path, string name)
    {
        using var r = Root(h); using var k = r.OpenSubKey(path);
        return k?.GetValue(name);
    }

    private static void Put(RegistryHive h, string path, string name, object value)
    {
        using var r = Root(h);
        if (value == null)
        {
            using var k = r.OpenSubKey(path, true);
            k?.DeleteValue(name, false);
            return;
        }
        using var w = r.CreateSubKey(path, true);
        w.SetValue(name, value, value is string ? RegistryValueKind.String : RegistryValueKind.DWord);
    }

    private static bool Matches(RegValue v)
    {
        object cur = Get(v.Hive, v.Path, v.Name);
        if (cur == null) return v.MissingMeansOn;
        return string.Equals(Convert.ToString(cur), Convert.ToString(v.On), StringComparison.OrdinalIgnoreCase);
    }

    private static TweakItem Reg(string id, TweakCategory cat, string icon, string risk, bool rec, params RegValue[] values)
        => new()
        {
            Id = id, Category = cat, Icon = icon, Risk = risk, Recommended = rec,
            Read = () => values.All(Matches),
            Write = on => { foreach (var v in values) Put(v.Hive, v.Path, v.Name, on ? v.On : v.Off); },
        };

    private static TweakItem With(this TweakItem t, bool restart = false, bool explorer = false, bool win11 = false, Action<bool> after = null)
    {
        var w = t.Write;
        return new TweakItem
        {
            Id = t.Id, Category = t.Category, Icon = t.Icon, Risk = t.Risk, Recommended = t.Recommended, Read = t.Read,
            NeedsRestart = restart, NeedsExplorer = explorer, Win11Only = win11,
            Write = on => { w(on); after?.Invoke(on); },
        };
    }

    private const string HKLM_ = "HKLM";
    private static RegValue U(string path, string name, object on, object off, bool missingOn = false) => new() { Hive = RegistryHive.CurrentUser, Path = path, Name = name, On = on, Off = off, MissingMeansOn = missingOn };
    private static RegValue M(string path, string name, object on, object off) => new() { Hive = RegistryHive.LocalMachine, Path = path, Name = name, On = on, Off = off };

    private const string Adv = @"Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced";
    private const string Cdm = @"Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager";
    private const string Games = @"SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games";
    private const string SysProf = @"SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile";
    private const string Hvci = @"SYSTEM\CurrentControlSet\Control\DeviceGuard\Scenarios\HypervisorEnforcedCodeIntegrity";
    private const string DxPrefs = @"Software\Microsoft\DirectX\UserGpuPreferences";

    /// <summary>Setările globale DirectX din Windows („Optimizări pentru jocurile în fereastră” etc.), ca listă cheie=valoare.</summary>
    private static Dictionary<string, string> DxGlobal()
    {
        var d = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var part in (Get(RegistryHive.CurrentUser, DxPrefs, "DirectXUserGlobalSettings") as string ?? "").Split(';', StringSplitOptions.RemoveEmptyEntries))
        {
            int i = part.IndexOf('=');
            if (i > 0) d[part[..i].Trim()] = part[(i + 1)..].Trim();
        }
        return d;
    }

    private static void DxGlobal(Dictionary<string, string> d) =>
        Put(RegistryHive.CurrentUser, DxPrefs, "DirectXUserGlobalSettings", string.Concat(d.Select(kv => $"{kv.Key}={kv.Value};")));

    /// <summary>Pe laptopurile cu două plăci video: jocul pornește pe placa dedicată („Performanță ridicată” din Setări → Grafică).</summary>
    public static bool SetHighPerfGpu(string exePath)
    {
        if (string.IsNullOrEmpty(exePath)) return false;
        try { Put(RegistryHive.CurrentUser, DxPrefs, exePath, "GpuPreference=2;"); return true; } catch { return false; }
    }

    public static bool HasHighPerfGpu(string exePath) =>
        !string.IsNullOrEmpty(exePath) && (Get(RegistryHive.CurrentUser, DxPrefs, exePath) as string ?? "").Contains("GpuPreference=2", StringComparison.OrdinalIgnoreCase);

    private const string ClassicMenu = @"Software\Classes\CLSID\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}";

    private static List<TweakItem> Build() => new()
    {
        // ======================= FPS / performanță =======================
        new TweakItem
        {
            Id = "power", Category = TweakCategory.Fps, Icon = "", Risk = "low", Recommended = true,
            Read = BoostService.IsPerformancePlan, Write = BoostService.SetPerformancePlan,
        },
        Reg("gamemode", TweakCategory.Fps, "", "low", true, U(@"Software\Microsoft\GameBar", "AutoGameModeEnabled", 1, 0, true)),
        Reg("gamedvr", TweakCategory.Fps, "", "low", true,
            U(@"System\GameConfigStore", "GameDVR_Enabled", 0, 1),
            U(@"Software\Microsoft\Windows\CurrentVersion\GameDVR", "AppCaptureEnabled", 0, 1)),
        // efect mic: ajută doar jocurile care se înscriu singure în categoria „Games” a Windows (MMCSS); de aceea nu e în „recomandate”
        Reg("mmcss", TweakCategory.Fps, "", "low", false,
            M(Games, "Priority", 6, 2), M(Games, "Scheduling Category", "High", "Medium"),
            M(Games, "SFIO Priority", "High", "Normal"), M(SysProf, "SystemResponsiveness", 10, 20),
            M(SysProf, "NetworkThrottlingIndex", unchecked((int)0xFFFFFFFF), 10)),
        Reg("mouse", TweakCategory.Fps, "", "low", false,
            U(@"Control Panel\Mouse", "MouseSpeed", "0", "1"), U(@"Control Panel\Mouse", "MouseThreshold1", "0", "6"), U(@"Control Panel\Mouse", "MouseThreshold2", "0", "10"))
            .With(after: on => Native.SystemParametersInfo(Native.SPI_SETMOUSE, 0, on ? new[] { 0, 0, 0 } : new[] { 6, 10, 1 }, Native.SPIF_UPDATEINIFILE | Native.SPIF_SENDCHANGE)),
        // recomandat pe RTX 40 / 50: DLSS Frame Generation nu pornește fără el
        Reg("hags", TweakCategory.Fps, "", "low", SystemProfile.HasFrameGenGpu, M(@"SYSTEM\CurrentControlSet\Control\GraphicsDrivers", "HwSchMode", 2, 1)).With(restart: true),
        // Windows 11: jocurile DirectX 10/11 în fereastră / fereastră fără margini (ex. FiveM) trec pe modelul modern „flip”: latență mai mică, VRR, Auto HDR
        new TweakItem
        {
            Id = "winopt", Category = TweakCategory.Fps, Icon = "", Risk = "low", Recommended = SystemProfile.IsWin11, Win11Only = true,
            Read = () => DxGlobal().TryGetValue("SwapEffectUpgradeEnable", out var v) && v == "1",
            Write = on => { var d = DxGlobal(); d["SwapEffectUpgradeEnable"] = on ? "1" : "0"; DxGlobal(d); },
        },
        // NVIDIA „Max Frame Rate” puțin sub frecvența monitorului: cu G-Sync, cea mai mică latență fără tearing (Blur Busters, NVIDIA Reflex folosește aceeași formulă)
        new TweakItem
        {
            Id = "fpscap", Category = TweakCategory.Fps, Icon = "\ue916", Risk = "low", Recommended = false,
            Read = () => { try { return NvidiaDrs.GetGlobal(NvidiaDrs.FRL_FPS_ID) == (uint)NvidiaDrs.CapFor(NvidiaDrs.RefreshRate()); } catch { return false; } },
            Write = on =>
            {
                var st = Settings.Current;
                if (on)
                {
                    var prev = NvidiaDrs.GetGlobal(NvidiaDrs.FRL_FPS_ID);
                    if (prev != (uint)NvidiaDrs.CapFor(NvidiaDrs.RefreshRate())) { st.FpsCapPrev = prev; st.FpsCapSaved = true; Settings.Save(); }
                    NvidiaDrs.SetGlobal(NvidiaDrs.FRL_FPS_ID, (uint)NvidiaDrs.CapFor(NvidiaDrs.RefreshRate()));
                }
                else
                {
                    NvidiaDrs.SetGlobal(NvidiaDrs.FRL_FPS_ID, st.FpsCapSaved ? st.FpsCapPrev : null);
                    st.FpsCapSaved = false; st.FpsCapPrev = null; Settings.Save();
                }
            },
        },
        // Windows 11: cererile de timer ale jocurilor se aplică din nou pe tot sistemul (ca în Windows 10 1909); Game Mode cere 1 ms cât rulează jocul
        Reg("globaltimer", TweakCategory.Fps, "", "low", false, M(@"SYSTEM\CurrentControlSet\Control\Session Manager\kernel", "GlobalTimerResolutionRequests", 1, null)).With(restart: true, win11: true),
        // Memory Integrity (HVCI) oprit: Microsoft o recomandă jucătorilor care vor performanță maximă, dar scade securitatea. Oprit implicit, risc mare.
        new TweakItem
        {
            Id = "vbs", Category = TweakCategory.Fps, Icon = "", Risk = "high", Recommended = false, NeedsRestart = true,
            Read = () => Get(RegistryHive.LocalMachine, Hvci, "Enabled") is int v && v == 0,
            Write = on =>
            {
                if (on) Put(RegistryHive.LocalMachine, Hvci, "Enabled", 0);
                else
                {
                    // repornirea o face Securitate Windows, care verifică întâi compatibilitatea driverelor
                    Put(RegistryHive.LocalMachine, Hvci, "Enabled", null);
                    try { Process.Start(new ProcessStartInfo("windowsdefender://coreisolation/") { UseShellExecute = true }); } catch { }
                }
            },
        },
        Reg("bgapps", TweakCategory.Fps, "", "low", true,
            U(@"Software\Microsoft\Windows\CurrentVersion\BackgroundAccessApplications", "GlobalUserDisabled", 1, 0),
            U(@"Software\Microsoft\Windows\CurrentVersion\Search", "BackgroundAppGlobalToggle", 0, 1)),
        Reg("throttle", TweakCategory.Fps, "", "low", false, M(@"SYSTEM\CurrentControlSet\Control\Power\PowerThrottling", "PowerThrottlingOff", 1, null)).With(restart: true),
        Reg("fso", TweakCategory.Fps, "", "medium", false,
            U(@"System\GameConfigStore", "GameDVR_FSEBehaviorMode", 2, 0), U(@"System\GameConfigStore", "GameDVR_HonorUserFSEBehaviorMode", 1, 0),
            U(@"System\GameConfigStore", "GameDVR_DXGIHonorFSEWindowsCompatible", 1, 0)),
        Reg("visualfx", TweakCategory.Fps, "", "low", false, U(@"Software\Microsoft\Windows\CurrentVersion\Explorer\VisualEffects", "VisualFXSetting", 2, 0)).With(restart: true),
        Reg("startupdelay", TweakCategory.Fps, "", "low", true, U(@"Software\Microsoft\Windows\CurrentVersion\Explorer\Serialize", "StartupDelayInMSec", 0, null)),
        Reg("menudelay", TweakCategory.Fps, "", "low", true, U(@"Control Panel\Desktop", "MenuShowDelay", "0", "400")),

        // ======================= Debloat =======================
        Reg("copilot", TweakCategory.Debloat, "", "low", true,
            U(@"Software\Policies\Microsoft\Windows\WindowsCopilot", "TurnOffWindowsCopilot", 1, null),
            M(@"SOFTWARE\Policies\Microsoft\Windows\WindowsCopilot", "TurnOffWindowsCopilot", 1, null),
            U(Adv, "ShowCopilotButton", 0, 1)).With(explorer: true),
        Reg("recall", TweakCategory.Debloat, "", "low", true,
            U(@"Software\Policies\Microsoft\Windows\WindowsAI", "DisableAIDataAnalysis", 1, null),
            M(@"SOFTWARE\Policies\Microsoft\Windows\WindowsAI", "DisableAIDataAnalysis", 1, null)).With(win11: true),
        Reg("widgets", TweakCategory.Debloat, "", "low", true, M(@"SOFTWARE\Policies\Microsoft\Dsh", "AllowNewsAndInterests", 0, null)).With(explorer: true, win11: true),
        Reg("bingsearch", TweakCategory.Debloat, "", "low", true,
            U(@"Software\Policies\Microsoft\Windows\Explorer", "DisableSearchBoxSuggestions", 1, null),
            U(@"Software\Microsoft\Windows\CurrentVersion\Search", "BingSearchEnabled", 0, 1)).With(explorer: true),
        Reg("startads", TweakCategory.Debloat, "", "low", true,
            U(Cdm, "SystemPaneSuggestionsEnabled", 0, 1), U(Cdm, "SubscribedContent-338388Enabled", 0, 1), U(Cdm, "SubscribedContent-338389Enabled", 0, 1),
            U(Cdm, "SubscribedContent-353694Enabled", 0, 1), U(Cdm, "SubscribedContent-353696Enabled", 0, 1), U(Cdm, "SubscribedContent-338387Enabled", 0, 1),
            U(Cdm, "SilentInstalledAppsEnabled", 0, 1), U(Cdm, "SoftLandingEnabled", 0, 1), U(Cdm, "RotatingLockScreenOverlayEnabled", 0, 1),
            U(Adv, "Start_IrisRecommendations", 0, 1), U(Adv, "ShowSyncProviderNotifications", 0, 1)),
        Reg("consumer", TweakCategory.Debloat, "", "low", true, M(@"SOFTWARE\Policies\Microsoft\Windows\CloudContent", "DisableWindowsConsumerFeatures", 1, null)),

        // ======================= Confidențialitate =======================
        Reg("telemetry", TweakCategory.Privacy, "", "low", true,
            M(@"SOFTWARE\Policies\Microsoft\Windows\DataCollection", "AllowTelemetry", 0, null),
            M(@"SYSTEM\CurrentControlSet\Services\DiagTrack", "Start", 4, 2))
            .With(after: on => BoostService.Run("sc", on ? "stop DiagTrack" : "start DiagTrack")),
        Reg("adid", TweakCategory.Privacy, "", "low", true, U(@"Software\Microsoft\Windows\CurrentVersion\AdvertisingInfo", "Enabled", 0, 1)),
        Reg("activity", TweakCategory.Privacy, "", "low", true,
            M(@"SOFTWARE\Policies\Microsoft\Windows\System", "PublishUserActivities", 0, null),
            M(@"SOFTWARE\Policies\Microsoft\Windows\System", "UploadUserActivities", 0, null)),
        Reg("tailored", TweakCategory.Privacy, "", "low", true, U(@"Software\Microsoft\Windows\CurrentVersion\Privacy", "TailoredExperiencesWithDiagnosticDataEnabled", 0, 1)),
        Reg("feedback", TweakCategory.Privacy, "", "low", true, U(@"Software\Microsoft\Siuf\Rules", "NumberOfSIUFInPeriod", 0, null)),
        Reg("inking", TweakCategory.Privacy, "", "low", true,
            U(@"Software\Microsoft\InputPersonalization", "RestrictImplicitTextCollection", 1, 0),
            U(@"Software\Microsoft\InputPersonalization", "RestrictImplicitInkCollection", 1, 0),
            U(@"Software\Microsoft\InputPersonalization\TrainedDataStore", "HarvestContacts", 0, 1)),

        // ======================= Interfață =======================
        Reg("fileext", TweakCategory.Interface, "", "low", true, U(Adv, "HideFileExt", 0, 1)).With(explorer: true),
        Reg("hidden", TweakCategory.Interface, "", "low", false, U(Adv, "Hidden", 1, 2)).With(explorer: true),
        new TweakItem
        {
            Id = "classicmenu", Category = TweakCategory.Interface, Icon = "", Risk = "low", NeedsExplorer = true, Win11Only = true,
            Read = () => { using var r = Root(RegistryHive.CurrentUser); using var k = r.OpenSubKey(ClassicMenu + @"\InprocServer32"); return k != null; },
            Write = on =>
            {
                using var r = Root(RegistryHive.CurrentUser);
                if (on) { using var k = r.CreateSubKey(ClassicMenu + @"\InprocServer32", true); k.SetValue("", "", RegistryValueKind.String); }
                else r.DeleteSubKeyTree(ClassicMenu, false);
            },
        },
        Reg("darkmode", TweakCategory.Interface, "", "low", false,
            U(@"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "AppsUseLightTheme", 0, 1),
            U(@"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "SystemUsesLightTheme", 0, 1)),
        Reg("taskbarleft", TweakCategory.Interface, "", "low", false, U(Adv, "TaskbarAl", 0, 1)).With(win11: true),
        Reg("endtask", TweakCategory.Interface, "", "low", true, U(Adv + @"\TaskbarDeveloperSettings", "TaskbarEndTask", 1, 0)).With(win11: true),
    };

    public static int ApplyRecommended(TweakCategory? cat = null)
    {
        int n = 0;
        foreach (var t in All.Where(t => t.Recommended && (cat == null || t.Category == cat) && !t.IsOn))
            if (t.Apply(true)) n++;
        return n;
    }

    public static void RestartExplorer()
    {
        try
        {
            foreach (var p in Process.GetProcessesByName("explorer")) { try { p.Kill(); } catch { } finally { p.Dispose(); } }
            Thread.Sleep(800);
            if (Process.GetProcessesByName("explorer").Length == 0) Process.Start(new ProcessStartInfo("explorer.exe") { UseShellExecute = true });
        }
        catch { }
    }
}

/// <summary>Punct de restaurare automat, o dată pe sesiune, înainte de prima modificare.</summary>
public static class SafetyService
{
    private static Task<bool> _task;

    public static Task<bool> EnsureRestorePointAsync()
    {
        if (!Settings.Current.AutoRestorePoint) return Task.FromResult(true);
        return _task ??= CreateAsync(true);
    }

    public static Task<bool> CreateAsync(bool silent = false) => Task.Run(() =>
    {
        if (!silent) Toast.Show(Loc.T("safety.creating"), ToastKind.Info);
        // Scriptul e trimis codificat (-EncodedCommand), ca ghilimelele și „C:\” să nu se strice la transmitere.
        // Pornește protecția sistemului pe discul Windows, serviciile de copii de umbră (VSS) dacă erau oprite,
        // scoate limita de „un punct la 24 de ore” și abia apoi creează punctul.
        const string ps = @"
$ErrorActionPreference = 'Stop'
$drive = $env:SystemDrive + '\'
foreach ($s in 'VSS','swprv') { try { $svc = Get-Service $s -ErrorAction Stop; if ($svc.StartType -eq 'Disabled') { Set-Service $s -StartupType Manual } } catch {} }
try { Enable-ComputerRestore -Drive $drive } catch {}
try { vssadmin Resize ShadowStorage /For=$env:SystemDrive /On=$env:SystemDrive /MaxSize=5% | Out-Null } catch {}
New-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\SystemRestore' -Name SystemRestorePointCreationFrequency -Value 0 -PropertyType DWord -Force | Out-Null
try { Checkpoint-Computer -Description 'CONSTA Optimise' -RestorePointType MODIFY_SETTINGS; exit 0 }
catch { [Console]::Error.WriteLine($_.Exception.Message); exit 2 }";
        string enc = Convert.ToBase64String(System.Text.Encoding.Unicode.GetBytes(ps));
        int code = BoostService.RunCode("powershell", "-NoProfile -ExecutionPolicy Bypass -EncodedCommand " + enc, 180000);
        bool ok = code == 0;
        Toast.Show(Loc.T(ok ? "safety.created" : "safety.failed"), ok ? ToastKind.Success : ToastKind.Warning);
        if (ok) MaintenanceService.MarkDone("restore");
        return ok;
    });
}
