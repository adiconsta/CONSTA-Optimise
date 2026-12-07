; =====================================================================
;  CONSTA Optimise - Installer (Inno Setup 6)
;  Construit automat de GitHub Actions (.github/workflows/build.yml)
;  sau local cu build.bat
; =====================================================================

#define MyAppName "CONSTA Optimise"
#ifndef MyAppVersion
  #define MyAppVersion "2.10.0"
#endif
#define MyAppPublisher "CONSTA"
#define MyAppExeName "CONSTA-Optimise.exe"

[Setup]
AppId={{3C0E5A7B-9F1D-4C2E-8A6B-C0457A0F1E2D}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppPublisherURL=https://web-production-be439002.up.railway.app
DefaultDirName={autopf}\CONSTA-Optimise
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
OutputDir=..\dist
OutputBaseFilename=CONSTA-Optimise-Setup-{#MyAppVersion}
SetupIconFile=..\src\ConstaOptimise\Assets\icon.ico
UninstallDisplayIcon={app}\{#MyAppExeName}
UninstallDisplayName={#MyAppName}
WizardStyle=modern
WizardSizePercent=110
WizardImageFile=wizard.bmp,wizard-large.bmp
WizardSmallImageFile=wizard-small.bmp,wizard-small-large.bmp
Compression=lzma2/ultra64
SolidCompression=yes
PrivilegesRequired=admin
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
CloseApplications=yes
ShowLanguageDialog=yes
LanguageDetectionMethod=uilanguage
VersionInfoVersion={#MyAppVersion}
VersionInfoProductName={#MyAppName}

[Languages]
Name: "ro"; MessagesFile: "Romanian.isl"; LicenseFile: "terms-ro.txt"
Name: "en"; MessagesFile: "compiler:Default.isl"; LicenseFile: "terms-en.txt"

[Messages]
ro.WelcomeLabel1=Bine ai venit la CONSTA Optimise
ro.WelcomeLabel2=Acest asistent va instala [name/ver] pe calculatorul tău.%n%nMonitorizare hardware, optimizare Windows și FPS Boost, într-o singură aplicație.%n%nDupă instalare te autentifici cu contul creat pe site.
en.WelcomeLabel1=Welcome to CONSTA Optimise
en.WelcomeLabel2=This will install [name/ver] on your computer.%n%nHardware monitoring, Windows tuning and FPS Boost in one app.%n%nAfter installing, sign in with the account you created on the website.

[CustomMessages]
ro.LaunchApp=Pornește CONSTA Optimise
en.LaunchApp=Launch CONSTA Optimise
ro.DesktopIcon=Creează o scurtătură pe Desktop
en.DesktopIcon=Create a desktop shortcut
ro.Shortcuts=Scurtături:
ro.InstallDriver=Se instalează driverul pentru senzori (temperatura procesorului)…
en.InstallDriver=Installing the sensor driver (CPU temperature)…
en.Shortcuts=Shortcuts:

[Tasks]
Name: "desktopicon"; Description: "{cm:DesktopIcon}"; GroupDescription: "{cm:Shortcuts}"

[Files]
Source: "..\publish\app\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "terms-ro.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "terms-en.txt"; DestDir: "{app}"; Flags: ignoreversion

[Registry]
; limba aleasă în installer devine limba implicită a aplicației
Root: HKCU; Subkey: "Software\CONSTA-Optimise"; ValueType: string; ValueName: "Language"; ValueData: "{language}"; Flags: uninsdeletekey

[Icons]
Name: "{autoprograms}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Run]
; driverul de senzori PawnIO (semnat, compatibil cu Memory Integrity): fără el Windows nu permite citirea temperaturii procesorului
Filename: "{app}\tools\PawnIO_setup.exe"; Parameters: "-install -silent"; StatusMsg: "{cm:InstallDriver}"; Flags: runhidden waituntilterminated; Check: NeedsPawnIO
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchApp}"; Flags: nowait postinstall skipifsilent shellexec
; după un update silențios (din aplicație), repornim aplicația
Filename: "{app}\{#MyAppExeName}"; Parameters: "--updated"; Flags: nowait shellexec; Check: WizardSilent

[UninstallDelete]
Type: filesandordirs; Name: "{localappdata}\CONSTA-Optimise"

[Code]
function NeedsPawnIO: Boolean;
begin
  Result := FileExists(ExpandConstant('{app}\tools\PawnIO_setup.exe')) and
            not RegKeyExists(HKLM, 'SYSTEM\CurrentControlSet\Services\PawnIO');
end;
