#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

ENV_FILE=.env.local
API_PORT=${API_PORT:-8010}
APP_PORT=${APP_PORT:-8011}

say() { printf '\n\033[1;32m%s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m%s\033[0m\n' "$*"; }
die() { printf '\n\033[1;31m%s\033[0m\n' "$*" >&2; exit 1; }

is_wsl() { grep -qi microsoft /proc/version 2>/dev/null; }

windows() {
  local ps
  ps=$(command -v powershell.exe || echo /mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe)
  [ -x "$ps" ] || return 1
  "$ps" -NoProfile -Command "$1" 2>/dev/null </dev/null | tr -d '\r'
}

mirrored() { is_wsl && [ "$(wslinfo --networking-mode 2>/dev/null)" = mirrored ]; }

firewall_open() {
  [ "$(windows "\$r = Get-NetFirewallHyperVRule | Where-Object { \$_.Direction -eq 'Inbound' -and \$_.Action -eq 'Allow' }; if (@($API_PORT, $APP_PORT | Where-Object { \$r.LocalPorts -notcontains \$_ }).Count -eq 0) { 'ok' }")" = ok ]
}

compose() { docker compose -p lift-local --env-file "$ENV_FILE" -f docker-compose.prod.yml "$@"; }

docker_ready() { command -v docker >/dev/null && timeout 20 docker info >/dev/null 2>&1; }

ensure_docker() {
  docker_ready && return
  if is_wsl; then
    say "Arrancando Docker Desktop..."
    windows '$p = "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe", "$env:LOCALAPPDATA\Programs\DockerDesktop\Docker Desktop.exe" | Where-Object { Test-Path $_ } | Select-Object -First 1; if ($p) { Start-Process $p }' || true
    for _ in $(seq 40); do
      docker_ready && return
      sleep 3
    done
  fi
  die "Docker no responde.
  1. Instala Docker Desktop: https://www.docker.com/products/docker-desktop/
  2. Ábrelo y activa tu distro en Settings > Resources > WSL integration
  3. Cierra esta terminal, abre otra y repite: bash start.sh"
}

lan_ip() {
  if [ -n "${LAN_IP:-}" ]; then
    echo "$LAN_IP"
  elif is_wsl; then
    windows '(Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq "Up" } | Select-Object -First 1).IPv4Address.IPAddress' | head -n 1
  elif command -v ip >/dev/null; then
    ip -4 route get 1.1.1.1 | sed -n 's/.* src \([0-9.]*\).*/\1/p'
  else
    ipconfig getifaddr en0
  fi
}

case "${1:-start}" in
  start) ;;
  stop) [ -f "$ENV_FILE" ] || die "Aún no se ha levantado nada."; ensure_docker; compose down; exit ;;
  logs) [ -f "$ENV_FILE" ] || die "Aún no se ha levantado nada."; ensure_docker; compose logs -f --tail 100; exit ;;
  reset)
    [ -f "$ENV_FILE" ] || die "Aún no se ha levantado nada."
    read -rp "Se borrarán todos los datos locales de la app. ¿Seguro? [s/N] " answer
    [[ "$answer" =~ ^[sS]$ ]] || exit 0
    ensure_docker; compose down -v; exit ;;
  *) die "Uso: bash start.sh [start|stop|logs|reset]" ;;
esac

ensure_docker
docker compose version >/dev/null 2>&1 || die "Falta Docker Compose v2. Actualiza Docker Desktop."

IP=$(lan_ip || true)
[[ "$IP" =~ ^[0-9]+(\.[0-9]+){3}$ ]] || die "No encuentro la IP de este ordenador en la wifi.
  Mírala con ipconfig en Windows y repite: LAN_IP=192.168.x.x bash start.sh"

SECRET=$(sed -n 's/^JWT_SECRET=//p' "$ENV_FILE" 2>/dev/null || true)
[ -n "$SECRET" ] || SECRET=$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')
cat >"$ENV_FILE" <<EOF
POSTGRES_PASSWORD=lift
JWT_SECRET=$SECRET
BIND_IP=0.0.0.0
API_PORT=$API_PORT
APP_PORT=$APP_PORT
PUBLIC_URL=http://$IP:$APP_PORT
PUBLIC_API_URL=http://$IP:$API_PORT/api/v1
EOF

say "Construyendo y arrancando (la primera vez tarda unos minutos)..."
if ! compose up -d --build --wait; then
  compose logs --tail 40 || true
  die "Algo ha fallado. Copia lo de arriba y pásalo por el grupo."
fi

if is_wsl && ! docker info --format '{{.OperatingSystem}}' | grep -qi 'docker desktop'; then
  if ! ip -4 addr | grep -q "inet $IP/"; then
    warn "Usas Docker dentro de WSL sin Docker Desktop: el móvil no llegará hasta que añadas
networkingMode=mirrored bajo [wsl2] en %UserProfile%\\.wslconfig y ejecutes wsl --shutdown."
  fi
fi

compose exec -T app cat dist/qr.txt
say "Lista: exp://$IP:$APP_PORT"

if mirrored; then
  FIREWALL="New-NetFirewallHyperVRule -Name LiftLocal -DisplayName 'Lift' -Direction Inbound -VMCreatorId '{40E0AC32-46A5-438A-A0B2-2B479E8F2E90}' -Protocol TCP -LocalPorts $API_PORT,$APP_PORT -Action Allow"
  if ! firewall_open; then
    warn "Falta un paso, solo la primera vez: el firewall de WSL bloquea el móvil.
Abre PowerShell como administrador en Windows y pega:
  $FIREWALL"
  fi
else
  FIREWALL="New-NetFirewallRule -DisplayName 'Lift' -Direction Inbound -Protocol TCP -LocalPort $API_PORT,$APP_PORT -Action Allow"
fi

cat <<EOF

1. Conecta el móvil a la misma wifi que este ordenador.
2. Ten Expo Go actualizado.
3. Escanea el QR (en iPhone con la cámara, en Android desde Expo Go).

Si el móvil no conecta, abre http://$IP:$API_PORT/api/v1/health en su navegador.
Si ahí no sale {"status":"ok"}, lo bloquea el firewall. En PowerShell como administrador:
  $FIREWALL

Parar: bash start.sh stop    Ver logs: bash start.sh logs    Borrar datos: bash start.sh reset
EOF
