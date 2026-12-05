@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title CONSTA Optimise - build local

where dotnet >nul 2>&1 || (echo [!] Instaleaza .NET 8 SDK: https://dotnet.microsoft.com/download/dotnet/8.0 & pause & exit /b 1)

echo [1/3] Compilez aplicatia...
if exist publish rmdir /s /q publish
dotnet publish src\ConstaOptimise\ConstaOptimise.csproj -c Release -r win-x64 --self-contained true -p:PublishReadyToRun=true -o publish\app
if errorlevel 1 goto :fail

echo [2/3] Traducerea in romana pentru installer...
if not exist installer\Romanian.isl curl -sL -o installer\Romanian.isl https://raw.githubusercontent.com/jrsoftware/issrc/main/Files/Languages/Unofficial/Romanian.isl

echo [3/3] Creez installerul...
set "ISCC=%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe"
if not exist "%ISCC%" set "ISCC=%LocalAppData%\Programs\Inno Setup 6\ISCC.exe"
if not exist "%ISCC%" (echo [!] Instaleaza Inno Setup 6: https://jrsoftware.org/isdl.php & goto :fail)
"%ISCC%" /Q installer\CONSTA-Optimise.iss
if errorlevel 1 goto :fail
echo.
echo [OK] Installerul este in folderul dist\
explorer dist
pause
exit /b 0
:fail
echo [X] Build esuat.
pause
exit /b 1
