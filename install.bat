@echo off
setlocal EnableDelayedExpansion
title Luna Installer - Nexo Digital

echo ========================================
echo   LUNA INSTALLER v1.0 - Nexo Digital
echo ========================================
echo.

:: Verifica admin
net session >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERRO] Execute como Administrador!
    echo Clique direito - Executar como administrador
    pause
    exit /b 1
)

:: Detecta arquitetura
if "%PROCESSOR_ARCHITECTURE%"=="AMD64" set ARCH=amd64
if "%PROCESSOR_ARCHITECTURE%"=="ARM64" set ARCH=arm64
if not defined ARCH set ARCH=amd64
echo [OK] Arquitetura: %ARCH%

:: Verifica Node.js
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo [!!] Node.js nao encontrado. Instalando...
    winget install OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
    if %errorlevel% neq 0 (
        echo [ERRO] Falha ao instalar Node.js. Instale manualmente: https://nodejs.org
        pause
        exit /b 1
    )
    :: Recarrega PATH
    call refreshenv.cmd 2>nul || set "PATH=%PATH%;C:\Program Files\nodejs"
)
echo [OK] Node.js: 
node -v

:: Verifica pnpm
where pnpm >nul 2>&1
if %errorlevel% neq 0 (
    echo [!!] pnpm nao encontrado. Instalando via corepack...
    corepack enable
    corepack prepare pnpm@latest --activate
)
echo [OK] pnpm instalado

:: Verifica PM2
where pm2 >nul 2>&1
if %errorlevel% neq 0 (
    echo [!!] PM2 nao encontrado. Instalando globalmente...
    npm install -g pm2
)
echo [OK] PM2 instalado

:: Verifica cloudflared
where cloudflared >nul 2>&1
if %errorlevel% neq 0 (
    echo [!!] Cloudflared nao encontrado. Instalando...
    winget install Cloudflare.cloudflared --accept-package-agreements --accept-source-agreements
    if %errorlevel% neq 0 (
        echo [AVISO] winget falhou. Baixando manualmente...
        powershell -Command "Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.msi' -OutFile '%TEMP%\cloudflared.msi'"
        msiexec /i "%TEMP%\cloudflared.msi" /qn
    )
)
echo [OK] Cloudflared instalado

:: Define diretorios
set "LUNA_DIR=%USERPROFILE%\.luna-kernel"
set "BRIDGE_DIR=C:\luna-bridge"
set "REPO_URL=https://github.com/Jhin1v9/luna-kernel.git"

:: Clone ou atualiza luna-kernel
if exist "%LUNA_DIR%\.git" (
    echo [OK] Repo ja existe. Atualizando...
    cd /d "%LUNA_DIR%"
    git pull origin main
) else (
    echo [..] Clonando luna-kernel...
    git clone "%REPO_URL%" "%LUNA_DIR%"
    if %errorlevel% neq 0 (
        echo [ERRO] Falha no clone. Verifique sua conexao.
        pause
        exit /b 1
    )
)

cd /d "%LUNA_DIR%"

:: Instala dependencias
echo [..] Instalando dependencias (isso pode demorar)...
call corepack pnpm install
if %errorlevel% neq 0 (
    echo [AVISO] Primeira tentativa falhou. Limpando e tentando de novo...
    call corepack pnpm store prune
    call corepack pnpm install
)

:: Build
echo [..] Buildando...
call corepack pnpm build

:: Deploy da ponte
echo [..] Deploy da ponte...
if not exist "%BRIDGE_DIR%" mkdir "%BRIDGE_DIR%"
xcopy /y /e "%LUNA_DIR%\bridge\*" "%BRIDGE_DIR%\" 2>nul || robocopy "%LUNA_DIR%\bridge" "%BRIDGE_DIR%" /E /NFL /NDL /NJH /NJS

:: Gera .env da ponte se nao existir
if not exist "%BRIDGE_DIR%\.env" (
    echo [..] Gerando .env da ponte...
    for /f %%a in ('node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"') do set BRIDGE_TOKEN=%%a
    (
        echo BRIDGE_TOKEN=%BRIDGE_TOKEN%
        echo BRIDGE_PORT=8791
        echo LUNA_TOOLS_PATH=%LUNA_DIR%\apps\dashboard\node_modules\@luna\kernel\luna-tools.cjs
    ) > "%BRIDGE_DIR%\.env"
    echo [OK] Token gerado e salvo em %BRIDGE_DIR%\.env
) else (
    echo [OK] .env da ponte ja existe
)

:: Sobe PM2 ecosystem
echo [..] Subindo servicos PM2...
if exist "%LUNA_DIR%\pm2-ecosystem.config.js" (
    call pm2 start "%LUNA_DIR%\pm2-ecosystem.config.js"
) else (
    echo [AVISO] pm2-ecosystem.config.js nao encontrado. Rode node install.cjs primeiro.
)

:: Sobe a ponte
call pm2 start "%BRIDGE_DIR%\bridge.js" --name luna-bridge2
call pm2 save

:: Sobe o tunel
echo [..] Subindo Cloudflare Tunnel...
start "Cloudflared" /min cloudflared tunnel --url http://localhost:8791
timeout /t 10 /nobreak >nul

:: Pega a URL do tunel
set "TUNNEL_URL="
if exist "%BRIDGE_DIR%\tunnel.log" (
    for /f "tokens=*" %%a in ('powershell -Command "Get-Content '%BRIDGE_DIR%\tunnel.log' | Select-String -Pattern 'https://.*trycloudflare.com' | Select-Object -Last 1 | ForEach-Object { $_.Matches[0].Value }"') do set TUNNEL_URL=%%a
)

echo.
echo ========================================
echo   INSTALACAO CONCLUIDA!
echo ========================================
echo.
echo Bridge:  http://localhost:8791
if defined TUNNEL_URL (
    echo Tunnel:  %TUNNEL_URL%
    echo.
    echo Salve essa URL! Ela muda a cada reinicio.
) else (
    echo Tunnel:  URL nao capturada ainda. Veja a janela do cloudflared.
)
echo.
echo Token:   veja em %BRIDGE_DIR%\.env
echo.
echo Teste:   curl http://localhost:8791/health
echo.
pause
exit /b 0
