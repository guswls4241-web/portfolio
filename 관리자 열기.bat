@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 관리자 페이지를 여는 중입니다...
echo 이 창을 닫으면 사이트와 관리자 페이지도 꺼집니다.
start "" "http://localhost:8000/admin.html"
powershell -NoProfile -ExecutionPolicy Bypass -File "tools\serve.ps1"
