<#  CONSTA Shaders: instalare / dezinstalare pentru FiveM (Legacy).
    - descarca ReShade de pe reshade.me si ii verifica semnatura (SHA-256)
    - pune totul in folderul oficial "plugins"; nu modifica fisierele jocului
    - tot ce inlocuieste ajunge intai in backup #>
param([string]$FiveMApp, [switch]$Uninstall, [switch]$Dev, [switch]$Yes)
$ErrorActionPreference = "Stop"; $ProgressPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ReShadeUrl = "https://reshade.me/downloads/ReShade_Setup_6.9.1_Addon.exe"
$ReShadeSha = "BBC176D567B1C4F68B91F1362FB24F3F607104A494F431D99427C2D819551F5A"
function Say($t, $c = "Gray") { Write-Host "  $t" -ForegroundColor $c }
function Stop-With($t) { Write-Host ""; Say $t "Yellow"; exit 2 }
function Ask($t) { if ($Yes) { return $true }; return (Read-Host "  $t [D/N]") -match '^(d|da|y|yes)$' }

Write-Host ""; Write-Host "  CONSTA Shaders" -ForegroundColor Cyan; Write-Host ""
if (-not $FiveMApp) {
    $FiveMApp = Join-Path $env:LOCALAPPDATA "FiveM\FiveM.app"
    if (-not (Test-Path $FiveMApp)) { $k = (Get-ItemProperty "HKCU:\Software\CitizenFX\FiveM" -ErrorAction SilentlyContinue)."Last Run Location"; if ($k) { $FiveMApp = $k.TrimEnd('\') } }
}
if (-not (Test-Path (Join-Path $FiveMApp "CitizenFX.ini"))) { Stop-With "Nu găsesc FiveM. Pornește-l o dată până la meniu, închide-l și încearcă din nou." }
if (Get-Process | Where-Object { $_.ProcessName -like "FiveM*" }) { Stop-With "FiveM e pornit. Închide-l și rulează din nou." }
$plugins = Join-Path $FiveMApp "plugins"; $backup = Join-Path $FiveMApp "consta-backup"; $state = Join-Path $backup "instalat.json"

if ($Uninstall) {
    if (-not (Test-Path $state)) { Stop-With "CONSTA Shaders nu e instalat prin acest program." }
    $s = Get-Content $state -Raw | ConvertFrom-Json
    foreach ($n in @("consta-shaders.addon64", "consta-shaders.ini", "consta-fxmap.txt")) { Remove-Item (Join-Path $plugins $n) -ErrorAction SilentlyContinue }
    if ($s.dxgi -eq "nou") { Remove-Item (Join-Path $plugins "dxgi.dll") -ErrorAction SilentlyContinue }
    elseif ($s.dxgi -eq "inlocuit") { Copy-Item (Join-Path $backup "dxgi.dll") (Join-Path $plugins "dxgi.dll") -Force }
    if ($s.ini -eq "nou") { Remove-Item (Join-Path $plugins "ReShade.ini") -ErrorAction SilentlyContinue }
    Remove-Item $state; Say "Gata, am scos CONSTA Shaders și am pus la loc ce era înainte." "Green"; exit 0
}

New-Item -ItemType Directory -Force $plugins, $backup | Out-Null
$src = Join-Path $PSScriptRoot $(if ($Dev) { "consta-shaders-dev.addon64" } else { "consta-shaders.addon64" })
if (-not (Test-Path $src)) { Stop-With "Lipsește $(Split-Path $src -Leaf). Dezarhivează tot pachetul, apoi rulează din nou." }
$old = if (Test-Path $state) { Get-Content $state -Raw | ConvertFrom-Json } else { $null }
$dll = Join-Path $plugins "dxgi.dll"; $ini = Join-Path $plugins "ReShade.ini"
$mode = if ($old) { $old.dxgi } else { "nou" }; $iniMode = if ($old) { $old.ini } else { "nou" }

if (Test-Path (Join-Path $plugins "d3d11.dll")) { Say "Ai și un d3d11.dll în plugins (ENB sau alt pachet grafic). Dacă FiveM nu pornește, mută-l temporar." "Yellow" }

# --- ReShade ---
$tmp = Join-Path ([IO.Path]::GetTempPath()) ("consta-" + [guid]::NewGuid().ToString("N")); New-Item -ItemType Directory $tmp | Out-Null
try {
    Say "Descarc ReShade de pe reshade.me..."
    $exe = Join-Path $tmp "reshade.exe"
    try { Invoke-WebRequest $ReShadeUrl -OutFile $exe -UseBasicParsing -UserAgent "Mozilla/5.0" } catch { Stop-With "Nu am putut descărca ReShade. Verifică internetul și încearcă din nou." }
    if ((Get-FileHash $exe -Algorithm SHA256).Hash -ne $ReShadeSha) { Stop-With "Fișierul descărcat nu e cel verificat de noi, așa că nu îl folosesc." }
    # instalatorul ReShade are o arhiva zip lipita la final
    Add-Type -AssemblyName System.IO.Compression; $bytes = [IO.File]::ReadAllBytes($exe); $latin = [Text.Encoding]::GetEncoding(28591).GetString($bytes); $new = Join-Path $tmp "dxgi.dll"; $at = 0; $ok = $false
    while (-not $ok -and ($at = $latin.IndexOf("PK$([char]3)$([char]4)", $at, [StringComparison]::Ordinal)) -ge 0) {
        try { $z = New-Object IO.Compression.ZipArchive((New-Object IO.MemoryStream -ArgumentList $bytes, $at, ($bytes.Length - $at)), [IO.Compression.ZipArchiveMode]::Read); $e = $z.GetEntry("ReShade64.dll"); if ($e) { $i = $e.Open(); $o = [IO.File]::Create($new); $i.CopyTo($o); $o.Close(); $i.Close(); $ok = $true }; $z.Dispose() } catch { }
        $at++
    }
    if (-not $ok) { Stop-With "Nu am găsit ReShade64.dll în arhiva descărcată." }
    if ((Test-Path $dll) -and (Get-FileHash $dll).Hash -ne (Get-FileHash $new).Hash) {
        if (-not $old -or $old.dxgi -ne "nou") {
            if (-not (Test-Path (Join-Path $backup "dxgi.dll"))) { Copy-Item $dll (Join-Path $backup "dxgi.dll") }
            $mode = "inlocuit"; Say "Aveai deja un dxgi.dll: l-am păstrat în consta-backup."
        }
    } elseif ((Test-Path $dll) -and -not $old) { $mode = "pastrat" }
    Copy-Item $new $dll -Force
} finally { Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue }
if (Test-Path $ini) { if (-not $old) { $iniMode = "pastrat" } } else { Set-Content $ini "[OVERLAY]`r`nTutorialProgress=4`r`n" -Encoding ASCII }
Copy-Item $src (Join-Path $plugins "consta-shaders.addon64") -Force
@{ dxgi = $mode; ini = $iniMode; data = (Get-Date -Format s) } | ConvertTo-Json | Set-Content $state -Encoding UTF8
Say "Fișierele sunt la locul lor." "Green"

# --- acordul cerut de FiveM ---
$cfx = Join-Path $FiveMApp "CitizenFX.ini"; $text = [IO.File]::ReadAllText($cfx)
$line = $null; $rx = 'ReShade5=ID:[0-9a-fA-F]+ acknowledged that ReShade 5\.x has a bug that will lead to game crashes'
Get-ChildItem (Join-Path $FiveMApp "logs") -Filter "CitizenFX_log*.log" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 8 | ForEach-Object { if (-not $line) { $m = Select-String -Path $_.FullName -Pattern $rx | Select-Object -Last 1; if ($m) { $line = $m.Matches[0].Value } } }
if (-not $line -and $text -match $rx) { Say "FiveM are deja acordul pentru ReShade." "Green"; $done = $true }
elseif ($line -and $text.Contains($line)) { Say "FiveM are deja acordul pentru ReShade." "Green"; $done = $true }
elseif ($line) {
    Write-Host ""; Say "FiveM avertizează că versiunile noi de ReShade pot face jocul să se închidă pe unele PC-uri" "Yellow"; Say "și că echipa FiveM nu oferă suport pentru asta. Fără acordul tău, ReShade rămâne blocat." "Yellow"
    if (Ask "Accepți și pornești ReShade în FiveM?") {
        if (-not (Test-Path (Join-Path $backup "CitizenFX.ini"))) { Copy-Item $cfx (Join-Path $backup "CitizenFX.ini") }
        $text = [regex]::Replace($text, '(?m)^ReShade5=.*\r?\n?', '')
        if ($text -match '(?m)^\[Addons\][ \t]*\r?$') { $text = [regex]::Replace($text, '(?m)^\[Addons\][ \t]*\r?$', "[Addons]`r`n$line", 1) } else { $text = $text.TrimEnd() + "`r`n`r`n[Addons]`r`n$line`r`n" }
        [IO.File]::WriteAllText($cfx, $text); $done = $true
    }
}
Write-Host ""
if ($done) { Say "Gata! Pornește FiveM și apasă Insert pentru meniu." "Green" }
elseif ($line) { Say "Ai refuzat, deci meniul nu va apărea. Rulează din nou dacă te răzgândești." "Yellow" }
else { Say "Încă un pas: pornește FiveM până la meniu, închide-l, apoi rulează din nou acest fișier." "Cyan" }
exit 0
