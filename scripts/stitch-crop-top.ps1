# Crops the top band of a tall Stitch screenshot and scales it down, so the
# chrome can be compared against the browser at a readable size.
param(
    [Parameter(Mandatory = $true)][string] $Source,
    [Parameter(Mandatory = $true)][string] $Target,
    [int] $Height = 1900,
    [int] $Width = 1440
)

Add-Type -AssemblyName System.Drawing

$image = [System.Drawing.Image]::FromFile($Source)
try {
    $crop = New-Object System.Drawing.Rectangle(0, 0, $image.Width, [Math]::Min($Height, $image.Height))
    $scale = $Width / $image.Width
    $outHeight = [int]($crop.Height * $scale)

    $bitmap = New-Object System.Drawing.Bitmap($Width, $outHeight)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $dest = New-Object System.Drawing.Rectangle(0, 0, $Width, $outHeight)
    $graphics.DrawImage($image, $dest, $crop, [System.Drawing.GraphicsUnit]::Pixel)
    $graphics.Dispose()

    $bitmap.Save($Target, [System.Drawing.Imaging.ImageFormat]::Jpeg)
    $bitmap.Dispose()
    Write-Output ("wrote {0} ({1}x{2})" -f $Target, $Width, $outHeight)
}
finally {
    $image.Dispose()
}
