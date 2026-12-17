# Monta o ForeverDeck para Windows no GitHub Actions: out/ForeverDeck (app + ajudante + painel do Premiere).
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = Split-Path $PSScriptRoot -Parent
$ver = (Get-Content (Join-Path $root 'app/package.json') -Raw | ConvertFrom-Json).version
$electron = '37.10.3'
$out = Join-Path $root 'out'
if (Test-Path $out) { Remove-Item $out -Recurse -Force }
$appDir = Join-Path $out 'ForeverDeck'
New-Item -ItemType Directory -Force -Path $appDir | Out-Null

# motor do app (Windows 64 bits); o nome do motor não aparece em lugar nenhum
$ez = Join-Path $out 'motor.zip'
Invoke-WebRequest "https://github.com/electron/electron/releases/download/v$electron/electron-v$electron-win32-x64.zip" -OutFile $ez
Expand-Archive $ez -DestinationPath $appDir
Remove-Item $ez
Remove-Item (Join-Path $appDir 'resources/default_app.asar') -Force
Get-ChildItem (Join-Path $appDir 'locales') -Filter *.pak | Where-Object { $_.Name -notin @('en-US.pak', 'pt-BR.pak', 'pt-PT.pak') } | Remove-Item
Remove-Item (Join-Path $appDir 'LICENSES.chromium.html') -ErrorAction SilentlyContinue
Rename-Item (Join-Path $appDir 'electron.exe') 'ForeverDeck.exe'

# o app em si
Copy-Item (Join-Path $root 'app') (Join-Path $appDir 'resources/app') -Recurse

# ajudante do Windows (teclado, mouse, foco, captura de tela), compilado com o C# que já vem no Windows
$csc = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
$helperDir = Join-Path $appDir 'resources/helper'
New-Item -ItemType Directory -Force -Path $helperDir | Out-Null
# leitura do campo em foco (para a tecla digitar normal quando você está escrevendo num campo do Premiere)
$wpf = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/WPF'
$uia = @()
if ((Test-Path (Join-Path $wpf 'UIAutomationClient.dll')) -and (Test-Path (Join-Path $wpf 'UIAutomationTypes.dll'))) {
  $uia = @('/define:UIA', "/r:$(Join-Path $wpf 'UIAutomationClient.dll')", "/r:$(Join-Path $wpf 'UIAutomationTypes.dll')", "/r:$(Join-Path $wpf 'WindowsBase.dll')")
} else { Write-Warning 'UIAutomation nao encontrado: o ajudante usa so o cursor de texto' }
& $csc /nologo /target:winexe /platform:x64 /optimize+ @uia "/win32icon:$(Join-Path $root 'app/build/icon.ico')" /r:System.Web.Extensions.dll /r:System.Drawing.dll "/out:$(Join-Path $helperDir 'ForeverDeck Helper.exe')" (Join-Path $root 'helper/Helper.cs')
if ($LASTEXITCODE -ne 0) { throw "Falha ao compilar o ajudante (codigo $LASTEXITCODE)." }

# painel do Premiere (o instalador copia para a pasta de extensões)
Copy-Item (Join-Path $root 'panel') (Join-Path $appDir 'resources/panel') -Recurse

# ícone e nome no .exe
$rc = Join-Path $out 'rcedit.exe'
Invoke-WebRequest 'https://github.com/electron/rcedit/releases/download/v2.0.0/rcedit-x64.exe' -OutFile $rc
& $rc (Join-Path $appDir 'ForeverDeck.exe') `
  --set-icon (Join-Path $root 'app/build/icon.ico') `
  --set-file-version $ver --set-product-version $ver `
  --set-version-string ProductName 'ForeverDeck' `
  --set-version-string FileDescription 'ForeverDeck' `
  --set-version-string CompanyName 'revmpt' `
  --set-version-string LegalCopyright 'by revmpt' `
  --set-version-string OriginalFilename 'ForeverDeck.exe' `
  --set-version-string InternalName 'ForeverDeck'
if ($LASTEXITCODE -ne 0) { throw "Falha ao aplicar o icone (codigo $LASTEXITCODE)." }
Remove-Item $rc
Write-Host "OK: $appDir"
