@echo off
setlocal EnableExtensions
chcp 65001 >nul
title Autowerk - Lokaler Fahrzeug- und Wartungsassistent

cd /d "%~dp0"

rem Node.js zum PATH hinzufuegen (lokale Benutzer- und Systeminstallation)
if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" (
  set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"
)
if exist "%ProgramFiles%\nodejs\node.exe" (
  set "PATH=%ProgramFiles%\nodejs;%PATH%"
)

echo.
echo ====================================================================
echo   AUTOWERK - Dein lokaler Fahrzeug- und Wartungsassistent
echo ====================================================================
echo.

where node.exe >nul 2>&1
if errorlevel 1 (
  echo [FEHLER] Node.js ^(node.exe^) wurde nicht gefunden.
  echo Bitte installiere Node.js 22.5+ oder 24 LTS unter https://nodejs.org
  echo und starte diese Datei danach erneut.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [1/3] Installiere Abhaengigkeiten ^(npm install^)...
  call npm.cmd install
  if errorlevel 1 (
    echo [FEHLER] npm install ist fehlgeschlagen.
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" goto :do_build
if not exist "dist-server\server\index.js" goto :do_build
goto :start_server

:do_build
echo [2/3] Erstelle Autowerk-Anwendung ^(Frontend ^& Server^)...
call npm.cmd run build
if errorlevel 1 (
  echo [FEHLER] Build fehlgeschlagen. Bitte pruefe die Meldungen oben.
  pause
  exit /b 1
)

:start_server
set "PORT=3140"
echo [3/3] Starte Autowerk auf http://localhost:%PORT% ...
echo.
echo   - Browser oeffnet sich automatisch in 2 Sekunden.
echo   - Zum Beenden dieses Fenster schliessen oder Strg+C druecken.
echo   - Deine Daten liegen lokal im Ordner: %cd%\data
echo.

start /b "" cmd /c "timeout /t 2 /nobreak >nul && start "" http://localhost:%PORT%"

node.exe dist-server\server\index.js
set "EXIT_CODE=%ERRORLEVEL%"

echo.
if not "%EXIT_CODE%"=="0" (
  echo [HINWEIS] Autowerk wurde mit Fehlercode %EXIT_CODE% beendet.
  pause
)

endlocal
exit /b %EXIT_CODE%
