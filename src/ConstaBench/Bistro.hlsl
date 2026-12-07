// CONSTA Bench · scena Bistro (Amazon Lumberyard Bistro, ORCA, CC BY 4.0), randată în timp real cu DirectX 11.
// Materiale PBR simplificate (culoare, normale, rugozitate / metal, emisiv), soare cu umbre (PCF), lumini de noapte, ceață, cer procedural.

cbuffer Frame : register(b0)
{
    row_major float4x4 ViewProj;
    row_major float4x4 InvViewProj;
    row_major float4x4 ShadowVP;
    float4 CamPos_Time;
    float4 SunDir_Int;        // direcția SPRE soare, intensitatea
    float4 SunCol_Night;      // culoarea soarelui, 1 = noapte
    float4 AmbSky_Fog;        // ambient de sus, densitatea ceții
    float4 AmbGround_Shadow;  // ambient de jos, umbre pornite
    float4 Res_Stage_Fps;     // rezoluție, etapa, FPS afișat
    float4 Prog_Fade_Lights_Exp; // progres, fade, câte lumini, expunere
    float4 Opts;              // normale pornite, texel umbră, raza PCF, emisiv
    float4 FogCol;
    float4 PostA;             // eșantioane AO, pași volumetrici, eșantioane bloom, intensitate volumetrică
    float4 PostB;             // raza AO, prag bloom, intensitate bloom, MSAA (adâncimea e multisample)
    float4 Screen;            // rezoluția ecranului (afișajul și scalarea imaginii de test)
};

cbuffer Obj : register(b1)
{
    row_major float4x4 World;
    float4 Tint;
};

cbuffer Lights : register(b2)
{
    float4 LPos[64];   // xyz, raza
    float4 LCol[64];   // culoare, intensitate
};

cbuffer Mat : register(b3)
{
    float4 MatFlags;   // alpha test, are normale, are specular, are emisiv
    float4 MatKind;    // sticlă
};

Texture2D TBase : register(t0);
Texture2D TNorm : register(t1);
Texture2D TSpec : register(t2);
Texture2D TEmis : register(t3);
Texture2D<float> TShadow : register(t4);
Texture2D TScene : register(t5);
Texture2D<float> TDepth : register(t6);
Texture2DMS<float> TDepthMS : register(t7);
SamplerState SWrap : register(s0);
SamplerComparisonState SShadow : register(s1);
SamplerState SLinear : register(s2);

static const float PI = 3.14159265;
static const int STAGES = 4;

struct VIn { float3 pos : POSITION; float2 nrm : NORMAL; float2 uv : TEXCOORD0; };
struct VOut { float4 pos : SV_Position; float3 wpos : TEXCOORD0; float3 nrm : TEXCOORD1; float2 uv : TEXCOORD2; };

float3 octDecode(float2 e)
{
    float3 n = float3(e, 1.0 - abs(e.x) - abs(e.y));
    float t = saturate(-n.z);
    n.x += n.x >= 0 ? -t : t;
    n.y += n.y >= 0 ? -t : t;
    return normalize(n);
}

VOut VS(VIn i)
{
    VOut o;
    float4 wp = mul(float4(i.pos, 1), World);
    o.wpos = wp.xyz;
    o.pos = mul(wp, ViewProj);
    o.nrm = normalize(mul(float4(octDecode(i.nrm), 0), World).xyz);
    o.uv = i.uv;
    return o;
}

// ---------------- umbre ----------------
struct SOut { float4 pos : SV_Position; float2 uv : TEXCOORD0; };
SOut VSShadow(VIn i)
{
    SOut o;
    o.pos = mul(mul(float4(i.pos, 1), World), ShadowVP);
    o.uv = i.uv;
    return o;
}
void PSShadowAlpha(SOut i)
{
    clip(TBase.Sample(SWrap, i.uv).a - 0.5);
}

float shadowAt(float3 wpos, float3 n)
{
    if (AmbGround_Shadow.w < 0.5) return 1.0;
    float4 sp = mul(float4(wpos + n * 0.06, 1), ShadowVP);
    float3 uvz = sp.xyz / sp.w;
    float2 uv = uvz.xy * float2(0.5, -0.5) + 0.5;
    if (any(uv < 0) || any(uv > 1) || uvz.z > 1) return 1.0;
    float texel = Opts.y, sum = 0, cnt = 0;
    int r = (int)Opts.z;
    [loop] for (int y = -r; y <= r; y++)
        [loop] for (int x = -r; x <= r; x++)
        {
            sum += TShadow.SampleCmpLevelZero(SShadow, uv + float2(x, y) * texel, uvz.z - 0.0008);
            cnt += 1;
        }
    return sum / cnt;
}

