@echo off
cd /d "%~dp0"
set "PATH=%CD%\.tools\node-v22.16.0-win-x64;%PATH%"
if not exist ".tools\data" mkdir ".tools\data"
start "CampusBite MongoDB" /b ".tools\mongodb-win32-x86_64-windows-7.0.14\bin\mongod.exe" --bind_ip 127.0.0.1 --port 27028 --dbpath ".tools\data" --logpath ".tools\mongo.log" --logappend
node backend/seed.js || exit /b 1
node backend/server.js

