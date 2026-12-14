@echo off
title Isometric City Maker Server (Port 3006)
cd /d "%~dp0"

if not exist ".env" (
    if exist ".env.example" (
        copy ".env.example" ".env" >nul
        echo [!] Created .env from .env.example.
        echo [!] Remember to edit .env with your preferred ADMIN_USER, ADMIN_PASS, and SESSION_SECRET.
        echo.
    ) else (
        echo [!] Warning: .env and .env.example not found. Using server defaults.
        echo.
    )
)

if not exist "node_modules" (
    echo [*] Installing dependencies...
    call npm install
    if errorlevel 1 (
        echo [!] npm install failed. Check Node.js/npm installation and network connection.
        pause
        exit /b 1
    )
    echo.
)

echo [*] Starting A3 Isometric Calendar Studio...
echo [*] Local URL: http://localhost:3006
echo.
node server.js

echo.
echo [!] Server stopped (exit code: %ERRORLEVEL%).
pause
