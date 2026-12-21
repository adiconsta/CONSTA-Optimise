# Compileaza CONSTA Shaders (add-on ReShade). Cere Visual Studio 2022 (C++). Iesire: src/ConstaShaders/out
param([switch]$Tests, [string]$TestKey)
$ErrorActionPreference = "Stop"; $root = $PSScriptRoot; $deps = Join-Path $root "deps"; $out = Join-Path $root "out"
New-Item -ItemType Directory -Force $deps, $out | Out-Null
function Get-Source($name, $url, $tag) { $d = Join-Path $deps $name; if (-not (Test-Path $d)) { git clone -q -c advice.detachedHead=false --depth 1 -b $tag $url $d; if ($LASTEXITCODE) { throw "Nu am putut descarca $name" } } }
Get-Source "reshade" "https://github.com/crosire/reshade.git" "v6.9.1"
Get-Source "imgui" "https://github.com/ocornut/imgui.git" "v1.92.1"
$vs = & "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe" -latest -property installationPath
$vc = Join-Path $vs "VC\Auxiliary\Build\vcvars64.bat"; $im = "$deps\imgui"
$common = "/nologo /std:c++17 /utf-8 /O2 /MT /EHsc /GL /W3 /wd4244 /wd4267 /wd4305 /wd4996 /DNOMINMAX /DWIN32_LEAN_AND_MEAN /DUNICODE /D_UNICODE /I`"$im`" /I`"$deps\reshade\include`""
$core = "`"$root\core\menu.cpp`" `"$root\core\renderer.cpp`" `"$im\imgui.cpp`" `"$im\imgui_draw.cpp`" `"$im\imgui_tables.cpp`" `"$im\imgui_widgets.cpp`" `"$im\backends\imgui_impl_dx11.cpp`""
$libs = "d3d11.lib dxgi.lib d3dcompiler.lib dxguid.lib user32.lib ole32.lib shell32.lib crypt32.lib bcrypt.lib windowscodecs.lib"
function Build($what, $cl) {
    $obj = Join-Path $out "obj-$what"; New-Item -ItemType Directory -Force $obj | Out-Null; $bat = Join-Path $obj "b.cmd"
    Set-Content $bat "@call `"$vc`" >nul`r`n@cd /d `"$obj`"`r`n@cl $cl" -Encoding Default; cmd /c $bat; if ($LASTEXITCODE) { throw "Compilarea a esuat: $what" }
}
$addon = "`"$root\addon\main.cpp`" `"$root\addon\layer.cpp`" `"$root\addon\tweaks.cpp`""
Build "client" "$common /LD $addon $core /Fe`"$out\consta-shaders.addon64`" /link /LTCG /MAP:`"$out\consta-shaders.map`" $libs"
Build "dev" "$common /DCONSTA_DEV /LD $addon $core /Fe`"$out\consta-shaders-dev.addon64`" /link /LTCG /MAP:`"$out\consta-shaders-dev.map`" $libs"
if ($TestKey) { # aceleasi add-on-uri, dar cu cheia publica de test (pentru licenta semnata in CI)
    Build "client-test" "$common /FI`"$TestKey`" /LD $addon $core /Fe`"$out\consta-shaders-test.addon64`" /link /LTCG $libs"
    Build "dev-test" "$common /FI`"$TestKey`" /DCONSTA_DEV /LD $addon $core /Fe`"$out\consta-shaders-dev-test.addon64`" /link /LTCG $libs"
}
if ($Tests) { Build "preview" "$common `"$root\test\preview.cpp`" $core /Fe`"$out\preview.exe`" /link /LTCG $libs"; Build "game" "$common `"$root\test\game.cpp`" /Fe`"$out\game.exe`" /link /LTCG $libs" }
Get-ChildItem $out -File | Select-Object Name, Length