// ---------------- lumină ----------------
float D_GGX(float nh, float a) { float a2 = a * a; float d = nh * nh * (a2 - 1) + 1; return a2 / (PI * d * d + 1e-5); }
float3 F_Schlick(float3 f0, float vh) { return f0 + (1 - f0) * pow(1 - vh, 5); }

float3 shade(float3 base, float rough, float metal, float3 n, float3 v, float3 l, float3 radiance)
{
    float3 h = normalize(l + v);
    float nl = saturate(dot(n, l)), nv = saturate(dot(n, v)) + 1e-3, nh = saturate(dot(n, h)), vh = saturate(dot(v, h));
    float a = max(rough * rough, 0.02);
    float3 f0 = lerp(0.04, base, metal);
    float3 F = F_Schlick(f0, vh);
    float k = (a + 1) * (a + 1) / 8;
    float G = (nl / (nl * (1 - k) + k)) * (nv / (nv * (1 - k) + k));
    float3 spec = D_GGX(nh, a) * F * G / (4 * nl * nv + 1e-4);
    float3 diff = (1 - F) * (1 - metal) * base / PI;
    return (diff + spec) * radiance * nl;
}

float3 skyColor(float3 rd)
{
    float3 sun = SunDir_Int.xyz;
    float night = SunCol_Night.w;
    float h = saturate(rd.y * 0.5 + 0.5);
    float3 dayTop = float3(0.22, 0.42, 0.78), dayHor = float3(0.70, 0.78, 0.86);
    float3 nightTop = float3(0.006, 0.010, 0.030), nightHor = float3(0.05, 0.045, 0.06);
    float3 c = lerp(lerp(dayHor, dayTop, pow(h, 0.7)), lerp(nightHor, nightTop, pow(h, 0.6)), night);
    // apus: zona din jurul soarelui se încălzește
    float sd = saturate(dot(rd, sun));
    c += SunCol_Night.rgb * (pow(sd, 8) * 0.35 + pow(sd, 900) * 18) * (1 - night);
    if (night > 0.5 && rd.y > 0)
    {
        float2 g = floor(rd.xz / (rd.y + 0.3) * 260);
        float s = frac(sin(dot(g, float2(12.9898, 78.233))) * 43758.5453);
        c += step(0.9975, s) * 0.8 * saturate(rd.y * 3);
        c += float3(0.6, 0.65, 0.8) * pow(saturate(dot(rd, normalize(float3(-0.4, 0.5, 0.6)))), 2000) * 4; // luna
    }
    return c;
}

float3 cotangentNormal(float3 n, float3 p, float2 uv, float3 tn)
{
    float3 dp1 = ddx(p), dp2 = ddy(p);
    float2 du1 = ddx(uv), du2 = ddy(uv);
    float3 dp2perp = cross(dp2, n), dp1perp = cross(n, dp1);
    float3 t = dp2perp * du1.x + dp1perp * du2.x;
    float3 b = dp2perp * du1.y + dp1perp * du2.y;
    float inv = rsqrt(max(dot(t, t), dot(b, b)) + 1e-12);
    float3x3 tbn = float3x3(t * inv, b * inv, n);
    return normalize(mul(tn, tbn));
}

