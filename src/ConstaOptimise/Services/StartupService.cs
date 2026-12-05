using ConstaOptimise.Core;
using Microsoft.Win32;

namespace ConstaOptimise.Services;

public sealed class StartupItem : ObservableObject
{
    public string Name { get; init; }
    public string Command { get; init; }
    private string _loc;
    public string Location { get => Loc.T(_loc); init => _loc = value; }
    internal RegistryHive ApprovedHive { get; init; }
    internal string ApprovedSub { get; init; }
    internal string ValueName { get; init; }

    public string Initial => string.IsNullOrEmpty(Name) ? "?" : Name.Substring(0, 1).ToUpperInvariant();

    private bool _isEnabled;
    public bool IsEnabled
    {
        get => _isEnabled;
        set
        {
            if (_isEnabled == value) return;
            try
            {
                StartupService.SetEnabled(this, value);
                _isEnabled = value;
                Toast.Show(Loc.F(value ? "st.on" : "st.off", Name), ToastKind.Success);
            }
            catch (Exception ex) { Toast.Show(Loc.T("err.generic") + ex.Message, ToastKind.Error); }
            OnPropertyChanged();
            StartupService.RaiseChanged();
        }
    }

    internal void InitEnabled(bool v) => _isEnabled = v;
}

/// <summary>
/// Programele care pornesc cu Windows. Le activam/dezactivam exact ca Task Manager
/// (cheia StartupApproved), deci se pot reactiva oricand, inclusiv din Task Manager.
/// </summary>
public static class StartupService
{
    private const string RunPath = @"Software\Microsoft\Windows\CurrentVersion\Run";
    private const string ApprovedBase = @"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\";

    public static event Action Changed;
    internal static void RaiseChanged() => Changed?.Invoke();

    public static List<StartupItem> Load()
    {
        var items = new List<StartupItem>();
        ReadRun(items, RegistryHive.CurrentUser, RegistryView.Registry64, "Run", "Registry (utilizator)");
        ReadRun(items, RegistryHive.LocalMachine, RegistryView.Registry64, "Run", "Registry (toți utilizatorii)");
        ReadRun(items, RegistryHive.LocalMachine, RegistryView.Registry32, "Run32", "Registry (toți utilizatorii, 32-bit)");
        ReadFolder(items, Environment.GetFolderPath(Environment.SpecialFolder.Startup), RegistryHive.CurrentUser, "Folder Startup (utilizator)");
        ReadFolder(items, Environment.GetFolderPath(Environment.SpecialFolder.CommonStartup), RegistryHive.LocalMachine, "Folder Startup (toți utilizatorii)");
        return items.OrderBy(i => i.Name, StringComparer.CurrentCultureIgnoreCase).ToList();
    }

    private static void ReadRun(List<StartupItem> items, RegistryHive hive, RegistryView view, string approvedSub, string location)
    {
        try
        {
            using var root = RegistryKey.OpenBaseKey(hive, view);
            using var key = root.OpenSubKey(RunPath);
            if (key == null) return;
            foreach (var name in key.GetValueNames())
            {
                if (string.IsNullOrEmpty(name)) continue;
                var item = new StartupItem
                {
                    Name = name,
                    Command = key.GetValue(name)?.ToString(),
                    Location = location,
                    ApprovedHive = hive,
                    ApprovedSub = approvedSub,
                    ValueName = name,
                };
                item.InitEnabled(IsApproved(hive, approvedSub, name));
                items.Add(item);
            }
        }
        catch { }
    }

    private static void ReadFolder(List<StartupItem> items, string folder, RegistryHive hive, string location)
    {
        try
        {
            if (string.IsNullOrEmpty(folder) || !Directory.Exists(folder)) return;
            foreach (var file in Directory.GetFiles(folder))
            {
                string fn = Path.GetFileName(file);
                if (fn.Equals("desktop.ini", StringComparison.OrdinalIgnoreCase)) continue;
                var item = new StartupItem
                {
                    Name = Path.GetFileNameWithoutExtension(file),
                    Command = file,
                    Location = location,
                    ApprovedHive = hive,
                    ApprovedSub = "StartupFolder",
                    ValueName = fn,
                };
                item.InitEnabled(IsApproved(hive, "StartupFolder", fn));
                items.Add(item);
            }
        }
        catch { }
    }

    private static bool IsApproved(RegistryHive hive, string sub, string name)
    {
        try
        {
            using var root = RegistryKey.OpenBaseKey(hive, RegistryView.Registry64);
            using var key = root.OpenSubKey(ApprovedBase + sub);
            if (key?.GetValue(name) is byte[] b && b.Length > 0) return (b[0] & 1) == 0; // 02/06 = activ, 03/07 = oprit
        }
        catch { }
        return true;
    }

    internal static void SetEnabled(StartupItem item, bool enabled)
    {
        using var root = RegistryKey.OpenBaseKey(item.ApprovedHive, RegistryView.Registry64);
        using var key = root.CreateSubKey(ApprovedBase + item.ApprovedSub, true);
        var data = new byte[12];
        data[0] = enabled ? (byte)0x02 : (byte)0x03;
        if (!enabled) BitConverter.GetBytes(DateTime.Now.ToFileTime()).CopyTo(data, 4);
        key.SetValue(item.ValueName, data, RegistryValueKind.Binary);
    }
}
