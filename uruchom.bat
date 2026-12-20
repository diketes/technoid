@echo off
rem Podglad nowej strony Technoid: lokalny serwer + przegladarka.
rem Okno serwera startuje zminimalizowane na pasku zadan - zamkniecie go wylacza podglad.
cd /d "%~dp0"
if /i not "%~1"=="--okno" (
  start "Technoid - podglad strony (zamknij, aby wylaczyc)" /min cmd /c ""%~f0" --okno"
  exit /b
)
python narzedzia\serwer.py 5195 --otworz
if errorlevel 1 pause