float4 litPixel(VOut i, bool front)
{
    float4 base = TBase.Sample(SWrap, i.uv);
    if (MatFlags.x > 0.5) clip(base.a - 0.5);
    float3 n = normalize(i.nrm);
    if (!front) n = -n;
    if (MatFlags.y > 0.5 && Opts.x > 0.5)
    {
        float2 t = TNorm.Sample(SWrap, i.uv).rg * 2 - 1;
        float3 tn = float3(t, sqrt(saturate(1 - dot(t, t))));
        n = cotangentNormal(n, i.wpos, i.uv, tn);
    }
    float rough = 0.7, metal = 0.0, ao = 1.0;
    if (MatFlags.z > 0.5) { float3 s = TSpec.Sample(SWrap, i.uv).rgb; rough = clamp(s.g, 0.05, 1); metal = s.b; }

    float3 v = normalize(CamPos_Time.xyz - i.wpos);
    float3 l = SunDir_Int.xyz;
    float3 col = shade(base.rgb, rough, metal, n, v, l, SunCol_Night.rgb * SunDir_Int.w) * shadowAt(i.wpos, n);
    float3 amb = lerp(AmbGround_Shadow.rgb, AmbSky_Fog.rgb, n.y * 0.5 + 0.5);
    col += amb * base.rgb * (1 - metal * 0.7) * ao;

    int lc = (int)Prog_Fade_Lights_Exp.z;
    [loop] for (int k = 0; k < lc; k++)
    {
        float3 d = LPos[k].xyz - i.wpos;
        float dist2 = dot(d, d), r = LPos[k].w;
        if (dist2 > r * r) continue;
        float fall = saturate(1 - dist2 * dist2 / (r * r * r * r));
        fall = fall * fall / (dist2 + 1);
        col += shade(base.rgb, rough, metal, n, v, d * rsqrt(dist2), LCol[k].rgb * LCol[k].w * fall);
    }
    if (MatFlags.w > 0.5) col += TEmis.Sample(SWrap, i.uv).rgb * Opts.w;

    float dist = length(CamPos_Time.xyz - i.wpos);
    float fog = 1 - exp(-dist * AmbSky_Fog.w);
    col = lerp(col, FogCol.rgb, fog);
    return float4(col, base.a);
}

float3 tonemap(float3 c)
{
    c *= Prog_Fade_Lights_Exp.w;
    c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); // ACES (aproximare)
    return pow(saturate(c), 1 / 2.2) * (1 - Prog_Fade_Lights_Exp.y);
}

float4 PS(VOut i, bool front : SV_IsFrontFace) : SV_Target
{
    return float4(tonemap(litPixel(i, front).rgb), 1);
}

// sticla: reflexie a cerului, semitransparentă
float4 PSGlass(VOut i, bool front : SV_IsFrontFace) : SV_Target
{
    float3 n = normalize(i.nrm); if (!front) n = -n;
    float3 v = normalize(CamPos_Time.xyz - i.wpos);
    float fr = 0.08 + 0.92 * pow(1 - saturate(dot(n, v)), 5);
    float3 refl = skyColor(reflect(-v, n)) * (0.6 + 0.4 * (1 - SunCol_Night.w));
    float3 inside = SunCol_Night.w > 0.5 ? float3(0.9, 0.55, 0.25) * 0.6 : float3(0.05, 0.06, 0.07);
    float3 c = lerp(inside, refl, saturate(fr + 0.35));
    float dist = length(CamPos_Time.xyz - i.wpos);
    c = lerp(c, FogCol.rgb, 1 - exp(-dist * AmbSky_Fog.w));
    return float4(tonemap(c), 0.55 + fr * 0.4);
}

// ---------------- cerul ----------------
struct FOut { float4 pos : SV_Position; float2 uv : TEXCOORD0; };
FOut VSFull(uint id : SV_VertexID)
{
    FOut o;
    float2 uv = float2((id << 1) & 2, id & 2);
    o.pos = float4(uv * float2(2, -2) + float2(-1, 1), 0, 1);
    o.uv = uv;
    return o;
}

float4 PSSky(FOut i) : SV_Target
{
    float2 ndc = i.uv * float2(2, -2) + float2(-1, 1);
    float4 w = mul(float4(ndc, 1, 1), InvViewProj);
    float3 rd = normalize(w.xyz / w.w - CamPos_Time.xyz);
    return float4(tonemap(skyColor(rd)), 1);
}

// ---------------- afișajul (FPS în colț, etapele în dreapta sus, progres jos) ----------------
float segDist(float2 p, float2 a, float2 b) { float2 pa = p - a, ba = b - a; float h = saturate(dot(pa, ba) / dot(ba, ba)); return length(pa - ba * h); }
static const int DIG[10] = { 63, 6, 91, 79, 102, 109, 125, 7, 127, 111 };
float sevenSeg(float2 p, int m)
{
    float d = 1e3;
    float2 A = float2(0.06, 0.06), B = float2(0.54, 0.06), C = float2(0.54, 0.5), D = float2(0.54, 0.94), E = float2(0.06, 0.94), F = float2(0.06, 0.5);
    if (m & 1)  d = min(d, segDist(p, A, B));
    if (m & 2)  d = min(d, segDist(p, B, C));
    if (m & 4)  d = min(d, segDist(p, C, D));
    if (m & 8)  d = min(d, segDist(p, E, D));
    if (m & 16) d = min(d, segDist(p, F, E));
    if (m & 32) d = min(d, segDist(p, A, F));
    if (m & 64) d = min(d, segDist(p, F, C));
    return d;
}

