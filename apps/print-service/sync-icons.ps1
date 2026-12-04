$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$serviceDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$repoRoot = Resolve-Path (Join-Path $serviceDir '..\..')
$sourcePath = Join-Path $repoRoot 'apps\web\public\brand\snapprint-icon.png'
$assetsDir = Join-Path $serviceDir 'assets'

if (-not (Test-Path $sourcePath)) {
    throw "Canonical brand icon not found at $sourcePath"
}
if (-not (Test-Path $assetsDir)) {
    New-Item -ItemType Directory -Path $assetsDir -Force | Out-Null
}

function New-RoundedBadgeBitmap {
    param(
        [System.Drawing.Image]$SourceImage,
        [int]$Size
    )

    $bmp = New-Object System.Drawing.Bitmap($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    try {
        $g.Clear([System.Drawing.Color]::Transparent)
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

        # Rounded white badge with ~22% corner radius and 1px outer anti-alias margin for larger sizes
        $pad = if ($Size -le 20) { 0.5 } else { [Math]::Max(1.0, $Size * 0.04) }
        $rectSize = $Size - ($pad * 2.0)
        $radius = [Math]::Max(2.5, $rectSize * 0.22)
        $d = $radius * 2.0

        $path = New-Object System.Drawing.Drawing2D.GraphicsPath
        $path.AddArc($pad, $pad, $d, $d, 180, 90)
        $path.AddArc($pad + $rectSize - $d, $pad, $d, $d, 270, 90)
        $path.AddArc($pad + $rectSize - $d, $pad + $rectSize - $d, $d, $d, 0, 90)
        $path.AddArc($pad, $pad + $rectSize - $d, $d, $d, 90, 90)
        $path.CloseFigure()

        $brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
        try {
            $g.FillPath($brush, $path)
        } finally {
            $brush.Dispose()
        }

        $g.SetClip($path)
        # Crop strictly inside the transparent-background P glyph area (excluding outer dark corners)
        $srcRect = New-Object System.Drawing.RectangleF(214, 186, 920, 920)
        $destPad = $pad + ($rectSize * 0.04)
        $destSize = $rectSize - ($rectSize * 0.08)
        $destRect = New-Object System.Drawing.RectangleF($destPad, $destPad, $destSize, $destSize)
        $g.DrawImage($SourceImage, $destRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
        $g.ResetClip()
        $path.Dispose()
    } finally {
        $g.Dispose()
    }
    return $bmp
}

function ConvertTo-IconDibPayload {
    param([System.Drawing.Bitmap]$Bitmap)
    $w = $Bitmap.Width
    $h = $Bitmap.Height

    $ms = New-Object System.IO.MemoryStream
    $bw = New-Object System.IO.BinaryWriter($ms)
    try {
        # BITMAPINFOHEADER (40 bytes)
        $bw.Write([uint32]40)
        $bw.Write([int32]$w)
        $bw.Write([int32]($h * 2))
        $bw.Write([uint16]1)
        $bw.Write([uint16]32)
        $bw.Write([uint32]0)
        $bw.Write([uint32]($w * $h * 4))
        $bw.Write([int32]0)
        $bw.Write([int32]0)
        $bw.Write([uint32]0)
        $bw.Write([uint32]0)

        # Bottom-up 32bpp BGRA pixels
        for ($y = $h - 1; $y -ge 0; $y--) {
            for ($x = 0; $x -lt $w; $x++) {
                $px = $Bitmap.GetPixel($x, $y)
                $bw.Write([byte]$px.B)
                $bw.Write([byte]$px.G)
                $bw.Write([byte]$px.R)
                $bw.Write([byte]$px.A)
            }
        }

        # 1bpp AND mask (DWORD-aligned rows, bottom-up; 1 = transparent)
        $andStride = [int]([Math]::Ceiling($w / 32.0) * 4)
        for ($y = $h - 1; $y -ge 0; $y--) {
            $rowBytes = New-Object byte[] $andStride
            for ($x = 0; $x -lt $w; $x++) {
                $px = $Bitmap.GetPixel($x, $y)
                if ($px.A -eq 0) {
                    $byteIndex = [int][Math]::Floor($x / 8)
                    $bitMask = 1 -shl (7 - ($x % 8))
                    $rowBytes[$byteIndex] = $rowBytes[$byteIndex] -bor $bitMask
                }
            }
            $bw.Write($rowBytes)
        }
        $bw.Flush()
        $bytes = $ms.ToArray()
        return ,$bytes
    } finally {
        $bw.Dispose()
        $ms.Dispose()
    }
}

$sourceImg = [System.Drawing.Image]::FromFile($sourcePath)
try {
    foreach ($sz in @(16, 20, 24, 32, 48)) {
        $bmp = New-RoundedBadgeBitmap -SourceImage $sourceImg -Size $sz
        try {
            $outPng = Join-Path $assetsDir ("tray-icon-{0}.png" -f $sz)
            $bmp.Save($outPng, [System.Drawing.Imaging.ImageFormat]::Png)
        } finally {
            $bmp.Dispose()
        }
    }

    $icoEntries = @()
    foreach ($sz in @(16, 24, 32, 48)) {
        $bmp = New-RoundedBadgeBitmap -SourceImage $sourceImg -Size $sz
        try {
            $payload = ConvertTo-IconDibPayload -Bitmap $bmp
            $icoEntries += @{ Size = $sz; Payload = $payload }
        } finally {
            $bmp.Dispose()
        }
    }

    # 256x256 PNG-compressed entry (standard Vista+ large icon)
    $bmp256 = New-RoundedBadgeBitmap -SourceImage $sourceImg -Size 256
    try {
        $ms256 = New-Object System.IO.MemoryStream
        try {
            $bmp256.Save($ms256, [System.Drawing.Imaging.ImageFormat]::Png)
            $icoEntries += @{ Size = 256; Payload = $ms256.ToArray() }
        } finally {
            $ms256.Dispose()
        }
    } finally {
        $bmp256.Dispose()
    }

    $icoPath = Join-Path $assetsDir 'SnapPrint.ico'
    $fs = [System.IO.File]::Open($icoPath, [System.IO.FileMode]::Create, [System.IO.FileAccess]::Write)
    $writer = New-Object System.IO.BinaryWriter($fs)
    try {
        # ICONDIR
        $writer.Write([uint16]0)
        $writer.Write([uint16]1)
        $writer.Write([uint16]$icoEntries.Count)

        $offset = 6 + ($icoEntries.Count * 16)
        foreach ($entry in $icoEntries) {
            $s = $entry.Size
            $dimByte = if ($s -ge 256) { [byte]0 } else { [byte]$s }
            $writer.Write($dimByte)
            $writer.Write($dimByte)
            $writer.Write([byte]0)
            $writer.Write([byte]0)
            $writer.Write([uint16]1)
            $writer.Write([uint16]32)
            $writer.Write([uint32]$entry.Payload.Length)
            $writer.Write([uint32]$offset)
            $offset += $entry.Payload.Length
        }
        foreach ($entry in $icoEntries) {
            [byte[]]$buf = $entry.Payload
            $writer.Write($buf, 0, $buf.Length)
        }
        $writer.Flush()
    } finally {
        $writer.Dispose()
        $fs.Dispose()
    }
    Write-Host "Regenerated tray-icon-*.png and SnapPrint.ico from $sourcePath"
} finally {
    $sourceImg.Dispose()
}
