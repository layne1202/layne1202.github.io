@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist ".next\BUILD_ID" (
  echo 首次启动或未检测到构建产物，正在自动构建...
  call npm.cmd run build
)
echo 正在启动 Resume Studio (http://localhost:3005)...
start "" http://localhost:3005
npm.cmd run start -- --port 3005
pause
