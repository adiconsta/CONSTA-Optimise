// Shaderele CONSTA, scrise de la zero. Se compileaza o singura data, la pornirea jocului.
#pragma once
static const char *kHlsl = R"HLSL(
cbuffer C : register(b0)
{
    float4 p0; // expunere, contrast, zone luminoase, umbre
    float4 p1; // negru estompat, temperatura, nuanta, saturatie
    float4 p2; // vibranta, tonuri de film, claritate, contururi
    float4 p3; // stralucire, vigneta, granulatie, linia inainte/dupa (0..1; <0 = oprita)
    float4 px; // 1/latime, 1/inaltime, latime, inaltime
    float4 misc; // timp, prag stralucire, nopti luminoase (0..1), anti-ceata (0..1)
};
Texture2D tSrc : register(t0);
Texture2D tBlur : register(t1);
Texture2D tBloom : register(t2);
Texture2D tHalf : register(t3);
SamplerState sLin : register(s0);

struct V { float4 pos : SV_Position; float2 uv : TEXCOORD0; };
V VSMain(uint id : SV_VertexID)
{
    V o; o.uv = float2((id << 1) & 2, id & 2);
    o.pos = float4(o.uv * float2(2, -2) + float2(-1, 1), 0, 1);
    return o;
}

static const float3 LUM = float3(0.2126, 0.7152, 0.0722);
float luma(float3 c) { return dot(c, LUM); }

