@echo off
REM Inicia / detiene el Monitor PC. Sin argumento muestra un menu.
REM Uso: monitor.bat [start^|stop^|restart^|status^|build]
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0monitor.ps1" %*
