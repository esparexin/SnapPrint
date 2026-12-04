$ErrorActionPreference = 'Stop'
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$distDir = Join-Path $scriptDir "dist"
$assetsDir = Join-Path $distDir "assets"
$cscPath = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"

if (-not (Test-Path $distDir)) {
    New-Item -ItemType Directory -Path $distDir -Force | Out-Null
}
if (-not (Test-Path $assetsDir)) {
    New-Item -ItemType Directory -Path $assetsDir -Force | Out-Null
}

$pkgJson = Get-Content (Join-Path $scriptDir "package.json") -Raw | ConvertFrom-Json
$pkgVersion = if ($pkgJson.version) { $pkgJson.version.Trim() } else { "0.1.7" }
$winVersion = if ($pkgVersion -match '^\d+\.\d+\.\d+$') { "$pkgVersion.0" } else { "0.1.7.0" }

$assemblyInfoPath = Join-Path $distDir "AssemblyInfo.cs"
@"
using System.Reflection;

[assembly: AssemblyTitle("SnapPrint Native Windows Print Service")]
[assembly: AssemblyProduct("SnapPrint")]
[assembly: AssemblyCompany("Palnadu.dev")]
[assembly: AssemblyVersion("$winVersion")]
[assembly: AssemblyFileVersion("$winVersion")]
[assembly: AssemblyInformationalVersion("$pkgVersion")]
"@ | Set-Content -Path $assemblyInfoPath -Encoding UTF8

$srcAssets = Join-Path $scriptDir "assets"
if (Test-Path $srcAssets) {
    Copy-Item -Path "$srcAssets\*" -Destination $assetsDir -Force
}

$icoPath = Join-Path $srcAssets "SnapPrint.ico"
$logoPngPath = Join-Path $srcAssets "tray-icon-48.png"
$iconParam = if (Test-Path $icoPath) { "/win32icon:`"$icoPath`"" } else { "" }
$appIcoResParam = if (Test-Path $icoPath) { "/resource:`"$icoPath`",SnapPrint.AppIcon.ico" } else { "" }
$resParam = if (Test-Path $logoPngPath) { "/resource:`"$logoPngPath`",SnapPrint.Logo.png" } else { "" }
$outExe = Join-Path $distDir "SnapPrintService.exe"

Write-Host "Compiling SnapPrint Native C# Windows Print Service v$pkgVersion..."
& $cscPath /nologo /optimize+ /target:winexe $iconParam $appIcoResParam $resParam /out:"$outExe" /r:System.dll,System.Core.dll,System.Drawing.dll,System.Windows.Forms.dll,System.ServiceProcess.dll,System.Security.dll,System.Web.Extensions.dll /recurse:"$scriptDir\src\*.cs" "$assemblyInfoPath"

if ($LASTEXITCODE -ne 0) {
    throw "C# compilation failed with exit code $LASTEXITCODE"
}

$size = (Get-Item $outExe).Length
Write-Host "Build complete: $outExe ($size bytes)"
