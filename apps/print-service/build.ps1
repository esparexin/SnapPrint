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

$srcAssets = Join-Path $scriptDir "assets"
if (Test-Path $srcAssets) {
    Copy-Item -Path "$srcAssets\*" -Destination $assetsDir -Force
}

$icoPath = Join-Path $srcAssets "SnapPrint.ico"
$iconParam = if (Test-Path $icoPath) { "/win32icon:`"$icoPath`"" } else { "" }
$outExe = Join-Path $distDir "SnapPrintService.exe"

Write-Host "Compiling SnapPrint Native C# Windows Print Service..."
& $cscPath /nologo /optimize+ /target:winexe $iconParam /out:"$outExe" /r:System.dll,System.Core.dll,System.Drawing.dll,System.Windows.Forms.dll,System.ServiceProcess.dll,System.Security.dll,System.Web.Extensions.dll /recurse:"$scriptDir\src\*.cs"

if ($LASTEXITCODE -ne 0) {
    throw "C# compilation failed with exit code $LASTEXITCODE"
}

$size = (Get-Item $outExe).Length
Write-Host "Build complete: $outExe ($size bytes)"
