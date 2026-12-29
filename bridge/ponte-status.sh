#!/bin/bash
# ponte-status.sh — verifica e relanca ponte + tunel (Linux)
echo "========================================"
echo "  PONTE STATUS - Luna Bridge v5.0.0"
echo "========================================"
echo ""

BRIDGE_DIR="${BRIDGE_DIR:-$HOME/.luna-bridge}"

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
    nohup cloudflared tunnel --url http://localhost:8791 > "$BRIDGE_DIR/tunnel.log" 2>&1 &
    sleep 8
    NEWURL=$(grep -o 'https://[^ ]*trycloudflare.com' "$BRIDGE_DIR/tunnel.log" | tail -1)
    if [ -n "$NEWURL" ]; then
        echo "Nova URL: $NEWURL"
        echo "URL=$NEWURL" > "$BRIDGE_DIR/.env"
    fi
fi

# Testa ponte
echo ""
echo "Testando ponte..."
HEALTH=$(curl -s http://localhost:8791/health 2>/dev/null)
if [ -n "$HEALTH" ]; then
    echo "[OK] Ponte RESPONDENDO"
    echo "$HEALTH"
else
    echo "[ERRO] Ponte NAO responde"
fi

echo ""
echo "========================================"
