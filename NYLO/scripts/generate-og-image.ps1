Add-Type -AssemblyName System.Drawing

$width = 1200
$height = 630
$bitmap = [System.Drawing.Bitmap]::new($width, $height)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

function Get-Color([string]$Hex) {
  return [System.Drawing.ColorTranslator]::FromHtml($Hex)
}

function Fill-RoundedRect($Graphics, $Brush, [float]$X, [float]$Y, [float]$W, [float]$H, [float]$Radius) {
  $path = [System.Drawing.Drawing2D.GraphicsPath]::new()
  $diameter = $Radius * 2
  $path.AddArc($X, $Y, $diameter, $diameter, 180, 90)
  $path.AddArc($X + $W - $diameter, $Y, $diameter, $diameter, 270, 90)
  $path.AddArc($X + $W - $diameter, $Y + $H - $diameter, $diameter, $diameter, 0, 90)
  $path.AddArc($X, $Y + $H - $diameter, $diameter, $diameter, 90, 90)
  $path.CloseFigure()
  $Graphics.FillPath($Brush, $path)
  $path.Dispose()
}

function Draw-Text($Graphics, [string]$Text, [string]$Family, [float]$Size, $Color, [float]$X, [float]$Y, [bool]$Bold = $false) {
  $style = if ($Bold) { [System.Drawing.FontStyle]::Bold } else { [System.Drawing.FontStyle]::Regular }
  $font = [System.Drawing.Font]::new($Family, $Size, $style, [System.Drawing.GraphicsUnit]::Pixel)
  $brush = [System.Drawing.SolidBrush]::new($Color)
  $Graphics.DrawString($Text, $font, $brush, [System.Drawing.PointF]::new($X, $Y))
  $brush.Dispose()
  $font.Dispose()
}

function Draw-Flower($Graphics, [float]$CenterX, [float]$CenterY, [float]$Scale) {
  $colors = @("#4385F5", "#8959E8", "#55B985", "#4385F5", "#8959E8", "#55B985")
  for ($i = 0; $i -lt 6; $i++) {
    $state = $Graphics.Save()
    $Graphics.TranslateTransform($CenterX, $CenterY)
    $Graphics.RotateTransform($i * 60)
    $brush = [System.Drawing.SolidBrush]::new((Get-Color $colors[$i]))
    $Graphics.FillEllipse($brush, -6 * $Scale, -21 * $Scale, 12 * $Scale, 20 * $Scale)
    $brush.Dispose()
    $Graphics.Restore($state)
  }
  $center = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::White)
  $Graphics.FillEllipse($center, $CenterX - 4 * $Scale, $CenterY - 4 * $Scale, 8 * $Scale, 8 * $Scale)
  $center.Dispose()
}

$background = [System.Drawing.Drawing2D.LinearGradientBrush]::new(
  [System.Drawing.Rectangle]::new(0, 0, $width, $height),
  (Get-Color "#F5F8FF"), (Get-Color "#F8F5FC"), 25
)
$graphics.FillRectangle($background, 0, 0, $width, $height)
$background.Dispose()

$blueWash = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(30, 67, 133, 245))
$greenWash = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(25, 85, 185, 133))
$purpleWash = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(24, 137, 89, 232))
$graphics.FillEllipse($blueWash, 770, -240, 530, 500)
$graphics.FillEllipse($greenWash, 885, 400, 430, 370)
$graphics.FillEllipse($purpleWash, 430, 410, 300, 280)
$blueWash.Dispose(); $greenWash.Dispose(); $purpleWash.Dispose()

$white = [System.Drawing.Color]::White
$navy = Get-Color "#202A43"
$muted = Get-Color "#66728D"
$blue = Get-Color "#4385F5"
$green = Get-Color "#55B985"
$purple = Get-Color "#8959E8"
$paleBlue = Get-Color "#EEF3FF"
$paleGreen = Get-Color "#EDF8F2"
$palePurple = Get-Color "#F3EEFD"

$logoTile = [System.Drawing.SolidBrush]::new($white)
Fill-RoundedRect $graphics $logoTile 88 70 66 66 20
$logoTile.Dispose()
Draw-Flower $graphics 121 103 1.12
Draw-Text $graphics "nylo" "Georgia" 36 $navy 171 76 $true
Draw-Text $graphics "A QUIETER PLACE TO LAND" "Segoe UI" 12 $muted 174 116 $true

