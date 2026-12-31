# Installs the latest Binder on Windows:
#   irm https://raw.githubusercontent.com/TheTahsinShahriar/Binder/main/install.ps1 | iex
$ErrorActionPreference = 'Stop'
$setup = Join-Path $env:TEMP 'Binder-setup.exe'
Write-Host 'Downloading Binder...'
Invoke-WebRequest 'https://github.com/TheTahsinShahriar/Binder/releases/latest/download/Binder-windows-x64-setup.exe' -OutFile $setup -UseBasicParsing
Write-Host 'Installing...'
Start-Process $setup -ArgumentList '/S' -Wait
Remove-Item $setup
Write-Host 'Binder is installed. Find it in the Start menu.'
