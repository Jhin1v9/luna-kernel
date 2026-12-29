#!/bin/bash
# ponte-status.sh — verifica e relanca ponte + tunel (Linux)
# SEMPRE mostra a URL atual no final
echo "========================================"
echo "  PONTE STATUS - Luna Bridge v5.0.0"
echo "========================================"
echo ""

BRIDGE_DIR="${BRIDGE_DIR:-$HOME/.luna-bridge}"
ENV_FILE="$BRIDGE_DIR/.env"
TUNNEL_LOG="$BRIDGE_DIR/tunnel.log"

# Verifica bridge (porta 8791)
if netstat -tlnp 2>/dev/null | grep -q ':8791'; then
    echo "[OK] Bridge rodando na porta 8791"
else
    echo "[!!] Bridge DESLIGADO - ligando via PM2..."
    pm2 start "$BRIDGE_DIR/bridge.js" --name luna-bridge2 2>/dev/null || pm2 restart luna-bridge2
    sleep 3
fi

# Verifica cloudflared
if pgrep -x cloudflared >/dev/null 2>&1; then
    echo "[OK] Cloudflared rodando"
else
    echo "[!!] Cloudflared DESLIGADO - relancando tunel..."
    echo ""
    echo "*** ATENCAO: A URL VAI MUDAR ***"
    echo ""
    pkill -f "cloudflared tunnel" 2>/dev/null || true
    sleep 1
    nohup cloudflared tunnel --url http://localhost:8791 > "$TUNNEL_LOG" 2>&1 &
    sleep 8
fi

# Pega a URL atual (sempre mostra, relancou ou nao)
CURRENT_URL=$(grep -o 'https://[^ ]*trycloudflare.com' "$TUNNEL_LOG" 2>/dev/null | tail -1)
if [ -n "$CURRENT_URL" ]; then
    # Atualiza .env
    if [ -f "$ENV_FILE" ]; then
        grep -q "^URL=" "$ENV_FILE" 2>/dev/null && sed -i "s|^URL=.*|URL=$CURRENT_URL|" "$ENV_FILE" || echo "URL=$CURRENT_URL" >> "$ENV_FILE"
    else
        echo "URL=$CURRENT_URL" > "$ENV_FILE"
    fi
fi

# Testa ponte
echo ""
echo "Testando ponte..."
HEALTH=$(curl -s http://localhost:8791/health 2>/dev/null)
if [ -n "$HEALTH" ]; then
    echo "[OK] Ponte RESPONDENDO"
else
    echo "[ERRO] Ponte NAO responde"
fi

# SEMPRE mostra a URL e o token no final
echo ""
echo "========================================"
echo "  CREDENCIAIS DA PONTE"
echo "========================================"
if [ -n "$CURRENT_URL" ]; then
    echo ""
    echo "  URL:    $CURRENT_URL"
else
    echo ""
    echo "  URL:    (nao encontrada — veja $TUNNEL_LOG)"
fi

if [ -f "$ENV_FILE" ]; then
    TOKEN=$(grep BRIDGE_TOKEN "$ENV_FILE" 2>/dev/null | cut -d= -f2)
    if [ -n "$TOKEN" ]; then
        echo "  Token:  $TOKEN"
    else
        echo "  Token:  (nao encontrado no .env)"
    fi
else
    echo "  Token:  (arquivo .env nao existe)"
fi

echo ""
echo "  Teste:  curl http://localhost:8791/health"
echo ""
echo "========================================"