float4 PSHud(FOut i) : SV_Target
{
    float2 res = Screen.xy, px = i.uv * res;
    float stage = Res_Stage_Fps.z;
    float4 o = float4(0, 0, 0, 0);
    // progresul etapei
    if (px.y > res.y - max(3.0, res.y * 0.003) && i.uv.x < Prog_Fade_Lights_Exp.x) o = float4(0.04, 0.52, 1.0, 0.95);
    // pătrățelele etapelor
    if (stage > 0.5)
    {
        float sz = max(14.0, res.y * 0.016), gap = sz * 0.6;
        float2 org = float2(res.x - (sz + gap) * STAGES - sz, sz * 1.4);
        [unroll] for (int k = 0; k < STAGES; k++)
        {
            float2 a = org + float2(k * (sz + gap), 0), b = a + sz;
            if (all(px >= a) && all(px <= b))
                o = k + 1 == stage ? float4(0.04, 0.52, 1.0, 1) : k + 1 < stage ? float4(0.85, 0.9, 1, 0.95) : float4(0.1, 0.12, 0.16, 0.7);
        }
    }
    // FPS
    float sz = max(22.0, res.y * 0.03);
    float2 org = float2(sz * 1.1, sz * 1.0);
    float2 bmin = org - sz * 0.5, bmax = org + float2(sz * 0.75 * 8.0, sz) + sz * 0.5;
    if (all(px > bmin) && all(px < bmax))
    {
        o = float4(0.02, 0.025, 0.04, 0.7);
        float2 q = (px - org) / sz;
        if (q.y >= 0 && q.y <= 1 && q.x >= 0 && q.x <= 6.0)
        {
            int idx = (int)floor(q.x / 0.75);
            float2 c = float2(q.x - idx * 0.75, q.y);
            int fps = (int)round(Res_Stage_Fps.w), m = 0;
            if (idx == 0) m = 113; else if (idx == 1) m = 115; else if (idx == 2) m = 109;
            else if (idx >= 4 && fps > 0)
            {
                int digits = fps >= 1000 ? 4 : fps >= 100 ? 3 : fps >= 10 ? 2 : 1;
                int nn = idx - 4;
                if (nn < digits)
                {
                    int dv = fps, pw = digits - 1 - nn;
                    [unroll] for (int k2 = 0; k2 < 3; k2++) if (k2 < pw) dv /= 10;
                    m = DIG[dv % 10];
                }
            }
            if (m != 0)
            {
                float a = 1.0 - smoothstep(0.05, 0.085, sevenSeg(c, m));
                float3 tc = idx < 3 ? float3(0.45, 0.72, 1.0) : float3(1, 1, 1);
                o = float4(lerp(o.rgb, tc, a), max(o.a, a));
            }
        }
    }
    clip(o.a - 0.01);
    return o;
}

