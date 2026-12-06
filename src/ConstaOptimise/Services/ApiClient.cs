using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

public sealed class ApiResult
{
    /// <summary>0 = fără conexiune.</summary>
    public int Status { get; init; }
    public JsonElement Body { get; init; }
    public bool Ok => Status >= 200 && Status < 300;
    public bool Offline => Status == 0;
    public string Error => Body.ValueKind == JsonValueKind.Object && Body.TryGetProperty("error", out var e) ? e.GetString() : null;
    public string Message => Body.ValueKind == JsonValueKind.Object && Body.TryGetProperty("message", out var m) ? m.GetString()
        : Offline ? Loc.T("api.offline") : Loc.T("api.error");
    public string Str(string name) => Body.ValueKind == JsonValueKind.Object && Body.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
    public bool Bool(string name) => Body.ValueKind == JsonValueKind.Object && Body.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.True;
    public long Num(string name) => Body.ValueKind == JsonValueKind.Object && Body.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Number ? v.GetInt64() : 0;
}

public static class ApiClient
{
    public static readonly HttpClient Http = CreateClient();

    private static HttpClient CreateClient()
    {
        var c = new HttpClient { BaseAddress = new Uri(AppConfig.ApiBase), Timeout = TimeSpan.FromSeconds(20) };
        c.DefaultRequestHeaders.UserAgent.ParseAdd($"CONSTA-Optimise/{AppConfig.VersionText}");
        return c;
    }

    private static async Task<ApiResult> Send(HttpRequestMessage req)
    {
        req.Headers.AcceptLanguage.ParseAdd(Loc.I.Lang);
        try
        {
            using var res = await Http.SendAsync(req);
            string text = await res.Content.ReadAsStringAsync();
            JsonElement body = default;
            try { body = JsonDocument.Parse(string.IsNullOrWhiteSpace(text) ? "{}" : text).RootElement.Clone(); } catch { }
            return new ApiResult { Status = (int)res.StatusCode, Body = body };
        }
        catch { return new ApiResult { Status = 0 }; }
    }

    public static Task<ApiResult> PostAsync(string path, object payload, string bearer = null)
    {
        var req = new HttpRequestMessage(HttpMethod.Post, path)
        {
            Content = new StringContent(JsonSerializer.Serialize(payload ?? new { }), Encoding.UTF8, "application/json"),
        };
        if (bearer != null) req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", bearer);
        return Send(req);
    }

    public static Task<ApiResult> GetAsync(string path) => Send(new HttpRequestMessage(HttpMethod.Get, path));
}
