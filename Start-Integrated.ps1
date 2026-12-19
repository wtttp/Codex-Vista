$ErrorActionPreference='Stop'
try {
  $pkg=Get-AppxPackage -Name OpenAI.Codex
  if($pkg.SignatureKind -ne 'Store' -or $pkg.PackageFamilyName -ne 'OpenAI.Codex_2p2nqsd0c76g0'){throw '未找到官方商店版 Codex。'}
  if(Get-Process ChatGPT -ErrorAction SilentlyContinue){
    $id=($pkg|Get-AppxPackageManifest).Package.Applications.Application | Where-Object {$_.Executable -match 'ChatGPT.exe$'} | Select-Object -First 1 -ExpandProperty Id
    if(!$id){throw 'Codex 已运行，请从任务栏打开。'}
    Start-Process explorer.exe -ArgumentList ("shell:AppsFolder\"+$pkg.PackageFamilyName+"!"+$id)
    return
  }
  $runtime=Join-Path $HOME '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'
  if(!(Test-Path -LiteralPath $runtime)){$runtime=Join-Path $env:ProgramFiles 'nodejs\node.exe'}
  if(!(Test-Path -LiteralPath $runtime)){throw '找不到 Codex Node 运行环境，请用官方入口启动。'}
  $env:NODE_OPTIONS=$null
  if([int](& $runtime -p 'process.versions.node.split(String.fromCharCode(46))[0]') -lt 22){throw '需要 Node.js 22 或更高版本。'}
  Start-Process -FilePath $runtime -WorkingDirectory $PSScriptRoot -ArgumentList 'integrated.mjs' -WindowStyle Hidden
} catch {
  Add-Type -AssemblyName System.Windows.Forms
  [void][Windows.Forms.MessageBox]::Show($_.Exception.Message,'Codex Vista（Codex 视界）')
  exit 1
}
