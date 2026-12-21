using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

public sealed class TokenInfo
{
    public string Uid { get; init; }
    public string Email { get; init; }
    public string Name { get; init; }
    public string Role { get; init; }
    public string LicenseId { get; init; }
    public long LicenseExpires { get; init; }
    public string MachineId { get; init; }
    public long IssuedAt { get; init; }
    public long Expires { get; init; }
    /// <summary>Licență de probă: LIVESTREAM și înregistrarea OBS rămân blocate.</summary>
    public bool IsTrial { get; init; }
    public bool IsAdmin => Role == "admin";
    /// <summary>Acces la Cloth Studio: administratorii mereu, ceilalți doar dacă l-a dat adminul (claim „cs”).</summary>
    public bool HasCloth { get; init; }
    public bool CanCloth => IsAdmin || HasCloth;
    /// <summary>Acces la CONSTA Shaders: administratorii mereu, ceilalți doar dacă l-a dat adminul (claim „sh”).</summary>
    public bool HasShaders { get; init; }
    public bool CanShaders => IsAdmin || HasShaders;
    public string DisplayName => string.IsNullOrWhiteSpace(Name) ? (Email ?? "").Split('@')[0] : Name;
    public string LicenseLabel => IsAdmin && LicenseId == "ADMIN" ? Loc.T("lic.admin")
        : IsTrial ? Loc.F("lic.trial", DateTimeOffset.FromUnixTimeMilliseconds(LicenseExpires).LocalDateTime.ToString("dd.MM.yyyy"))
        : LicenseExpires == 0 ? Loc.T("lic.lifetime")
        : Loc.F("lic.until", DateTimeOffset.FromUnixTimeMilliseconds(LicenseExpires).LocalDateTime.ToString("dd.MM.yyyy"));
}

public enum AuthOutcome { Ok, Offline, Rejected }

/// <summary>
/// Contul utilizatorului. Serverul emite un token semnat (ECDSA) valabil 14 zile, verificat offline cu cheia publică.
/// Sesiunea e salvată criptat cu DPAPI (doar utilizatorul Windows curent o poate citi).
/// </summary>
public static class AccountService
{
    private sealed class Session
    {
        public string Refresh { get; set; }
        public string Token { get; set; }
        public long LastSeen { get; set; }
    }

    private static readonly byte[] Entropy = Encoding.UTF8.GetBytes("CONSTA-Optimise.session.v2");
    private static string FilePath => Path.Combine(AppConfig.DataDir, "session.dat");
    private static Session _s;

    public static TokenInfo Current { get; private set; }
    public static string RefreshToken => _s?.Refresh;
    /// <summary>Tokenul semnat curent (îl citește și add-on-ul CONSTA Shaders, ca să verifice accesul).</summary>
    public static string Token => _s?.Token;
    public static bool HasSession => !string.IsNullOrEmpty(_s?.Refresh);
    public static event Action Changed;

    // ---------------- token ----------------
    private static byte[] B64U(string s)
    {
        s = s.Replace('-', '+').Replace('_', '/');
        return Convert.FromBase64String(s.PadRight(s.Length + (4 - s.Length % 4) % 4, '='));
    }

