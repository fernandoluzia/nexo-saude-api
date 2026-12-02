@echo off
title NEXO Saude
cd /d "%~dp0"

echo Iniciando NEXO Saude...
echo Acesse http://localhost:3000/login.html
echo Mantenha esta janela aberta.

node index.js
pause
