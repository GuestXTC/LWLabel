# 阈值对比：同一段中文在 8 dots/mm（203dpi）下
# A = 旧逻辑（缩到点阵后单点灰度判黑），B = 新逻辑（2x 抓图 + 2x2 覆盖度判黑）。
Add-Type -AssemblyName System.Drawing

$W = 400; $H = 320        # 50x40mm @ 8 dots/mm
$S = 2                    # 超采样倍数
$fontName = "Microsoft YaHei"

function New-Bitmap([int]$w, [int]$h) {
  New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
}

function Read-Argb($bmp) {
  $rect = New-Object System.Drawing.Rectangle(0, 0, $bmp.Width, $bmp.Height)
  $data = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $bytes = New-Object byte[] ($data.Stride * $bmp.Height)
  [System.Runtime.InteropServices.Marshal]::Copy($data.Scan0, $bytes, 0, $bytes.Length)
  $stride = $data.Stride
  $bmp.UnlockBits($data)
  return @{ bytes = $bytes; stride = $stride }
}

function Write-Argb($bmp, [byte[]]$mono) {
  $rect = New-Object System.Drawing.Rectangle(0, 0, $bmp.Width, $bmp.Height)
  $data = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::WriteOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $buf = New-Object byte[] ($data.Stride * $bmp.Height)
  for ($y = 0; $y -lt $bmp.Height; $y++) {
    $row = $y * $bmp.Width
    for ($x = 0; $x -lt $bmp.Width; $x++) {
      $v = if ($mono[$row + $x] -eq 0) { 0 } else { 255 }
      $o = $y * $data.Stride + $x * 4
      $buf[$o] = $v; $buf[$o + 1] = $v; $buf[$o + 2] = $v; $buf[$o + 3] = 255
    }
  }
  [System.Runtime.InteropServices.Marshal]::Copy($buf, 0, $data.Scan0, $buf.Length)
  $bmp.UnlockBits($data)
}

function Render-Pair([int]$emDots) {
  $lines = @("中文标签测试 $emDots", "苏州 A区 3 栋 2F", "LOT: 2026-12-01  128 pcs")
  $src = New-Bitmap ($W * $S) ($H * $S)
  $g = [System.Drawing.Graphics]::FromImage($src)
  $g.Clear([System.Drawing.Color]::White)
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $font = New-Object System.Drawing.Font($fontName, ($emDots * $S), [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
  $y = 24.0 * $S
  foreach ($l in $lines) {
    $g.DrawString($l, $font, [System.Drawing.Brushes]::Black, 24.0 * $S, $y)
    $y += $emDots * $S * 1.4
  }
  $g.Dispose()

  # 旧路径：先缩到点阵，再单点灰度
  $small = New-Bitmap $W $H
  $g2 = [System.Drawing.Graphics]::FromImage($small)
  $g2.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g2.DrawImage($src, 0, 0, $W, $H)
  $g2.Dispose()
  $readSmall = Read-Argb $small
  $monoA = New-Object byte[] ($W * $H)
  for ($i = 0; $i -lt ($W * $H); $i++) {
    $o = [math]::Floor($i / $W) * $readSmall.stride + ($i % $W) * 4
    $luma = 0.299 * $readSmall.bytes[$o + 2] + 0.587 * $readSmall.bytes[$o + 1] + 0.114 * $readSmall.bytes[$o]
    $monoA[$i] = if ($luma -lt 128) { 0 } else { 1 }
  }

  # 新路径：每 2x2 源像素取平均覆盖度
  $readSrc = Read-Argb $src
  $monoB = New-Object byte[] ($W * $H)
  for ($dy = 0; $dy -lt $H; $dy++) {
    $y0 = $dy * $S
    for ($dx = 0; $dx -lt $W; $dx++) {
      $sum = 0.0
      $x0 = $dx * $S
      for ($sy = 0; $sy -lt $S; $sy++) {
        $base = ($y0 + $sy) * $readSrc.stride
        for ($sx = 0; $sx -lt $S; $sx++) {
          $o = $base + ($x0 + $sx) * 4
          $sum += 0.299 * $readSrc.bytes[$o + 2] + 0.587 * $readSrc.bytes[$o + 1] + 0.114 * $readSrc.bytes[$o]
        }
      }
      $monoB[$dy * $W + $dx] = if (($sum / ($S * $S)) -lt 128) { 0 } else { 1 }
    }
  }

  $bmpA = New-Bitmap $W $H
  $bmpB = New-Bitmap $W $H
  Write-Argb $bmpA $monoA
  Write-Argb $bmpB $monoB
  return @($bmpA, $bmpB)
}

function Upscale($bmp, [int]$f) {
  $dst = New-Bitmap ($bmp.Width * $f) ($bmp.Height * $f)
  $g = [System.Drawing.Graphics]::FromImage($dst)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
  $g.DrawImage($bmp, 0, 0, $dst.Width, $dst.Height)
  $g.Dispose()
  return $dst
}

$sizes = @(30, 20)
$pairs = foreach ($s in $sizes) { ,(Render-Pair $s) }

# 只截上方文字带（3 行文字 + 边距），避免大片空白
$cropH = 200
$zoom = 3
$gap = 24; $capH = 30; $labelH = 34
$panW = $W * $zoom
$panH = $cropH * $zoom
$rows = $sizes.Count
$sheetW = $panW * 2 + $gap * 3
$sheetH = $gap + $rows * ($capH + $panH + $labelH + $gap) + 44
$sheet = New-Bitmap $sheetW $sheetH
$g = [System.Drawing.Graphics]::FromImage($sheet)
$g.Clear([System.Drawing.Color]::FromArgb(244, 245, 247))
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit
$titleFont = New-Object System.Drawing.Font("Microsoft YaHei", 20, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$capFont = New-Object System.Drawing.Font("Microsoft YaHei", 15, [System.Drawing.GraphicsUnit]::Pixel)
$g.DrawString("同一段中文 · 8 dots/mm · 3x 放大 · 左旧右新", $titleFont, [System.Drawing.Brushes]::Black, $gap, 12)

$y = 84
for ($r = 0; $r -lt $rows; $r++) {
  $pair = $pairs[$r]
  $a = Upscale $pair[0] $zoom
  $b = Upscale $pair[1] $zoom
  $srcRect = New-Object System.Drawing.Rectangle(0, 0, $panW, $panH)
  $g.DrawImage($a, (New-Object System.Drawing.Rectangle($gap, $y, $panW, $panH)), $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
  $g.DrawImage($b, (New-Object System.Drawing.Rectangle(($gap * 2 + $panW), $y, $panW, $panH)), $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
  $g.DrawString("A 旧：单点灰度判黑（$($sizes[$r]) 点字）", $capFont, [System.Drawing.Brushes]::DimGray, $gap, $y - 26)
  $g.DrawString("B 新：2x2 覆盖度判黑（$($sizes[$r]) 点字）", $capFont, [System.Drawing.Brushes]::DimGray, ($gap * 2 + $panW), $y - 26)
  $y += $capH + $panH + $labelH
}
$g.Dispose()

$out = "C:\Users\Administrator\Doubao\chats\2026-11-30\new-chat\阈值对比-中文.png"
$sheet.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
"$out $($sheet.Width)x$($sheet.Height)"
