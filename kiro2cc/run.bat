@echo off
title Kiro Claude SEO Runner
echo Starting Kiro Claude SEO Proxy server...

REM Check if proxy is already running on port 8080
netstat -ano | findstr :8080 >nul
if %errorlevel% equ 0 (
    echo [!] Port 8080 is already in use. Assuming proxy or another service is running.
) else (
    echo [+] Launching proxy.js in background window...
    start "KiroProxy" /min node proxy.js server 8080
    echo Waiting for proxy server to start...
    timeout /t 2 /nobreak >nul
)

echo.
echo Launching Claude Code CLI...
echo ========================================
call npx @anthropic-ai/claude-code %*
echo ========================================
echo.

echo Shutting down background Kiro Proxy server...
taskkill /f /fi "windowtitle eq KiroProxy" >nul 2>&1
echo Done!
