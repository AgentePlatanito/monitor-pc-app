@echo off
REM Compila el frontend y lo sirve en segundo plano, sin dejar consola abierta.
REM El backend (LibreHardwareMonitor) ya arranca solo con Windows, no se toca aqui.

cd /d "%~dp0\.."

echo Compilando el dashboard...
call npm run build

echo Iniciando el servidor en segundo plano (sin consola visible)...
wscript.exe "%~dp0run-hidden.vbs" "%~dp0.."

exit
