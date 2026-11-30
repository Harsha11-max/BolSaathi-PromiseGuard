@echo off
setlocal
cd /d "%~dp0"
echo.
echo =========================================
echo    BolSaathi - Voice-First Shop OS
echo =========================================
echo.
echo Opening http://localhost:5500
start "" "http://localhost:5500"
where py >nul 2>&1
if not errorlevel 1 (
    py -m http.server 5500
) else (
    python -m http.server 5500
)
echo.
echo Could not start the local server. Please install Python and retry.
pause
