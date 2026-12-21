@echo off
setlocal DisableDelayedExpansion
chcp 65001 >nul 2>&1
title Instalacao da Audita para Chrome
echo Audita Advocacia - Conexao com o Codex
echo.
if not exist "%~dp0manifest.json" goto incompleto
if not exist "%~dp0codex\instalar.mjs" goto incompleto
if not exist "%~dp0codex\host.mjs" goto incompleto
if not exist "%~dp0codex\localizar.mjs" goto incompleto
for %%I in (node.exe) do set "AUDITA_NODE=%%~$PATH:I"
if not defined AUDITA_NODE goto semnode
"%AUDITA_NODE%" -e "process.exit(Number(process.versions.node.split('.')[0]) >= 20 ? 0 : 1)"
if errorlevel 1 goto semnode
"%AUDITA_NODE%" "%~dp0codex\instalar.mjs"
if errorlevel 1 goto falha
echo.
echo No Chrome, abra chrome://extensions e ative o Modo do desenvolvedor.
echo Clique em Carregar sem compactacao e selecione esta pasta:
echo "%~dp0"
echo.
pause
exit /b 0

:semnode
echo Instale o Node.js 20 ou superior pelo site nodejs.org e abra este arquivo novamente.
goto falha

:incompleto
echo Clique com o botao direito no ZIP, escolha Extrair tudo e abra o instalador na pasta extraida.

:falha
echo Se precisar de ajuda, envie ao suporte a mensagem acima.
pause
exit /b 1
