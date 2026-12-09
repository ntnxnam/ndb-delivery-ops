#!/usr/bin/env bash
# connect-ubvm.sh — run LOCALLY on your Mac to SSH + setup OpenClaw on UB VM
# Handles Okta password prompting only if key-auth not already done.
# Usage: ./scripts/connect-ubvm.sh [--setup]
#   no args  -> just SSH (will prompt for Okta password if needed)
#   --setup  -> SSH + run setup-openclaw-ubvm.sh remotely
set -euo pipefail

VM_USER="namratha.singh"
VM_FQDN="namratha-singh.r8.ubvm.nutanix.com"
VM_IP="10.111.61.205"
VM="${VM_USER}@${VM_FQDN}"
SETUP=0
[[ "${1:-}" == "--setup" ]] && SETUP=1

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REMOTE_SETUP="scripts/setup-openclaw-ubvm.sh"

echo "VM: $VM ($VM_IP)  user: $VM_USER (Okta)"
echo ""

# quick check: is key-auth already working? (ControlMaster probe, 5s timeout)
probe_ssh() {
  ssh -o BatchMode=yes -o ConnectTimeout=5 -o StrictHostKeyChecking=accept-new "$VM" "echo ok" 2>/dev/null
}

if probe_ssh | grep -q ok; then
  echo "✓ Key auth already working — no password needed."
  NEED_PASS=0
else
  echo "Key auth not present — SSH will prompt for your Okta password (+ MFA push)."
  echo "Tip: type Okta password when prompted, approve push on phone if asked."
  NEED_PASS=1
fi
echo ""

if [[ $SETUP -eq 0 ]]; then
  echo "==> Connecting (interactive TTY, password prompt if needed)..."
  echo "    Run ./scripts/connect-ubvm.sh --setup  to auto-install OpenClaw after login"
  echo ""
  # -t forces TTY so password/MFA prompt works; BatchMode=no ensures password allowed
  exec ssh -tt -o PreferredAuthentications=publickey,password -o PubkeyAuthentication=yes -o PasswordAuthentication=yes -o BatchMode=no -o StrictHostKeyChecking=accept-new "$VM"
else
  if [[ ! -f "$REPO_ROOT/$REMOTE_SETUP" ]]; then
    echo "Missing $REMOTE_SETUP" >&2; exit 1
  fi
  if [[ $NEED_PASS -eq 1 ]]; then
    echo "==> Will prompt for Okta password, then stream setup script to VM..."
    echo "    (If your terminal doesn't show password, just type + Enter — it's hidden)"
    echo ""
  fi
  # Stream the setup script over SSH; remote bash will prompt for sudo password if needed
  # Use -t so sudo password prompt works
  ssh -tt -o PreferredAuthentications=publickey,password -o PubkeyAuthentication=yes -o PasswordAuthentication=yes -o BatchMode=no -o StrictHostKeyChecking=accept-new "$VM" 'bash -s' < "$REPO_ROOT/$REMOTE_SETUP"
  echo ""
  echo "==> Setup streamed. Now dropping into interactive shell..."
  echo "    On VM, run:  openclaw onboard"
  ssh -tt -o StrictHostKeyChecking=accept-new "$VM"
fi
