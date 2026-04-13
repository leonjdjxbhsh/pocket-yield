@echo off
cd /d "%~dp0"
echo Starting Pocket Yield...
start "Pocket Yield Server" cmd /k "cd /d ""%~dp0"" && npm run dev"
timeout /t 4 /nobreak >nul
start "" http://localhost:3000
echo Browser opening...
