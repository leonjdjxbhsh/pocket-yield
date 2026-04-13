@echo off
cd /d "%~dp0"
echo Running Pocket Yield smoke test...
npm run smoke
echo.
echo If you see "Smoke test passed.", the app is ready for demo recording.
pause
