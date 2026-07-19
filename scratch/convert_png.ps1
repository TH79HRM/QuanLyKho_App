[Reflection.Assembly]::LoadWithPartialName("System.Drawing") | Out-Null
$src = "f:\Project_XinXo\QuanLyKhoHCM\AppCuaToi\assets\icons\logo.png"
$img = [System.Drawing.Image]::FromFile($src)
$img.Save($src + ".tmp", [System.Drawing.Imaging.ImageFormat]::Png)
$img.Dispose()
Move-Item -Path ($src + ".tmp") -Destination $src -Force
Write-Host "Success converting logo.png to actual PNG"
