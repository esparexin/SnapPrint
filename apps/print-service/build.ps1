$ErrorActionPreference = 'Stop'
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$distDir = Join-Path $scriptDir "dist"
$binDir = Join-Path $scriptDir "bin"
$assetsDir = Join-Path $distDir "assets"
$cscPath = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"

if (-not (Test-Path $distDir)) {
    New-Item -ItemType Directory -Path $distDir -Force | Out-Null
}
if (-not (Test-Path $binDir)) {
    New-Item -ItemType Directory -Path $binDir -Force | Out-Null
}
if (-not (Test-Path $assetsDir)) {
    New-Item -ItemType Directory -Path $assetsDir -Force | Out-Null
}

function Get-BuildInputFingerprint {
    param([string]$RootDir)
    $relFiles = New-Object System.Collections.Generic.List[string]
    foreach ($fixed in @("package.json", "build.ps1", "assets/SnapPrint.ico", "assets/tray-icon-48.png")) {
        $abs = Join-Path $RootDir ($fixed -replace '/', '\')
        if (Test-Path $abs) { $relFiles.Add($fixed) }
    }
    $srcDir = Join-Path $RootDir "src"
    if (Test-Path $srcDir) {
        Get-ChildItem -Path $srcDir -Filter "*.cs" -File | ForEach-Object {
            $relFiles.Add("src/$($_.Name)")
        }
    }
    $sorted = $relFiles.ToArray()
    [System.Array]::Sort($sorted, [System.StringComparer]::Ordinal)
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    $ms = New-Object System.IO.MemoryStream
    foreach ($rel in $sorted) {
        $hdr = $utf8NoBom.GetBytes("$rel`n")
        $ms.Write($hdr, 0, $hdr.Length)
        $abs = Join-Path $RootDir ($rel -replace '/', '\')
        if ($rel -match '\.(cs|json|ps1)$') {
            $txt = [System.IO.File]::ReadAllText($abs, [System.Text.Encoding]::UTF8)
            if ($txt.Length -gt 0 -and [int]$txt[0] -eq 0xFEFF) { $txt = $txt.Substring(1) }
            $txt = $txt.Replace("`r`n", "`n")
            $data = $utf8NoBom.GetBytes($txt)
        } else {
            $data = [System.IO.File]::ReadAllBytes($abs)
        }
        $ms.Write($data, 0, $data.Length)
        $nl = $utf8NoBom.GetBytes("`n")
        $ms.Write($nl, 0, $nl.Length)
    }
    $sha = [System.Security.Cryptography.SHA256]::Create()
    $hashBytes = $sha.ComputeHash($ms.ToArray())
    $sha.Dispose()
    $ms.Dispose()
    return ([BitConverter]::ToString($hashBytes) -replace '-', '').ToLowerInvariant()
}

$pkgJson = Get-Content (Join-Path $scriptDir "package.json") -Raw | ConvertFrom-Json
$pkgVersion = if ($pkgJson.version) { $pkgJson.version.Trim() } else { "0.1.7" }
$winVersion = if ($pkgVersion -match '^\d+\.\d+\.\d+$') { "$pkgVersion.0" } else { "0.1.7.0" }
$buildFingerprint = Get-BuildInputFingerprint -RootDir $scriptDir

$assemblyInfoPath = Join-Path $distDir "AssemblyInfo.cs"
@"
using System.Reflection;

[assembly: AssemblyTitle("SnapPrint Native Windows Print Service")]
[assembly: AssemblyDescription("build-input-sha256:$buildFingerprint")]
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

$binExe = Join-Path $binDir "SnapPrintService.exe"
Copy-Item -Path $outExe -Destination $binExe -Force

$builtInfo = [System.Diagnostics.FileVersionInfo]::GetVersionInfo($binExe)
if ($builtInfo.ProductVersion.Trim() -ne $pkgVersion) {
    throw "Built binary ProductVersion '$($builtInfo.ProductVersion)' does not match package.json '$pkgVersion'."
}

$size = (Get-Item $outExe).Length
$binSha = [System.Security.Cryptography.SHA256]::Create()
$sha256 = ([BitConverter]::ToString($binSha.ComputeHash([System.IO.File]::ReadAllBytes($binExe))) -replace '-', '').ToLowerInvariant()
$binSha.Dispose()
Write-Host "Build complete: $outExe ($size bytes), synced to $binExe (v$pkgVersion, sha256=$sha256, input=$buildFingerprint)"
