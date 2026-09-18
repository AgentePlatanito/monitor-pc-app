@echo off
REM Detiene el servidor del frontend (npm run serve, puerto 4173).

setlocal enabledelayedexpansion
set FOUND=0

for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":4173" ^| findstr "LISTENING"') do (
    echo Deteniendo proceso PID %%P en el puerto 4173...
    taskkill /PID %%P /F >nul 2>&1
    set FOUND=1
)

if "%FOUND%"=="0" (
    echo No se encontro ningun servidor corriendo en el puerto 4173.
) else (
    echo Servidor detenido.
)

pause