Draw-Text $graphics "A little space" "Georgia" 52 $navy 88 198
Draw-Text $graphics "to feel like" "Georgia" 52 $navy 88 258
Draw-Text $graphics "yourself." "Georgia" 52 $navy 88 318
Draw-Text $graphics "Check in. Write it out. Find a gentler next step." "Segoe UI" 19 $muted 92 405

$dotBlue = [System.Drawing.SolidBrush]::new($blue)
$dotGreen = [System.Drawing.SolidBrush]::new($green)
$dotPurple = [System.Drawing.SolidBrush]::new($purple)
$dotLite = [System.Drawing.SolidBrush]::new($paleBlue)
$graphics.FillEllipse($dotBlue, 92, 496, 13, 13)
$graphics.FillEllipse($dotGreen, 116, 496, 13, 13)
$graphics.FillEllipse($dotPurple, 140, 496, 13, 13)
$dotBlue.Dispose(); $dotGreen.Dispose(); $dotPurple.Dispose(); $dotLite.Dispose()
Draw-Text $graphics "A private journal, mood check-ins, and small moments of care." "Segoe UI" 15 $muted 170 490
Draw-Text $graphics "At your own pace. In your own words." "Segoe UI" 15 $muted 170 515

$shadow = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(30, 37, 51, 84))
$cardBrush = [System.Drawing.SolidBrush]::new($white)
Fill-RoundedRect $graphics $shadow 683 77 446 492 32
Fill-RoundedRect $graphics $cardBrush 670 66 446 492 32
$shadow.Dispose(); $cardBrush.Dispose()

$pill = [System.Drawing.SolidBrush]::new($paleGreen)
Fill-RoundedRect $graphics $pill 710 102 172 31 15
$pill.Dispose()
Draw-Text $graphics "A MOMENT FOR YOU" "Segoe UI" 12 $green 730 109 $true
Draw-Text $graphics "How are you feeling?" "Georgia" 29 $navy 710 159
Draw-Text $graphics "There is no right answer. Start wherever you are." "Segoe UI" 14 $muted 712 203

$faces = @(
  @{ X = 713; Fill = $paleBlue; Accent = $blue; Label = "Good" },
  @{ X = 790; Fill = $paleGreen; Accent = $green; Label = "Calm" },
  @{ X = 867; Fill = $palePurple; Accent = $purple; Label = "Tired" },
  @{ X = 944; Fill = $paleBlue; Accent = $blue; Label = "Unsure" }
)
foreach ($face in $faces) {
  $tile = [System.Drawing.SolidBrush]::new($face.Fill)
  $accent = [System.Drawing.SolidBrush]::new($face.Accent)
  Fill-RoundedRect $graphics $tile $face.X 242 64 83 17
  $graphics.FillEllipse($accent, $face.X + 26, 257, 12, 12)
  $graphics.FillEllipse($accent, $face.X + 18, 278, 4, 4)
  $graphics.FillEllipse($accent, $face.X + 42, 278, 4, 4)
  $graphics.DrawArc([System.Drawing.Pens]::DarkGray, $face.X + 24, 280, 18, 12, 15, 150)
  Draw-Text $graphics $face.Label "Segoe UI" 11 $muted ($face.X + 13) 301
  $tile.Dispose(); $accent.Dispose()
}

$rule = [System.Drawing.SolidBrush]::new((Get-Color "#EDF0F7"))
$graphics.FillRectangle($rule, 710, 350, 366, 1)
$rule.Dispose()
Draw-Text $graphics "A gentle place to begin" "Segoe UI" 13 $muted 710 370 $true
$journalTile = [System.Drawing.SolidBrush]::new($palePurple)
Fill-RoundedRect $graphics $journalTile 710 399 366 100 20
$journalTile.Dispose()
Draw-Flower $graphics 746 437 0.62
Draw-Text $graphics "What would feel supportive today?" "Georgia" 20 $navy 774 416
Draw-Text $graphics "A small reflection is enough." "Segoe UI" 13 $muted 774 450
$button = [System.Drawing.SolidBrush]::new($blue)
Fill-RoundedRect $graphics $button 710 516 366 1 1
$button.Dispose()
Draw-Text $graphics "Check in | Write it out | Begin again" "Segoe UI" 13 $muted 797 522 $true

$graphics.Dispose()
$output = Join-Path $PSScriptRoot "..\public\nylo-og.png"
$bitmap.Save([System.IO.Path]::GetFullPath($output), [System.Drawing.Imaging.ImageFormat]::Png)
$bitmap.Dispose()
Write-Output "Generated public/nylo-og.png (1200 x 630)."
