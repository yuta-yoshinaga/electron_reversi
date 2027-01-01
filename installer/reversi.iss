#ifndef AppVersion
  #error AppVersion must be supplied with /DAppVersion
#endif

; Only tests use "no": on a CI machine, closing another program can freeze the machine.
#ifndef CloseApps
  #define CloseApps "yes"
#endif
[Setup]
CloseApplications={#CloseApps}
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
Filename: "{app}\Reversi.exe"; Description: "{cm:LaunchProgram,Electron Reversi}"; Flags: nowait postinstall skipifsilent; Check: not IsUpdate
Filename: "{app}\Reversi.exe"; Flags: nowait; Check: IsUpdate

[Code]
// Prevent uninstall from removing files while the app is running.
// Windows may release the executable lock shortly after the app exits.
function IsAppLocked(AppPath: string): Boolean;
var
  LockFile: TFileStream;
  Retry: Integer;
begin
  for Retry := 0 to 12 do
  begin
    try
      LockFile := TFileStream.Create(AppPath, fmOpenReadWrite or fmShareExclusive);
      try
      finally
        LockFile.Free;
      end;
      Result := False;
      Exit;
    except
      Result := True;
    end;

    if Retry < 12 then
      Sleep(250);
  end;
end;

function InitializeUninstall(): Boolean;
var
  AppPath: string;
begin
  Result := True;
  AppPath := ExpandConstant('{app}\Reversi.exe');
  if not FileExists(AppPath) then
    Exit;

  while IsAppLocked(AppPath) do
    if SuppressibleMsgBox(FmtMessage(SetupMessage(msgUninstallAppRunningError), ['Electron Reversi']), mbError, MB_OKCANCEL, IDCANCEL) = IDCANCEL then
    begin
      Result := False;
      Exit;
    end;
end;

// The updater starts the new installer with /UPDATE=1 (docs/local/updater.js).
function IsUpdate(): Boolean;
begin
  Result := ExpandConstant('{param:UPDATE|0}') = '1';
end;

// Runs before [InstallDelete], so a failed update leaves the current version intact.
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  AppPath: string;
  Attempt: Integer;
begin
  Result := '';
  if not IsUpdate() then
    Exit;
  AppPath := ExpandConstant('{app}\Reversi.exe');
  if not FileExists(AppPath) then
    Exit;
  // Each attempt takes up to 3 seconds.
  for Attempt := 1 to 10 do
    if not IsAppLocked(AppPath) then
      Exit;
  Result := 'Electron Reversi is still running, so it was not updated. Close it and try again.';
end;
