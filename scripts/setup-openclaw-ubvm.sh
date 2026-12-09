#!/usr/bin/env bash
# setup-openclaw-ubvm.sh — run ON your UB VM after SSH
# Supports Rocky/RHEL 8 (dnf) and Debian/Ubuntu (apt) — Node 24 for OpenClaw
# Usage: ssh namratha.singh@namratha-singh.r8.ubvm.nutanix.com 'bash -s' < scripts/setup-openclaw-ubvm.sh
set -euo pipefail

echo "==> UB VM OpenClaw setup — $(hostname) $(cat /etc/os-release 2>/dev/null | grep PRETTY_NAME | cut -d= -f2 | tr -d '\"' || cat /etc/redhat-release 2>/dev/null || uname -a)"
echo "    user: $(whoami)  home: $HOME"
echo ""

if command -v dnf >/dev/null 2>&1; then PM=dnf
elif command -v yum >/dev/null 2>&1; then PM=yum
elif command -v apt-get >/dev/null 2>&1; then PM=apt
else echo "No dnf/yum/apt found"; exit 1; fi
echo "    pkg manager: $PM"

echo "==> 1/5 Prerequisites..."
if [[ "$PM" == "apt" ]]; then
  sudo apt-get update -qq
  sudo apt-get install -y -qq curl git jq ca-certificates lsb-release > /dev/null
else
  sudo $PM install -y -q curl git jq ca-certificates 2>&1 | tail -5 || sudo $PM install -y curl git jq
fi
echo "    done"

echo "==> 2/5 Node 24+ (OpenClaw requires >=24.16)..."
NEED_NODE=0
if ! command -v node >/dev/null 2>&1; then NEED_NODE=1
else
  VER=$(node -v | sed 's/v//'); MAJOR=$(echo "$VER" | cut -d. -f1)
  # also handle minor for 24.16+
  if [[ "$MAJOR" -lt 24 ]]; then NEED_NODE=1; echo "    Node $VER too old, upgrading to 24..."; fi
fi
if [[ "$NEED_NODE" -eq 1 ]]; then
  if [[ "$PM" == "apt" ]]; then
    curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash - > /dev/null
    sudo apt-get install -y -qq nodejs
  else
    sudo dnf module reset nodejs -y 2>&1 | tail -3 || true
    sudo dnf module disable nodejs -y 2>&1 | tail -3 || true
    sudo dnf remove -y npm nodejs-full-i18n 2>&1 | tail -3 || true
    curl -fsSL https://rpm.nodesource.com/setup_24.x | sudo -E bash - 2>&1 | tail -10
    sudo $PM install -y --allowerasing nodejs 2>&1 | tail -10
  fi
else
  echo "    Node $(node -v) OK"
fi
echo "    node $(node -v)  npm $(npm -v)"

echo "==> 3/5 npm global prefix (user-local, no sudo)..."
mkdir -p ~/.npm-global/bin ~/.local/bin
npm config set prefix ~/.npm-global
grep -q ".npm-global/bin" ~/.bashrc 2>/dev/null || echo 'export PATH="$HOME/.npm-global/bin:$HOME/.local/bin:$PATH"' >> ~/.bashrc
export PATH="$HOME/.npm-global/bin:$HOME/.local/bin:$PATH"
echo "    prefix: $(npm config get prefix)  PATH includes ~/.npm-global/bin"

echo "==> 4/5 Installing OpenClaw..."
# openclaw.ai is sinkholed on Nutanix Palo Alto — install via npm registry (works)
if ! npm install -g openclaw@latest 2>&1 | tail -20; then
  echo "    npm install failed, trying with --allow-scripts..."
  npm install -g --allow-scripts=@google/genai,esbuild,protobufjs,openclaw openclaw@latest 2>&1 | tail -20
fi
echo "    openclaw: $(~/.npm-global/bin/openclaw --version 2>&1 || openclaw --version 2>&1 || echo 'install failed')"

echo "==> 5/5 Doctor..."
~/.npm-global/bin/openclaw doctor 2>&1 | tail -40 || true

echo ""
echo "==> Done. Next on VM:"
echo "    export PATH=\"\$HOME/.npm-global/bin:\$HOME/.local/bin:\$PATH\""
echo "    openclaw onboard              # NOTE: openclaw.ai is currently sinkholed on Nutanix net"
echo "    # -> if onboard fails (DNS sinkhole), configure manually:"
echo "    #    openclaw config set llm.provider anthropic  (or openai)"
echo "    #    openclaw gateway --port 18789"
echo "    openclaw gateway install --systemd; sudo systemctl enable --now openclaw-gateway; sudo loginctl enable-linger \$USER"
echo "    journalctl -u openclaw-gateway -f"
