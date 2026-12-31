#ifndef AppVersion
  #error AppVersion must be supplied with /DAppVersion
#endif

[Setup]
; Keep this ID stable so updates find the existing installation.
AppId={{6B0C3C52-6C1E-4C57-9D0B-2F6B1B7C8E41}
AppName=Electron Reversi
AppVersion={#AppVersion}
AppVerName=Electron Reversi {#AppVersion}
UninstallDisplayName=Electron Reversi
AppPublisher=Y.Y Magic
AppPublisherURL=https://github.com/yuta-yoshinaga/electron_reversi
AppSupportURL=https://github.com/yuta-yoshinaga/electron_reversi
VersionInfoVersion={#AppVersion}
DefaultDirName={autopf}\Electron Reversi
; Updates delete resources and locales, so keep the install folder fixed.
DisableDirPage=yes
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
SetupIconFile=..\docs\local\icon.ico
UninstallDisplayIcon={app}\Reversi.exe
OutputDir=..\windows_installer
OutputBaseFilename=Electron-Reversi-Setup-{#AppVersion}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern

[Languages]
Name: "japanese"; MessagesFile: "compiler:Languages\Japanese.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"

[InstallDelete]
Type: filesandordirs; Name: "{app}\resources"
Type: filesandordirs; Name: "{app}\locales"

[Files]
Source: "..\Reversi-win32-x64\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\Electron Reversi"; Filename: "{app}\Reversi.exe"
Name: "{autodesktop}\Electron Reversi"; Filename: "{app}\Reversi.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\Reversi.exe"; Description: "{cm:LaunchProgram,Electron Reversi}"; Flags: nowait postinstall skipifsilent

[Code]
// Prevent uninstall from removing files while the app is running.
function InitializeUninstall(): Boolean;
var
  AppPath: string;
  LockFile: TFileStream;
  AppRunning: Boolean;
begin
  Result := True;
  AppPath := ExpandConstant('{app}\Reversi.exe');
  if not FileExists(AppPath) then
    Exit;

  repeat
    AppRunning := False;
    try
      LockFile := TFileStream.Create(AppPath, fmOpenReadWrite or fmShareExclusive);
      try
      finally
        LockFile.Free;
      end;
    except
      AppRunning := True;
    end;

    if AppRunning then
      if SuppressibleMsgBox(FmtMessage(SetupMessage(msgUninstallAppRunningError), ['Electron Reversi']), mbError, MB_OKCANCEL, IDCANCEL) = IDCANCEL then
      begin
        Result := False;
        Exit;
      end;
  until not AppRunning;
end;
