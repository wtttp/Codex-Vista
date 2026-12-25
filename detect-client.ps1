# Read-only probe. Pass the optional path as data, never as PowerShell source.
[Console]::OutputEncoding=[Text.Encoding]::UTF8
$ErrorActionPreference='Stop'
$pkg=Get-AppxPackage -Name OpenAI.Codex -ErrorAction SilentlyContinue |
  Where-Object {$_.SignatureKind -eq 'Store' -and $_.PackageFamilyName -eq 'OpenAI.Codex_2p2nqsd0c76g0'} |
  Select-Object -First 1
$path=$env:VISTA_CLIENT
if(!$path){
  if(!$pkg){throw 'Store app not found'}
  $path=Join-Path $pkg.InstallLocation 'app\ChatGPT.exe'
}
if($path -notmatch '^[a-zA-Z]:\\' -or $path.Substring(2).Contains(':')){throw 'Local executable required'}
$item=Get-Item -LiteralPath $path
if($item.PSIsContainer -or $item.Extension -ne '.exe' -or $item.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Invalid executable'}
$store=$pkg -and $item.FullName -eq (Join-Path $pkg.InstallLocation 'app\ChatGPT.exe')
if(!$store){
  $sig=Get-AuthenticodeSignature -LiteralPath $item.FullName
  if($sig.Status -ne 'Valid' -or $sig.SignerCertificate.GetNameInfo('SimpleName',$false) -notin @('OpenAI OpCo, LLC','OpenAI, L.L.C.','OpenAI, LLC')){throw 'OpenAI signature required'}
  if($item.VersionInfo.ProductName -notin @('Codex','ChatGPT')){throw 'Unexpected product'}
}
foreach($archive in 'app.asar','webview.asar'){
  if(!(Test-Path -LiteralPath (Join-Path $item.DirectoryName "resources\$archive") -PathType Leaf)){throw 'Missing app resources'}
}
$item.FullName
if($store){$pkg.Version.ToString()}else{"$($item.VersionInfo.ProductName) $($item.VersionInfo.ProductVersion)"}
if(Get-Process -Name @('ChatGPT','Codex',$item.BaseName) -ErrorAction SilentlyContinue | Where-Object {$_.MainWindowHandle -ne 0 -or $_.ProcessName -eq 'ChatGPT' -or $_.Path -eq $item.FullName}){'busy'}else{'ready'}