    public static TokenInfo Verify(string token, bool checkExpiry = true)
    {
        try
        {
            var parts = token?.Split('.');
            if (parts == null || parts.Length != 2) return null;
            using var ecdsa = ECDsa.Create();
            ecdsa.ImportSubjectPublicKeyInfo(Convert.FromBase64String(AppConfig.PublicKey), out _);
            if (!ecdsa.VerifyData(Encoding.ASCII.GetBytes(parts[0]), B64U(parts[1]), HashAlgorithmName.SHA256, DSASignatureFormat.IeeeP1363FixedFieldConcatenation))
                return null;
            var j = JsonDocument.Parse(B64U(parts[0])).RootElement;
            string S(string n) => j.TryGetProperty(n, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
            long L(string n) => j.TryGetProperty(n, out var v) && v.ValueKind == JsonValueKind.Number ? v.GetInt64() : 0;
            var t = new TokenInfo
            {
                Uid = S("uid"), Email = S("email"), Name = S("name"), Role = S("role"), LicenseId = S("lid"),
                LicenseExpires = L("lexp"), MachineId = S("mid"), IssuedAt = L("iat"), Expires = L("exp"), IsTrial = L("tr") == 1, HasCloth = L("cs") == 1, HasShaders = L("sh") == 1,
            };
            if (t.MachineId != MachineId.Current) return null;
            if (checkExpiry)
            {
                long now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
                if (t.Expires < now) return null;
                if (t.LicenseExpires != 0 && t.LicenseExpires < now) return null;
            }
            return t;
        }
        catch { return null; }
    }

    // ---------------- stocare ----------------
    private static void Load()
    {
        try
        {
            if (!File.Exists(FilePath)) { _s = null; return; }
            byte[] raw = ProtectedData.Unprotect(File.ReadAllBytes(FilePath), Entropy, DataProtectionScope.CurrentUser);
            _s = JsonSerializer.Deserialize<Session>(raw);
        }
        catch { _s = null; }
    }

    private static void Save()
    {
        try
        {
            if (_s == null) { File.Delete(FilePath); return; }
            File.WriteAllBytes(FilePath, ProtectedData.Protect(JsonSerializer.SerializeToUtf8Bytes(_s), Entropy, DataProtectionScope.CurrentUser));
        }
        catch { }
    }

    private static void SetToken(string token)
    {
        _s.Token = token;
        _s.LastSeen = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        Current = Verify(token);
        Save();
        Changed?.Invoke();
    }

    // ---------------- API ----------------
    /// <summary>Pornire fără internet: sesiune salvată + token valid + ceasul nu a fost dat înapoi.</summary>
    public static bool TryRestoreOffline()
    {
        Load();
        if (_s == null) return false;
        long now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        if (_s.LastSeen - now > 2 * 86400000L) return false; // ceas dat înapoi
        var t = Verify(_s.Token);
        if (t == null) return false;
        Current = t;
        _s.LastSeen = Math.Max(_s.LastSeen, now);
        Save();
        return true;
    }

    public static async Task<(AuthOutcome outcome, string message)> LoginAsync(string email, string password)
    {
        var r = await ApiClient.PostAsync("/api/app/login", new
        {
            email = email.Trim(), password, machineId = MachineId.Current, machineName = Environment.MachineName, version = AppConfig.VersionText,
        });
        if (r.Offline) return (AuthOutcome.Offline, Loc.T("api.offline"));
        if (!r.Ok) return (AuthOutcome.Rejected, r.Message);
        string token = r.Str("token"), refresh = r.Str("refreshToken");
        if (Verify(token) == null) return (AuthOutcome.Rejected, Loc.T("login.badtoken"));
        _s = new Session { Refresh = refresh };
        SetToken(token);
        return (AuthOutcome.Ok, null);
    }

    public static async Task<(AuthOutcome outcome, string message)> RefreshAsync()
    {
        if (_s == null) Load();
        if (_s == null) return (AuthOutcome.Rejected, null);
        var r = await ApiClient.PostAsync("/api/app/refresh", new { refreshToken = _s.Refresh, machineId = MachineId.Current, version = AppConfig.VersionText });
        if (r.Offline || r.Status >= 500) return (AuthOutcome.Offline, Loc.T("api.offline"));
        if (!r.Ok)
        {
            _s = null; Current = null; Save(); Changed?.Invoke();
            return (AuthOutcome.Rejected, r.Message);
        }
        string token = r.Str("token");
        if (Verify(token) == null) return (AuthOutcome.Rejected, Loc.T("login.badtoken"));
        SetToken(token);
        return (AuthOutcome.Ok, null);
    }

    public static async Task LogoutAsync()
    {
        if (_s?.Refresh != null) await ApiClient.PostAsync("/api/app/logout", new { refreshToken = _s.Refresh });
        _s = null; Current = null; Save();
        Settings.Current.DiscordName = null; Settings.Save();
        try { File.Delete(Path.Combine(AppConfig.DataDir, "discord-avatar.png")); } catch { }
        Changed?.Invoke();
    }
}
