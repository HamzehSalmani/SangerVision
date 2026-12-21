$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$icon = [Drawing.Icon]::new((Resolve-Path 'source/App/vision/Vision.ico').Path,256,256)
$logo = $icon.ToBitmap()
function New-WizardArt([int]$w,[int]$h,[string]$name) {
    $bmp = [Drawing.Bitmap]::new($w,$h,[Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $g = [Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = 'AntiAlias'
    $g.InterpolationMode = 'HighQualityBicubic'
    $g.Clear([Drawing.Color]::White)
    if ($w -eq $h) {
        $g.DrawImage($logo,0,0,$w,$h)
    } else {
        $rect = [Drawing.Rectangle]::new(0,0,$w,$h)
        $brush = [Drawing.Drawing2D.LinearGradientBrush]::new($rect,[Drawing.Color]::FromArgb(12,39,61),[Drawing.Color]::FromArgb(5,96,94),90.0)
        $g.FillRectangle($brush,$rect)
        $g.DrawImage($logo,141,204,210,210)
        $font = [Drawing.Font]::new('Segoe UI',54,[Drawing.FontStyle]::Bold,[Drawing.GraphicsUnit]::Pixel)
        $label = 'SangerVision'
        $g.DrawString($label,$font,[Drawing.Brushes]::White,($w-$g.MeasureString($label,$font).Width)/2,437)
        $colors = @('#6EE7CA','#90C8FF','#F2BC74','#FF909F')
        for ($j=0;$j -lt 4;$j++) {
            $pen = [Drawing.Pen]::new([Drawing.ColorTranslator]::FromHtml($colors[$j]),5)
            $points = [Collections.Generic.List[Drawing.PointF]]::new()
            for ($x=0;$x -lt $w;$x++) {
                $y=790 + $j*4
                for ($k=$j;$k -lt 11;$k+=4) {
                    $y-=(83+67*[Math]::Pow([Math]::Sin($k*2.3),2))*[Math]::Exp(-[Math]::Pow(($x-15-47*$k)/19,2))
                }
                $points.Add([Drawing.PointF]::new($x,$y))
            }
            $g.DrawLines($pen,$points.ToArray())
            $pen.Dispose()
        }
        $font.Dispose()
        $brush.Dispose()
    }
    $bmp.Save((Join-Path $PWD $name),[Drawing.Imaging.ImageFormat]::Bmp)
    $g.Dispose()
    $bmp.Dispose()
}
New-WizardArt 492 942 'wizard.bmp'
New-WizardArt 128 128 'badge.bmp'
$logo.Dispose()
$icon.Dispose()
