#!/bin/bash
# Start the serial bridge (Ctrl+C to stop). Extra arguments are passed on, e.g. --port /dev/cu.usbmodem1101
cd "$(dirname "$0")/.."
exec .venv/bin/python bridge/threshold_bridge.py "$@"