float hash(float2 p)
{
    float3 q = frac(float3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return frac((q.x + q.y) * q.z);
}

// ---- blur in piramida (dual Kawase): ieftin si fara dungi ----
float4 PSDown(V i) : SV_Target
{
    float2 h = px.xy * 0.5;
    float3 s = tSrc.Sample(sLin, i.uv).rgb * 4.0;
    s += tSrc.Sample(sLin, i.uv - h).rgb;
    s += tSrc.Sample(sLin, i.uv + h).rgb;
    s += tSrc.Sample(sLin, i.uv + float2(h.x, -h.y)).rgb;
    s += tSrc.Sample(sLin, i.uv + float2(-h.x, h.y)).rgb;
    s /= 8.0;
    if (misc.y > 0.0) // stralucirea porneste doar din zonele cu adevarat luminoase
    {
        float m = max(s.r, max(s.g, s.b));
        s *= smoothstep(misc.y, misc.y + 0.25, m);
    }
    return float4(s, 1);
}
float4 PSUp(V i) : SV_Target
{
    float2 h = px.xy * 0.5;
    float3 s = tSrc.Sample(sLin, i.uv + float2(-h.x * 2, 0)).rgb;
    s += tSrc.Sample(sLin, i.uv + float2(-h.x, h.y)).rgb * 2;
    s += tSrc.Sample(sLin, i.uv + float2(0, h.y * 2)).rgb;
    s += tSrc.Sample(sLin, i.uv + float2(h.x, h.y)).rgb * 2;
    s += tSrc.Sample(sLin, i.uv + float2(h.x * 2, 0)).rgb;
    s += tSrc.Sample(sLin, i.uv + float2(h.x, -h.y)).rgb * 2;
    s += tSrc.Sample(sLin, i.uv + float2(0, -h.y * 2)).rgb;
    s += tSrc.Sample(sLin, i.uv + float2(-h.x, -h.y)).rgb * 2;
    return float4(s / 12.0, 1);
}

// ---- culoare ----
float4 PSGrade(V i) : SV_Target
{
    float3 src = tSrc.Sample(sLin, i.uv).rgb;
    float3 c = src;

    // contururi: unsharp limitat la vecinii directi, ca sa nu apara halouri albe
    if (p2.w > 0.0)
    {
        float3 n = tSrc.Sample(sLin, i.uv + float2(0, -px.y)).rgb;
        float3 s = tSrc.Sample(sLin, i.uv + float2(0, px.y)).rgb;
        float3 e = tSrc.Sample(sLin, i.uv + float2(px.x, 0)).rgb;
        float3 w = tSrc.Sample(sLin, i.uv + float2(-px.x, 0)).rgb;
        float3 lo = min(c, min(min(n, s), min(e, w)));
        float3 hi = max(c, max(max(n, s), max(e, w)));
        float d = luma(c * 4.0 - n - s - e - w);
        c = clamp(c + d * p2.w * 0.55, lo - 0.04, hi + 0.04);
    }
    // claritate: contrast local in tonurile medii
    if (abs(p2.z) > 0.001)
    {
        float lb = luma(tBlur.Sample(sLin, i.uv).rgb);
        float lc = luma(c);
        float mid = 1.0 - pow(abs(lc * 2.0 - 1.0), 2.0);
        float d = clamp(lc - lb, -0.25, 0.25);
        c += d * p2.z * 0.75 * (0.25 + 0.75 * mid);
    }
    // anti-ceata: estimeaza cat din fiecare pixel e „voal” de ceata (canalul intunecat, ca la Dehaze din Lightroom) si il scoate.
    // Estimarea se face la jumatate de rezolutie, ca marginile copacilor si cladirilor sa nu ramana cu un halou de ceata.
    if (misc.w > 0.0)
    {
        float3 A = 0.0; // culoarea cetii: media zonei de sus a imaginii (cer / orizont)
        [unroll] for (int y = 0; y < 2; y++) [unroll] for (int x = 0; x < 4; x++) A += tBlur.SampleLevel(sLin, float2((x + 0.5) / 4.0, 0.10 + y * 0.15), 0).rgb;
        A = clamp(A / 8.0, 0.12, 0.95);
        float3 h = tHalf.Sample(sLin, i.uv).rgb;
        float dark = saturate(min(min(h.r / A.r, h.g / A.g), h.b / A.b));
        float t = max(1.0 - misc.w * 0.95 * dark, 0.30);
        float3 J = (c - A) / t + A;
        float Jl = luma(J);
        J = Jl + (J - Jl) * lerp(0.55, 1.0, t); // fara cer albastru „ars”: culoarea creste mai putin decat contrastul
        J = J < 0.85 ? J : 0.85 + 0.15 * (1.0 - exp(-(J - 0.85) / 0.15)); // zapada si luminile nu se ard
        c = J;
    }
    c = saturate(c);

    // lumina se calculeaza in spatiu liniar
    float3 l = pow(c, 2.2);
    if (p3.x > 0.0) l += pow(saturate(tBloom.Sample(sLin, i.uv).rgb), 2.2) * p3.x * 0.85;
    l *= exp2(p0.x * 1.6);
    if (misc.z > 0.0) // nopti mai luminoase: doar cand scena e intunecata, ziua nu schimba nimic
    {
        float avg = 0.0;
        [unroll] for (int y = 0; y < 4; y++) [unroll] for (int x = 0; x < 4; x++) avg += luma(tBlur.SampleLevel(sLin, float2((x + 0.5) / 4.0, (y + 0.5) / 4.0), 0).rgb);
        float k = misc.z * saturate((0.30 - avg / 16.0) / 0.22);
        l = l * exp2(k * 1.7) + k * 0.010;
    }
    float3 wb = float3(1.0 + p1.y * 0.26 + p1.z * 0.07, 1.0 + p1.y * 0.03 - p1.z * 0.14, 1.0 - p1.y * 0.30 + p1.z * 0.10);
    l *= wb / luma(wb);
    // umar lin la alb: zonele luminoase nu se ard brusc
    l = l < 0.8 ? l : 0.8 + 0.2 * (1.0 - exp(-(l - 0.8) / 0.2));
    c = pow(saturate(l), 1.0 / 2.2);

    float Y = luma(c);
    float hiMask = smoothstep(0.45, 1.0, Y), shMask = 1.0 - smoothstep(0.0, 0.5, Y);
    c += c * p0.z * 0.32 * hiMask;
    c += (p0.w > 0.0 ? (0.06 + c) : c) * p0.w * 0.55 * shMask;
    c = saturate(c);

    // curba in S in jurul griului mediu
    float3 scurve = c * c * (3.0 - 2.0 * c);
    c = p0.y >= 0.0 ? lerp(c, scurve, p0.y) : lerp(c, 0.5 + (c - 0.5) * 0.45, -p0.y);

    // tonuri de film: plus = turcoaz in umbre / portocaliu in lumini, minus = violet / cyan
    if (abs(p2.y) > 0.001)
    {
        float y2 = luma(c);
        float3 sh = p2.y > 0.0 ? float3(-0.075, 0.018, 0.060) : float3(0.045, -0.040, 0.090);
        float3 hi = p2.y > 0.0 ? float3(0.075, 0.020, -0.070) : float3(-0.030, 0.030, 0.060);
        c += abs(p2.y) * (sh * (1.0 - smoothstep(0.0, 0.62, y2)) * smoothstep(0.0, 0.10, y2) + hi * smoothstep(0.35, 0.95, y2) * (1.0 - smoothstep(0.92, 1.0, y2)));
    }

    float y3 = luma(c);
    float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
    c = y3 + (c - y3) * max(0.0, (1.0 + p1.w) * (1.0 + p2.x * (1.0 - saturate(sat * 1.4)) * 0.9));
    c = c * (1.0 - p1.x * 0.20) + p1.x * 0.11;

    if (p3.y > 0.0)
    {
        float2 q = (i.uv - 0.5) * float2(lerp(1.0, px.z / px.w, 0.35), 1.0);
        c *= 1.0 - p3.y * 0.85 * smoothstep(0.28, 0.95, length(q) * 1.25);
    }
    if (p3.z > 0.0)
    {
        float g = hash(floor(i.uv * px.zw) + frac(misc.x) * 917.0) - 0.5;
        c += g * p3.z * 0.16 * (1.0 - 0.6 * luma(saturate(c)));
    }
    c += (hash(i.pos.xy) - 0.5) / 255.0; // ascunde treptele din cer

    if (p3.w >= 0.0 && i.uv.x < p3.w) c = src;
    return float4(saturate(c), 1);
}
)HLSL";
