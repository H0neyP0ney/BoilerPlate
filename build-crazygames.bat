@echo off
rem Double-clic : build de production CrazyGames (verifications + build + zip crazygames-build.zip).
rem Utilise le bash de Git for Windows. Option : build-crazygames.bat --fast
cd /d "%~dp0"
"C:\Program Files\Git\bin\bash.exe" scripts/build-crazygames.sh %*
echo.
pause
