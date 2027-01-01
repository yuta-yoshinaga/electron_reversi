# Installs, updates, starts and uninstalls the app. Runs in CI: it changes the current user's Windows.
param(
  [Parameter(Mandatory)] [string] $Installer,
  [Parameter(Mandatory)] [string] $Version,
  [Parameter(Mandatory)] [string] $NextInstaller,
  [Parameter(Mandatory)] [string] $NextVersion,
  [Parameter(Mandatory)] [string] $LogDir
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$build = Join-Path $root 'Reversi-win32-x64'
$app = Join-Path $env:LOCALAPPDATA 'Programs\Electron Reversi'
$shortcuts = @(
  (Join-Path ([Environment]::GetFolderPath('Programs')) 'Electron Reversi.lnk'),
  (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Electron Reversi.lnk')
)
New-Item -ItemType Directory -Force $LogDir | Out-Null
$data = Join-Path $env:APPDATA 'Reversi'
New-Item -ItemType Directory -Force $data | Out-Null
# A window without test options would otherwise ask GitHub for a newer release and offer it.
$state = @{ auto = $true; lastCheck = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() } | ConvertTo-Json -Compress
[IO.File]::WriteAllText((Join-Path $data 'updates.json'), $state, [Text.UTF8Encoding]::new($false))

function Assert($condition, $message) {
  if (-not $condition) { throw "FAILED: $message" }
  Write-Host "ok: $message"
}
function Entries {
  @('HKCU:', 'HKLM:', 'HKLM:\Software\WOW6432Node' | ForEach-Object {
    $base = if ($_ -like '*WOW6432Node') { $_ } else { "$_\Software" }
    Get-ItemProperty "$base\Microsoft\Windows\CurrentVersion\Uninstall\*" -ErrorAction SilentlyContinue
  } | Where-Object { $_.PSObject.Properties['DisplayName'] -and $_.DisplayName -like '*Electron Reversi*' })
}
# PowerShell does not wait for a GUI program by itself.
# A program of the CI machine sometimes holds the new exe. The installer would close it, and then the whole machine stops responding.
# So the installer must not close any program here.
function Run($file, $log, [switch] $MustFail, [string[]] $Extra = @()) {
  $process = Start-Process $file -PassThru -ArgumentList (@('/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/NOCLOSEAPPLICATIONS', "/LOG=`"$LogDir\$log`"") + $Extra)
  if (-not $process.WaitForExit(180000)) { $process.Kill(); throw "FAILED: $log did not end in 3 minutes" }
  Assert (($process.ExitCode -ne 0) -eq [bool] $MustFail) "$log exit code is $($process.ExitCode)"
}
function Files($dir) {
  Get-ChildItem $dir -Recurse -File -Force | Where-Object { $_.Name -notlike 'unins*' } |
    ForEach-Object { "$($_.FullName.Substring($dir.Length)) $((Get-FileHash $_.FullName).Hash)" } | Sort-Object
}
function AssertInstalled {
  Assert (Test-Path "$app\Reversi.exe") 'the app is in the folder of the user'
  $difference = Compare-Object @(Files $build) @(Files $app)
  $difference | Select-Object -First 10 | Out-Host
  Assert (-not $difference) 'the installed files equal the build'
  $entries = @(Entries)
  Assert ($entries.Count -eq 1) "there is one entry in the list of apps ($($entries.Count))"
  Assert ($entries[0].DisplayVersion -eq $Version) "the entry shows $Version"
  Assert ($entries[0].PSPath -like '*HKEY_CURRENT_USER*') 'the entry belongs to the user, so no administrator is needed'
  foreach ($shortcut in $shortcuts) {
    $target = (New-Object -ComObject WScript.Shell).CreateShortcut($shortcut).TargetPath
    Assert ((Test-Path $shortcut) -and $target -eq "$app\Reversi.exe") "$shortcut starts the app"
  }
}

Assert (-not (Test-Path $app)) 'nothing is installed yet'
$file = (Get-Item $Installer).VersionInfo
Assert ($file.FileVersion.Trim() -eq "$Version.0" -or $file.FileVersion.Trim() -eq $Version) "the installer has version $Version ($($file.FileVersion))"
Assert ((Get-Item "$build\Reversi.exe").VersionInfo.FileVersion -like "$Version*") "Reversi.exe has version $Version"
Assert ((Get-Content "$build\resources\app\package.json" -Raw | ConvertFrom-Json).version -eq $Version) "package.json has version $Version"

Run $Installer 'install.log'
AssertInstalled

# An update must not leave files of the old version behind.
Set-Content "$app\resources\app\old.js" 'old'
Set-Content "$app\locales\old.pak" 'old'
Run $Installer 'update.log'
AssertInstalled

$env:REVERSI_APP = "$app\Reversi.exe"
$env:REVERSI_VERSION = $Version
Push-Location (Join-Path $root 'e2e')
try {
  npm test -- --project=electron
  Assert ($LASTEXITCODE -eq 0) 'the installed app starts and plays'
} finally { Pop-Location }

# Windows cannot delete a running program, so the uninstaller must not start its work.
$game = Start-Process "$app\Reversi.exe" -PassThru
foreach ($i in 1..60) {
  $game.Refresh()
  if ($game.HasExited -or $game.MainWindowHandle -ne 0) { break }
  Start-Sleep -Milliseconds 500
}
Assert (-not $game.HasExited -and $game.MainWindowHandle -ne 0) 'the app opens its window without test options'
Run "$app\unins000.exe" 'uninstall-while-open.log' -MustFail
Start-Sleep -Seconds 2
AssertInstalled
Assert (-not $game.HasExited) 'the open game goes on'
$game.CloseMainWindow() | Out-Null
# The helper processes of Electron use the same exe and end a moment after the main one.
foreach ($i in 1..60) {
  if (-not (Get-Process Reversi -ErrorAction SilentlyContinue)) { break }
  Start-Sleep -Milliseconds 500
}
Assert (-not (Get-Process Reversi -ErrorAction SilentlyContinue)) 'the app ends when its window closes'

# An open app must prevent the updater from replacing its files.
$lock = [IO.File]::Open("$app\Reversi.exe", 'Open', 'Read', 'Read')
try {
  Run $NextInstaller 'update-while-open.log' -MustFail -Extra @('/UPDATE=1')
  AssertInstalled
} finally {
  $lock.Dispose()
}

$env:REVERSI_UPDATE = (Get-Item $NextInstaller).FullName
$env:REVERSI_UPDATE_VERSION = $NextVersion
Push-Location (Join-Path $root 'e2e')
try {
  npx playwright test --project=electron --workers=1 update.spec.js
  Assert ($LASTEXITCODE -eq 0) 'the installed app updates and resumes the game'
} finally {
  Pop-Location
  Remove-Item Env:REVERSI_UPDATE -ErrorAction SilentlyContinue
  Remove-Item Env:REVERSI_UPDATE_VERSION -ErrorAction SilentlyContinue
}
$entries = @(Entries)
Assert ($entries.Count -eq 1) 'the update leaves one entry in the list of apps'
Assert ($entries[0].DisplayVersion -eq $NextVersion) "the updated entry shows $NextVersion"

# Windows can keep the exe locked for a moment after the app has ended. The uninstaller must wait for that.
$lock = [IO.File]::Open("$app\Reversi.exe", 'Open', 'Read', 'Read')
$release = Start-ThreadJob { Start-Sleep -Milliseconds 1500; ($using:lock).Dispose() }
Run "$app\unins000.exe" 'uninstall.log'
$release | Receive-Job -Wait -AutoRemoveJob
# The uninstaller goes on in a copy of itself for a moment.
$left = @()
foreach ($i in 1..60) {
  $left = @(@($app) + $shortcuts | Where-Object { Test-Path $_ }) + @(Entries | ForEach-Object { $_.PSPath })
  if (-not $left) { break }
  Start-Sleep -Milliseconds 500
}
Assert (-not $left) "the uninstaller removes everything ($left)"
Assert (@(Get-ChildItem -File "$data\Local Storage\leveldb" -ErrorAction SilentlyContinue).Count -gt 0) 'the saved games stay'
