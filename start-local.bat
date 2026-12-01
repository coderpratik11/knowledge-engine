@echo off
setlocal
set "PROJECT_DIR=%~dp0"

netstat -ano -p tcp | findstr /R /C:":4321 .*LISTENING" >nul
if errorlevel 1 (
    start "Knowledge Engine - Site" /D "%PROJECT_DIR%" cmd /k "npm run dev"
) else (
    echo Port 4321 is already listening; skipping the site server.
)

netstat -ano -p tcp | findstr /R /C:":4322 .*LISTENING" >nul
if errorlevel 1 (
    start "Knowledge Engine - Markdown API" /D "%PROJECT_DIR%" cmd /k "npm run editor"
) else (
    echo Port 4322 is already listening; skipping the Markdown API.
)

endlocal
