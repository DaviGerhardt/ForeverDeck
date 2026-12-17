# Instala em silêncio, confere tudo no lugar e desinstala (no GitHub Actions).
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$ver = (Get-Content (Join-Path $root 'app/package.json') -Raw | ConvertFrom-Json).version
$setup = Join-Path $root "out/ForeverDeck-Setup-v$ver.exe"
$p = Start-Process $setup -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART' -Wait -PassThru
if ($p.ExitCode -ne 0) { throw "Instalacao falhou ($($p.ExitCode))" }
$app = Join-Path $env:LOCALAPPDATA 'Programs/ForeverDeck'
$cep = Join-Path $env:APPDATA 'Adobe/CEP/extensions/ForeverDeck'
foreach ($f in @("$app/ForeverDeck.exe", "$app/resources/helper/ForeverDeck Helper.exe", "$app/resources/app/main.js", "$cep/CSXS/manifest.xml", "$cep/jsx/host.jsx", "$cep/slot.html")) {
  if (-not (Test-Path $f)) { throw "Faltando depois de instalar: $f" }
}
foreach ($v in 9..16) {
  $val = (Get-ItemProperty "HKCU:\Software\Adobe\CSXS.$v" -ErrorAction SilentlyContinue).PlayerDebugMode
  if ($val -ne '1') { throw "PlayerDebugMode nao ligado em CSXS.$v" }
}
# o ajudante responde?
$psi = New-Object System.Diagnostics.ProcessStartInfo "$app/resources/helper/ForeverDeck Helper.exe"
$psi.RedirectStandardInput = $true; $psi.RedirectStandardOutput = $true; $psi.UseShellExecute = $false
$h = [System.Diagnostics.Process]::Start($psi)
$h.StandardInput.WriteLine('{"id":1,"cmd":"ping"}')
$line = $h.StandardOutput.ReadLine(); $h.Kill()
if ($line -notmatch '"pong":true') { throw "Ajudante nao respondeu: $line" }
Write-Host "Ajudante: $line"
$un = Join-Path $app 'unins000.exe'
$p = Start-Process $un -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART' -Wait -PassThru
Start-Sleep 2
if (Test-Path $cep) { throw 'O painel ficou para tras depois de desinstalar.' }
Write-Host 'OK: instalar, conferir e desinstalar'
