@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 포트폴리오 사이트를 여는 중입니다...
echo 이 창을 닫으면 사이트도 꺼집니다.
start "" "http://localhost:8000/"
powershell -NoProfile -ExecutionPolicy Bypass -File "tools\serve.ps1"
