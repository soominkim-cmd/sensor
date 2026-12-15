#!/bin/bash
# One-time setup on the exhibition Mac: Python venv + pyserial/requests + bridge/.env
set -e
cd "$(dirname "$0")/.."
python3 -m venv .venv
.venv/bin/pip install --quiet --upgrade pip
.venv/bin/pip install --quiet -r bridge/requirements.txt
if [ ! -f bridge/.env ]; then
  if [ -f "$HOME/Downloads/bridge.env" ]; then
    cp "$HOME/Downloads/bridge.env" bridge/.env
    echo "bridge/.env copied from ~/Downloads/bridge.env"
  else
    echo "bridge/.env is missing: copy bridge.env from Downloads to $(pwd)/bridge/.env"
    exit 1
  fi
fi
echo "Serial ports:"
.venv/bin/python bridge/threshold_bridge.py --list
echo "Setup done. Start with: bridge/start_mac.sh"