// ---------------- post-procesare: umbră ambientală (SSAO), raze de lumină volumetrice, bloom ----------------
float hash21(float2 p) { float3 p3 = frac(float3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return frac((p3.x + p3.y) * p3.z); }

float depthAt(int2 px)
{
    px = clamp(px, int2(0, 0), int2(Res_Stage_Fps.xy) - 1);
    return PostB.w > 0.5 ? TDepthMS.Load(px, 0) : TDepth.Load(int3(px, 0));
}
float3 worldAt(int2 px, float d)
{
    float2 ndc = float2((px.x + 0.5) / Res_Stage_Fps.x * 2 - 1, 1 - (px.y + 0.5) / Res_Stage_Fps.y * 2);
    float4 w = mul(float4(ndc, d, 1), InvViewProj);
    return w.xyz / w.w;
}
float shadowVis(float3 p)
{
    if (AmbGround_Shadow.w < 0.5) return 1.0;
    float4 sp = mul(float4(p, 1), ShadowVP);
    float3 uvz = sp.xyz / sp.w;
    float2 uv = uvz.xy * float2(0.5, -0.5) + 0.5;
    if (any(uv < 0) || any(uv > 1) || uvz.z > 1) return 1.0;
    return TShadow.SampleCmpLevelZero(SShadow, uv, uvz.z - 0.001);
}

float4 PSPost(FOut i) : SV_Target
{
    int2 px = int2(i.pos.xy);
    float3 col = TScene.Load(int3(px, 0)).rgb;
    float d = depthAt(px);
    bool sky = d >= 0.99999;
    float3 cam = CamPos_Time.xyz;
    float3 wp = worldAt(px, d);
    float rnd = hash21(float2(px) + frac(CamPos_Time.w) * 17.0);
    float3 add = 0;

    // umbră ambientală: câte puncte din jurul pixelului sunt acoperite de geometrie
    int aoN = (int)PostA.x;
    if (!sky && aoN > 0)
    {
        float3 wx = worldAt(px + int2(1, 0), depthAt(px + int2(1, 0)));
        float3 wy = worldAt(px + int2(0, 1), depthAt(px + int2(0, 1)));
        float3 n = normalize(cross(wy - wp, wx - wp));
        if (dot(n, cam - wp) < 0) n = -n;
        float R = PostB.x, occ = 0;
        [loop] for (int k = 0; k < aoN; k++)
        {
            float t = (k + rnd) / aoN;
            float phi = (k + rnd * 7.0) * 2.39996, z = 1 - 2 * frac(t * 0.618 + rnd);
            float rr = sqrt(saturate(1 - z * z));
            float3 dir = float3(cos(phi) * rr, z, sin(phi) * rr);
            if (dot(dir, n) < 0) dir = -dir;
            float3 sp = wp + (dir * lerp(0.15, 1.0, t * t) + n * 0.03) * R;
            float4 c = mul(float4(sp, 1), ViewProj);
            float2 uv = c.xy / c.w * float2(0.5, -0.5) + 0.5;
            if (any(uv < 0) || any(uv > 1)) continue;
            int2 spx = int2(uv * Res_Stage_Fps.xy);
            float3 scene = worldAt(spx, depthAt(spx));
            float ds = length(sp - cam), dsc = length(scene - cam);
            if (dsc < ds - 0.03) occ += saturate(R / max(length(scene - wp), 1e-3));
        }
        col *= 1 - saturate(occ / aoN) * 0.75;
    }

    // raze volumetrice: ziua soarele prin ceață (cu umbre), noaptea lumina felinarelor în aer
    int vs = (int)PostA.y;
    if (vs > 0)
    {
        float3 end = sky ? cam + normalize(wp - cam) * 90 : wp;
        float3 rd = normalize(end - cam);
        float L = min(length(end - cam), 90), stepLen = L / vs;
        float cosT = dot(rd, SunDir_Int.xyz), g = 0.55;
        float phase = (1 - g * g) / (4 * PI * pow(1 + g * g - 2 * g * cosT, 1.5));
        float3 sum = 0;
        int lc = (int)Prog_Fade_Lights_Exp.z;
        [loop] for (int k = 0; k < vs; k++)
        {
            float3 p = cam + rd * (k + rnd) * stepLen;
            float3 s = SunCol_Night.rgb * SunDir_Int.w * shadowVis(p) * phase;
            [loop] for (int l = 0; l < lc; l++)
            {
                float3 dl = LPos[l].xyz - p;
                float d2 = dot(dl, dl);
                if (d2 < 25) s += LCol[l].rgb * LCol[l].w * 0.08 / (d2 + 0.6);
            }
            sum += s * stepLen;
        }
        add += sum * PostA.w * 0.02;
    }

    // bloom: strălucirea luminilor puternice
    int bt = PostB.z > 0 ? (int)PostA.z : 0;
    if (bt > 0)
    {
        float radius = Res_Stage_Fps.y * 0.02, wsum = 0;
        float3 acc = 0;
        [loop] for (int k = 0; k < bt; k++)
        {
            float a = (k + rnd) * 2.39996, r = radius * sqrt((k + 0.5) / bt);
            int2 q = clamp(px + int2(cos(a) * r, sin(a) * r), int2(0, 0), int2(Res_Stage_Fps.xy) - 1);
            float3 c = TScene.Load(int3(q, 0)).rgb;
            float b = max(0, max(c.r, max(c.g, c.b)) - PostB.y);
            acc += c * b; wsum += 1;
        }
        add += acc / wsum * PostB.z;
    }
    col += add * (1 - Prog_Fade_Lights_Exp.y);
    return float4(saturate(col), 1);
}

// imaginea de test (la rezoluția nivelului ales) scalată pe ecran
float4 PSBlit(FOut i) : SV_Target
{
    return float4(TScene.SampleLevel(SLinear, i.uv, 0).rgb, 1);
}
