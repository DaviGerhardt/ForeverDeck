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
; pasta: pergunta na primeira instalação; nas atualizações usa a mesma
DisableDirPage=auto
DisableProgramGroupPage=yes
; boas-vindas com o logo girando (nas atualizações automáticas, silenciosas, não aparece)
DisableWelcomePage=no
DisableReadyPage=no
ShowLanguageDialog=no
UsePreviousTasks=yes
CloseApplications=no
OutputDir={#OutDir}
OutputBaseFilename=ForeverDeck-Setup-v{#AppVer}
SetupIconFile=..\..\app\build\icon.ico
UninstallDisplayIcon={app}\ForeverDeck.exe
UninstallDisplayName=ForeverDeck
WizardStyle=modern dark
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
pt.SelectDirLabel3=O ForeverDeck vai ser instalado nesta pasta. Para trocar, clique em Procurar.
pt.SelectDirBrowseLabel=Clique em Avançar para continuar.
pt.SelectTasksDesc=Do jeito que você preferir.
pt.SelectTasksLabel2=Marque o que quiser e clique em Avançar.
pt.WizardReady=Pronto para instalar
pt.ReadyLabel1=Confira e clique em Instalar.
pt.ReadyLabel2a=Confira e clique em Instalar.
pt.ReadyLabel2b=Confira e clique em Instalar.
pt.ButtonNext=&Avançar >
pt.FinishedHeadingLabel=Tudo pronto!
pt.FinishedLabel=O ForeverDeck foi instalado.%n%nAbra o Premiere e coloque o painel em Janela › Extensões › ForeverDeck (pode deixar pequeno, num canto).
pt.FinishedLabelNoIcons=O ForeverDeck foi instalado.%n%nAbra o Premiere e coloque o painel em Janela › Extensões › ForeverDeck (pode deixar pequeno, num canto).
pt.ConfirmUninstall=Remover o ForeverDeck deste computador?%n%nSeus presets do Premiere e seus sons NÃO são tocados.
pt.UninstalledAll=O ForeverDeck foi removido.

[Tasks]
Name: "desktopicon"; Description: "Colocar o ForeverDeck na Área de Trabalho"; GroupDescription: "Atalho:"; Flags: unchecked

[InstallDelete]
Type: filesandordirs; Name: "{app}\resources\app"
Type: filesandordirs; Name: "{userappdata}\Adobe\CEP\extensions\ForeverDeck"

[Files]
; quadros do redemoinho girando (só para a tela do instalador; ficam no topo para abrir rápido)
Source: "anim\*.bmp"; Flags: dontcopy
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
; atualização automática: abre o app de novo, com a janela aberta
Filename: "{app}\ForeverDeck.exe"; Flags: nowait runasoriginaluser; Check: Relancar

[UninstallDelete]
Type: filesandordirs; Name: "{app}"
Type: filesandordirs; Name: "{userappdata}\Adobe\CEP\extensions\ForeverDeck"

[Code]
const
  QUADROS = 36;
type
  TQuadros = array of TBitmap;
var
  ModoPage: TInputOptionWizardPage;
  DesinstStr, VersaoAnt: String;
  Lixo: Boolean;
  Desinstalou: Boolean;
  // animação: o redemoinho do logo gira
  GrandeQ, PequenoQ: TQuadros;
  Grande, Pequeno: TBitmapImage;
  GW, GH, GX0, GY0, GX1, GY1: Integer;
  Quadro, Passo, Conta: Integer;
  Relogio: LongWord;

function SetTimer(hWnd, nIDEvent, uElapse, lpTimerFunc: LongWord): LongWord; external 'SetTimer@user32.dll stdcall';
function KillTimer(hWnd, uIDEvent: LongWord): BOOL; external 'KillTimer@user32.dll stdcall';

function Dois(N: Integer): String;
begin
  Result := IntToStr(N);
  if N < 10 then Result := '0' + Result;
end;

// carrega os quadros de um tamanho; qualquer falha = sem animação (o instalador segue igual)
function Carregar(Pre: String; var L: TQuadros): Boolean;
var I: Integer; F: String;
begin
  Result := False;
  try
    SetArrayLength(L, QUADROS);
    for I := 0 to QUADROS - 1 do
    begin
      F := Pre + '-' + Dois(I) + '.bmp';
      ExtractTemporaryFile(F);
      L[I] := TBitmap.Create;
      L[I].LoadFromFile(ExpandConstant('{tmp}\') + F);
    end;
    Result := True;
  except
    SetArrayLength(L, 0);
  end;
end;

procedure PorGrande(Base: TBitmapImage);
begin
  if Grande = nil then Exit;
  Grande.Parent := Base.Parent;
  Grande.SetBounds(Base.Left + (GX0 * Base.Width) div GW, Base.Top + (GY0 * Base.Height) div GH,
    ((GX1 - GX0) * Base.Width) div GW, ((GY1 - GY0) * Base.Height) div GH);
  Grande.BringToFront;
end;

procedure Girar(H, Msg, Id, Tempo: LongWord);
begin
  try
    Conta := Conta + 1;
    if Conta < Passo then Exit;
    Conta := 0;
    Quadro := (Quadro + 1) mod QUADROS;
    if (Grande <> nil) and Grande.Parent.Visible then Grande.Bitmap.Assign(GrandeQ[Quadro]);
    if (Pequeno <> nil) and Pequeno.Parent.Visible then Pequeno.Bitmap.Assign(PequenoQ[Quadro]);
  except
    KillTimer(0, Relogio);
    Relogio := 0;
  end;
end;

procedure IniciarAnimacao();
var B: TBitmapImage; W, S: Integer;
begin
  try
    B := WizardForm.WizardBitmapImage;
    W := B.Width;
    if W <= 170 then begin GW := 164; GH := 314; GX0 := 40; GY0 := 69; GX1 := 133; GY1 := 172; end
    else if W <= 250 then begin GW := 246; GH := 471; GX0 := 62; GY0 := 103; GX1 := 199; GY1 := 255; end
    else begin GW := 328; GH := 628; GX0 := 81; GY0 := 138; GX1 := 265; GY1 := 341; end;
    if Carregar('w' + IntToStr(GW), GrandeQ) then
    begin
      Grande := TBitmapImage.Create(WizardForm);
      Grande.Stretch := True;
      Grande.Bitmap.Assign(GrandeQ[0]);
      PorGrande(B);
    end;
    W := WizardForm.WizardSmallBitmapImage.Width;
    if W <= 60 then S := 55 else if W <= 90 then S := 82 else S := 110;
    if Carregar('s' + IntToStr(S), PequenoQ) then
    begin
      Pequeno := TBitmapImage.Create(WizardForm);
      Pequeno.Parent := WizardForm.WizardSmallBitmapImage.Parent;
      Pequeno.Stretch := True;
      Pequeno.SetBounds(WizardForm.WizardSmallBitmapImage.Left, WizardForm.WizardSmallBitmapImage.Top,
        WizardForm.WizardSmallBitmapImage.Width, WizardForm.WizardSmallBitmapImage.Height);
      Pequeno.Bitmap.Assign(PequenoQ[0]);
      Pequeno.BringToFront;
    end;
    if (Grande = nil) and (Pequeno = nil) then Exit;
    // 1 volta a cada 3,6 segundos; instalando, 2 vezes mais rápido
    Passo := 2;
    Relogio := SetTimer(0, 0, 50, CreateCallback(@Girar));
  except
    Grande := nil;
    Pequeno := nil;
  end;
end;

procedure CurPageChanged(CurPageID: Integer);
begin
  if CurPageID = wpFinished then PorGrande(WizardForm.WizardBitmapImage2)
  else if CurPageID = wpWelcome then PorGrande(WizardForm.WizardBitmapImage);
  if Pequeno <> nil then Pequeno.Visible := WizardForm.WizardSmallBitmapImage.Visible;
  if CurPageID = wpInstalling then Passo := 1 else Passo := 2;
end;

procedure DeinitializeSetup();
begin
  if Relogio <> 0 then KillTimer(0, Relogio);
  Relogio := 0;
end;

// já tem um ForeverDeck instalado? (o mesmo AppId do [Setup])
function JaInstalado(): Boolean;
var K: String;
begin
  K := 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{4B7D2E91-3C5A-4F86-A1D9-6E2B8C0F5A37}_is1';
  Result := RegQueryStringValue(HKCU, K, 'UninstallString', DesinstStr);
  if not Result then Result := RegQueryStringValue(HKLM, K, 'UninstallString', DesinstStr);
  VersaoAnt := '';
  if Result then
    if not RegQueryStringValue(HKCU, K, 'DisplayVersion', VersaoAnt) then
      Lixo := RegQueryStringValue(HKLM, K, 'DisplayVersion', VersaoAnt);
end;

// instalado de novo: escolher entre atualizar/reparar e desinstalar
procedure InitializeWizard();
var Sub: String;
begin
  if WizardSilent() then Exit;
  IniciarAnimacao();
  if not JaInstalado() then Exit;
  if VersaoAnt <> '' then Sub := 'Instalado: versão ' + VersaoAnt + '   ·   Este instalador: versão {#AppVer}'
  else Sub := 'Este instalador: versão {#AppVer}';
  ModoPage := CreateInputOptionPage(wpWelcome, 'O ForeverDeck já está neste computador', Sub,
    'O que você quer fazer?', True, False);
  ModoPage.Add('Atualizar / reparar o ForeverDeck  (suas configurações, teclas e favoritos ficam como estão)');
  ModoPage.Add('Desinstalar o ForeverDeck');
  ModoPage.SelectedValueIndex := 0;
end;

function NextButtonClick(CurPageID: Integer): Boolean;
var R: Integer;
begin
  Result := True;
  if (ModoPage = nil) or (CurPageID <> ModoPage.ID) or (ModoPage.SelectedValueIndex <> 1) then Exit;
  Result := False;
  if MsgBox('Desinstalar o ForeverDeck?' + #13#10 + #13#10 + 'Seus presets do Premiere e seus sons NÃO são tocados.', mbConfirmation, MB_YESNO) <> IDYES then Exit;
  if Exec(RemoveQuotes(DesinstStr), '/SILENT /NORESTART', '', SW_SHOW, ewWaitUntilTerminated, R) then
    MsgBox('O ForeverDeck foi removido.' + #13#10 + 'Seus presets do Premiere e seus sons não foram tocados.', mbInformation, MB_OK)
  else
    MsgBox('Não consegui abrir o desinstalador. Use Configurações do Windows › Aplicativos › ForeverDeck.', mbError, MB_OK);
  Desinstalou := True;
  WizardForm.Close;
end;

procedure CancelButtonClick(CurPageID: Integer; var Cancel, Confirm: Boolean);
begin
  if Desinstalou then Confirm := False;
end;

// resumo antes de instalar
function UpdateReadyMemo(Space, NewLine, MemoUserInfoInfo, MemoDirInfo, MemoTypeInfo, MemoComponentsInfo, MemoGroupInfo, MemoTasksInfo: String): String;
begin
  Result := 'ForeverDeck {#AppVer}' + NewLine + NewLine +
    'Pasta:' + NewLine + Space + ExpandConstant('{app}') + NewLine + NewLine +
    'Painel do Premiere:' + NewLine + Space + 'Janela › Extensões › ForeverDeck' + NewLine + NewLine;
  if MemoTasksInfo <> '' then Result := Result + MemoTasksInfo + NewLine + NewLine;
  Result := Result + 'Seus presets do Premiere e seus sons não são tocados.';
end;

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
