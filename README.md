# ForeverDeck

Presets, efeitos e sons do Premiere Pro na ponta dos dedos: busca rápida no **Shift + Espaço**, atalhos com som junto e uma biblioteca que reconhece tudo sozinha.

by revmpt · só Windows

> **Versão 0.1 (teste).** O objetivo é testar no seu Premiere a aplicação nativa dos presets e os atalhos registrados no próprio Premiere.

## Instalar
1. Feche o Premiere.
2. Baixe o `ForeverDeck-Setup-vX.exe` em [Releases](https://github.com/DaviGerhardt/ForeverDeck/releases) e dê dois cliques.
3. No Premiere: **Janela › Extensões › ForeverDeck**. O painel é só uma bolinha de status: pode deixar pequeno, num canto.

Sem Creative Cloud: o instalador copia o painel para `%APPDATA%\Adobe\CEP\extensions\ForeverDeck` e libera extensões não assinadas (`PlayerDebugMode`).

## Teclas
Você escolhe a tecla de cada preset no próprio ForeverDeck (Biblioteca › “Escolher tecla”), sem configurar nada no Premiere.
Quem usava o Preset Pilot já começa com as mesmas teclas. Para não aplicar duas vezes, feche o Preset Pilot.

- Só funcionam com o **Premiere na frente** (sem diálogo nem menu aberto).
- **Digitando num campo**, a tecla vai para o campo normalmente.
- Teclas que você não escolheu continuam sendo do Premiere.
- **Pausar atalhos** fica no ícone perto do relógio.
- A busca rápida começa em Shift + Espaço (dá para trocar na aba Atalhos).

## Como funciona
| Parte | Onde |
|---|---|
| App da bandeja: dashboard, busca, leitura de presets e sons | `app/` |
| Leitura do arquivo de presets do Premiere (pastas, efeitos, keyframes) | `app/lib/presets.js` |
| Aplicação nativa: acha o painel Effects sozinho, busca o preset, aplica e confere | `app/lib/apply.js` |
| Ponte com o painel (127.0.0.1:47860) | `app/lib/bridge.js` |
| Ajudante do Windows (teclas dos presets, teclado, mouse, foco, captura de tela) | `helper/Helper.cs` |
| Painel do Premiere (CEP + ExtendScript) | `panel/` |
| Instalador (Inno Setup) e montagem no GitHub Actions | `release/`, `.github/workflows/release.yml` |

Dados em `%APPDATA%\ForeverDeck`: só configurações e um índice minúsculo dos sons (onde cada som começa). Nenhum áudio é copiado.
Se uma aplicação falhar, as capturas da tela de cada passo ficam em `%APPDATA%\ForeverDeck\diagnostico`.

## Publicar uma versão
Aumente a versão em `app/package.json`, `panel/CSXS/manifest.xml` e `latest.json` e faça push na `main`. A Action testa, monta o Setup e cria o Release.

## Testes
`node tests/run.js`
