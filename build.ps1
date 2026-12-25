$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try {
  $compiler=Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
  $files='integrated.mjs','bridge.mjs','paths.mjs','windows.mjs','widget.mjs','fonts.mjs','navigation.mjs','background.mjs','wall-store.mjs','wide.css','detect-client.ps1','LICENSE'
  $resources=$files | ForEach-Object {"/resource:$_,$_"}
  & $compiler /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 /win32icon:assets\Vista-Horizon.ico /out:Codex-Vista.exe @resources Launcher.cs
  if($LASTEXITCODE){throw 'Build failed'}
  Get-FileHash -LiteralPath .\Codex-Vista.exe
} finally { Pop-Location }
