@echo off
setlocal EnableDelayedExpansion
title Ponte Status - Luna Bridge

echo ========================================
echo   PONTE STATUS - Luna Bridge v5.0.0
echo ========================================
echo.

:: Verifica se bridge esta rodando (porta 8791)
netstat -ano | findstr :8791 >nul 2>&1
if %errorlevel% equ 0 (
    echo [OK] Bridge rodando na porta 8791
) else (
    echo [!!] Bridge DESLIGADO - ligando via PM2...
    call pm2 start C:\luna-bridge\bridge.js --name luna-bridge2
    timeout /t 3 /nobreak >nul
)

:: Verifica se cloudflared esta rodando
tasklist | findstr /i cloudflared >nul 2>&1
if %errorlevel% equ 0 (
    echo [OK] Cloudflared rodando
) else (
    echo [!!] Cloudflared DESLIGADO - relancando tunel...
    echo.
    echo *** ATENCAO: A URL VAI MUDAR ***
    echo.
    start "Cloudflared Tunnel" /min "C:\Program Files (x86)\cloudflared\cloudflared.exe" tunnel --url http://localhost:8791
    timeout /t 8 /nobreak >nul

    :: Tenta pegar a nova URL do log
    if exist C:\luna-bridge\tunnel.log (
        for /f "tokens=*" %%a in ('findstr /o "https://" C:\luna-bridge\tunnel.log ^| tail -1') do set NEWURL=%%a
        echo Nova URL: %NEWURL%
        :: Atualiza .env
        echo URL=%NEWURL%> C:\luna-bridge\.env
    )
)

:: Testa a ponte
echo.
echo Testando ponte...
curl -s http://localhost:8791/health >nul 2>&1
if %errorlevel% equ 0 (
    echo [OK] Ponte RESPONDENDO
    curl -s http://localhost:8791/health
) else (
    echo [ERRO] Ponte NAO responde
)

echo.
echo ========================================
pause
