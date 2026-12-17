; Instalador do ForeverDeck (Inno Setup 6) - montado pelo GitHub Actions
; ISCC /DAppVer=0.1.0 /DSrcDir=<out\ForeverDeck> /DOutDir=<saida> ForeverDeck.iss

#ifndef AppVer
  #define AppVer "0.0.0"
#endif
#define AppId "{{4B7D2E91-3C5A-4F86-A1D9-6E2B8C0F5A37}"
#define AppUMID "com.revmpt.foreverdeck"

[Setup]
AppId={#AppId}
AppName=ForeverDeck
AppVersion={#AppVer}
AppVerName=ForeverDeck {#AppVer}
AppPublisher=revmpt
AppPublisherURL=https://github.com/DaviGerhardt/ForeverDeck
AppSupportURL=https://github.com/DaviGerhardt/ForeverDeck
AppUpdatesURL=https://github.com/DaviGerhardt/ForeverDeck/releases
AppCopyright=by revmpt
VersionInfoVersion={#AppVer}
VersionInfoProductName=ForeverDeck
VersionInfoDescription=Instalador do ForeverDeck
VersionInfoCompany=revmpt
DefaultDirName={localappdata}\Programs\ForeverDeck
PrivilegesRequired=lowest
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableReadyPage=yes
ShowLanguageDialog=no
UsePreviousTasks=yes
CloseApplications=no
OutputDir={#OutDir}
OutputBaseFilename=ForeverDeck-Setup-v{#AppVer}
SetupIconFile=..\..\app\build\icon.ico
UninstallDisplayIcon={app}\ForeverDeck.exe
UninstallDisplayName=ForeverDeck
WizardStyle=modern
WizardSizePercent=100
WizardImageFile=wizard-164.bmp,wizard-205.bmp,wizard-246.bmp,wizard-287.bmp,wizard-328.bmp,wizard-410.bmp
WizardSmallImageFile=small-55.bmp,small-69.bmp,small-82.bmp,small-96.bmp,small-110.bmp,small-138.bmp
WizardImageStretch=yes
Compression=lzma2/ultra64
SolidCompression=yes
LZMAUseSeparateProcess=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible

[Languages]
Name: "pt"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Messages]
pt.SetupWindowTitle=Instalar o ForeverDeck
pt.WelcomeLabel1=Bem-vindo ao ForeverDeck
pt.WelcomeLabel2=Seus presets, efeitos e sons do Premiere Pro na ponta dos dedos.%n%nVamos instalar o ForeverDeck {#AppVer} e colocar o painel dele no Premiere.
pt.SelectTasksLabel2=Escolha os atalhos e clique em Instalar.
pt.ButtonNext=&Avançar >
pt.FinishedHeadingLabel=Tudo pronto!
pt.FinishedLabel=O ForeverDeck foi instalado.%n%nAbra o Premiere e coloque o painel em Janela › Extensões › ForeverDeck (pode deixar pequeno, num canto).
pt.FinishedLabelNoIcons=O ForeverDeck foi instalado.%n%nAbra o Premiere e coloque o painel em Janela › Extensões › ForeverDeck (pode deixar pequeno, num canto).
pt.ConfirmUninstall=Remover o ForeverDeck deste computador?%n%nSeus presets do Premiere e seus sons NÃO são tocados.
pt.UninstalledAll=O ForeverDeck foi removido.

[Tasks]
Name: "desktopicon"; Description: "Criar atalho na Área de Trabalho"; GroupDescription: "Atalhos:"; Flags: unchecked

[InstallDelete]
Type: filesandordirs; Name: "{app}\resources\app"
Type: filesandordirs; Name: "{userappdata}\Adobe\CEP\extensions\ForeverDeck"

[Files]
Source: "{#SrcDir}\*"; DestDir: "{app}"; Excludes: "resources\panel\*"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#SrcDir}\resources\panel\*"; DestDir: "{userappdata}\Adobe\CEP\extensions\ForeverDeck"; Flags: ignoreversion recursesubdirs createallsubdirs

[Registry]
; libera extensões não assinadas no Premiere (sem Creative Cloud, sem loja)
Root: HKCU; Subkey: "Software\Adobe\CSXS.9"; ValueType: string; ValueName: "PlayerDebugMode"; ValueData: "1"
Root: HKCU; Subkey: "Software\Adobe\CSXS.10"; ValueType: string; ValueName: "PlayerDebugMode"; ValueData: "1"
Root: HKCU; Subkey: "Software\Adobe\CSXS.11"; ValueType: string; ValueName: "PlayerDebugMode"; ValueData: "1"
Root: HKCU; Subkey: "Software\Adobe\CSXS.12"; ValueType: string; ValueName: "PlayerDebugMode"; ValueData: "1"
Root: HKCU; Subkey: "Software\Adobe\CSXS.13"; ValueType: string; ValueName: "PlayerDebugMode"; ValueData: "1"
Root: HKCU; Subkey: "Software\Adobe\CSXS.14"; ValueType: string; ValueName: "PlayerDebugMode"; ValueData: "1"
Root: HKCU; Subkey: "Software\Adobe\CSXS.15"; ValueType: string; ValueName: "PlayerDebugMode"; ValueData: "1"
Root: HKCU; Subkey: "Software\Adobe\CSXS.16"; ValueType: string; ValueName: "PlayerDebugMode"; ValueData: "1"

[Icons]
Name: "{autoprograms}\ForeverDeck"; Filename: "{app}\ForeverDeck.exe"; WorkingDir: "{app}"; Comment: "Presets e sons do Premiere"; AppUserModelID: "{#AppUMID}"
Name: "{autodesktop}\ForeverDeck"; Filename: "{app}\ForeverDeck.exe"; WorkingDir: "{app}"; Comment: "Presets e sons do Premiere"; AppUserModelID: "{#AppUMID}"; Tasks: desktopicon

[Run]
Filename: "{app}\ForeverDeck.exe"; Description: "Abrir o ForeverDeck agora"; Flags: nowait postinstall skipifsilent
; atualização automática: abre o app de novo, na bandeja
Filename: "{app}\ForeverDeck.exe"; Parameters: "--hidden"; Flags: nowait runasoriginaluser; Check: Relancar

[UninstallDelete]
Type: filesandordirs; Name: "{app}"
Type: filesandordirs; Name: "{userappdata}\Adobe\CEP\extensions\ForeverDeck"

[Code]
procedure FecharApp();
var R: Integer;
begin
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/im ForeverDeck.exe /f', '', SW_HIDE, ewWaitUntilTerminated, R);
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/im "ForeverDeck Helper.exe" /f', '', SW_HIDE, ewWaitUntilTerminated, R);
  Sleep(600);
end;

function PremiereAberto(): Boolean;
var R: Integer;
begin
  Result := Exec(ExpandConstant('{cmd}'), '/c tasklist /FI "IMAGENAME eq Adobe Premiere Pro.exe" | find /I "Premiere" >nul', '', SW_HIDE, ewWaitUntilTerminated, R) and (R = 0);
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  Result := '';
  while PremiereAberto() do
  begin
    if WizardSilent() then
    begin
      Result := 'Premiere aberto: a atualização fica para quando ele fechar.';
      Exit;
    end;
    if MsgBox('O Premiere Pro está aberto.' + #13#10 + #13#10 + 'Feche o Premiere e clique em OK para continuar a instalação.', mbInformation, MB_OKCANCEL) = IDCANCEL then
    begin
      Result := 'Instalação cancelada: feche o Premiere Pro e rode o instalador de novo.';
      Exit;
    end;
  end;
  FecharApp();
end;

function Relancar(): Boolean;
begin
  Result := ExpandConstant('{param:RELAUNCH|0}') = '1';
end;

function InitializeUninstall(): Boolean;
begin
  FecharApp();
  Result := True;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usPostUninstall then
  begin
    RegDeleteValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run', '{#AppUMID}');
    RegDeleteValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run', 'ForeverDeck');
    RegDeleteValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run', 'electron.app.ForeverDeck');
  end;
end;
