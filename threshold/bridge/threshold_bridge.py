"""
THRESHOLD H04 — Serial Bridge

    Arduino UNO (FSR402 on A0, LED on D9) --USB serial 9600--> this script
    this script --bridge_sync() every ~100 ms--> Supabase --Realtime--> mobile Interface
    mobile Interface --led_commands--> Supabase --> this script --serial--> Arduino

Arduino protocol (unchanged firmware):
    board -> bridge   "<0-1023>\n" every 100 ms, "LED_STATUS:<0-255>\n", "PONG\n"
    bridge -> board   "LED_ON\n", "LED_OFF\n", "LED:<0-255>\n", "PING\n", "STATUS\n"

Setup (macOS):
    python3 -m venv .venv && source .venv/bin/activate
    pip install -r bridge/requirements.txt
    cp bridge/.env.example bridge/.env       # fill in SUPABASE_URL, SUPABASE_ANON_KEY, BRIDGE_TOKEN
    python bridge/threshold_bridge.py        # add --port /dev/cu.usbmodemXXXX to pick a port
    python bridge/threshold_bridge.py --list # show serial ports

BRIDGE_TOKEN stays in bridge/.env on this laptop. It is never committed and
never shipped to the web app.
"""

import argparse
import collections
import os
import queue
import re
import sys
import threading
import time

import requests
import serial
from serial.tools import list_ports

HERE = os.path.dirname(os.path.abspath(__file__))
BAUD = 9600
SYNC_INTERVAL = 0.1     # s — one round trip per loop, sensor pushed at most 10x per second
ACK_TIMEOUT = 2.5       # s — no LED_STATUS / PONG in time -> command failed
PING_EVERY = 5.0        # s — board liveness check
NO_PONG_RESET = 12.0    # s — board streams values but ignores commands -> reopen the port (resets the UNO)
SERIAL_SILENCE = 2.0    # s — no line from the board for this long -> serial lost
STATUS_AFTER = 0.7      # s — no LED_STATUS yet -> ask with STATUS once
REPORT_EVERY = 2.0      # s — console status line
SENSOR_LINE = re.compile(r"^\s*(?:[A-Za-z_][A-Za-z0-9_ ]*[:=]\s*)?(\d{1,4})\s*$")


def load_env(path):
    if not os.path.exists(path):
        return
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def matches(command, want, level):
    if command == "LED_ON":
        return level > 0
    if command == "LED_OFF":
        return level == 0
    if command == "LED" and want is not None:
        return level == want
    return True  # STATUS


def find_port():
    ports = list(list_ports.comports())
    preferred = [p for p in ports if "usbmodem" in p.device or "usbserial" in p.device
                 or (p.manufacturer or "").lower().startswith("arduino")
                 or (p.vid in (0x2341, 0x2A03, 0x1A86, 0x0403))]
    # on macOS prefer /dev/cu.* (call-out) over /dev/tty.*
    if not preferred:  # any USB serial device (other boards / adapters)
        preferred = [p for p in ports if "usb" in p.device.lower() and "bluetooth" not in p.device.lower()]
    preferred.sort(key=lambda p: (not p.device.startswith("/dev/cu."), p.device))
    return preferred[0].device if preferred else None


class Board:
    """Serial connection with automatic reconnect. Reads lines on a thread."""

    def __init__(self, port_arg):
        self.port_arg = port_arg
        self.port = None
        self.ser = None
        self.lock = threading.Lock()
        self.latest_raw = None
        self.sensor_lines = 0
        self.opened_at = 0.0
        self.last_line_at = 0.0
        self.events = queue.Queue()   # ("led", value) / ("pong", None)
        self.stop = False
        threading.Thread(target=self._run, daemon=True).start()

    @property
    def ok(self):
        return self.ser is not None and time.time() - self.last_line_at < SERIAL_SILENCE

    def write(self, text):
        with self.lock:
            if not self.ser:
                return False
            try:
                self.ser.write(("\n" + text + "\n").encode("ascii"))
                self.ser.flush()
                return True
            except (serial.SerialException, OSError):
                self._close("write failed")
                return False

    def reset(self):
        with self.lock:
            self._close("reset")

    def _close(self, why):
        if self.ser:
            print(f"[serial] closed ({why})")
            try:
                self.ser.close()
            except Exception:
                pass
        self.ser = None

    def _open(self):
        port = self.port_arg or find_port()
        if not port:
            if time.time() - getattr(self, "_warned", 0) > 10:
                self._warned = time.time()
                found = ", ".join(p.device for p in list_ports.comports()) or "none"
                print(f"[serial] no Arduino found. Ports: {found}. Check the USB cable, or use --port")
            return False
        try:
            s = serial.Serial(port, BAUD, timeout=0.2, exclusive=True)  # one program per port
        except (serial.SerialException, OSError) as e:
            print(f"[serial] cannot open {port}: {e}")
            return False
        time.sleep(2.0)  # UNO resets when the port opens
        s.reset_input_buffer()
        with self.lock:
            self.ser = s
        self.port = port
        self.last_line_at = time.time()
        self.opened_at = time.time()
        print(f"[serial] open {port} @ {BAUD}")
        self.write("STATUS")
        return True

    def _run(self):
        while not self.stop:
            if not self.ser:
                if not self._open():
                    time.sleep(1.0)
                    continue
            try:
                line = self.ser.readline().decode("ascii", errors="ignore").strip()
            except (serial.SerialException, OSError, TypeError, AttributeError):
                self._close("read failed")
                continue
            if not line:
                if time.time() - self.last_line_at > SERIAL_SILENCE * 3:
                    self._close("no data")
                continue
            self.last_line_at = time.time()
            if line.upper().startswith("LED_STATUS"):
                m = re.search(r"(\d+)", line)
                if m:
                    self.events.put(("led", int(m.group(1)), time.time()))
            elif line.upper() == "PONG":
                self.events.put(("pong", None, time.time()))
            else:
                # sensor line: "512" (also tolerates "A0: 512" / "raw=512")
                m = SENSOR_LINE.match(line)
                if m:
                    v = int(m.group(1))
                    if 0 <= v <= 1023:
                        self.latest_raw = v
                        self.sensor_lines += 1


class Cloud:
    def __init__(self, url, key, token):
        self.endpoint = url.rstrip("/") + "/rest/v1/rpc/bridge_sync"
        self.token = token
        self.http = requests.Session()  # keep-alive keeps each round trip short
        self.http.headers.update({"apikey": key, "Authorization": f"Bearer {key}",
                                  "Content-Type": "application/json"})

    def sync(self, raw, serial_ok, port, pong, acks):
        r = self.http.post(self.endpoint, timeout=3, json={
            "p_token": self.token, "p_raw": raw, "p_serial_ok": serial_ok,
            "p_port": port, "p_pong": pong, "p_acks": acks})
        if r.status_code >= 400:
            raise RuntimeError(f"{r.status_code} {r.text[:200]}")
        return r.json()


def single_instance():
    """Two bridges on one port split the lines between them (values flicker, LED answers get lost)."""
    import fcntl
    lock = open(os.path.join(HERE, ".bridge.lock"), "w")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        sys.exit("Another bridge is already running. Stop it first:  pkill -f threshold_bridge.py")
    return lock


def main():
    ap = argparse.ArgumentParser(description="THRESHOLD H04 serial bridge")
    ap.add_argument("--port", help="serial port, e.g. /dev/cu.usbmodem1101 (auto-detected if omitted)")
    ap.add_argument("--list", action="store_true", help="list serial ports and exit")
    args = ap.parse_args()

    if args.list:
        for p in list_ports.comports():
            print(f"{p.device}\t{p.description}\t{p.manufacturer or ''}")
        print(f"auto-detected: {find_port()}")
        return

    _lock = single_instance()  # noqa: F841 (held for the lifetime of the process)
    load_env(os.path.join(HERE, ".env"))
    url = os.environ.get("SUPABASE_URL", "")
    key = os.environ.get("SUPABASE_ANON_KEY", "")
    token = os.environ.get("BRIDGE_TOKEN", "")
    if not (url and key and token):
        sys.exit("bridge/.env needs SUPABASE_URL, SUPABASE_ANON_KEY and BRIDGE_TOKEN")

    board = Board(args.port or os.environ.get("SERIAL_PORT") or None)
    cloud = Cloud(url, key, token)

    inflight = collections.deque()   # [command_id, kind, sent_at]
    acks = []
    pong = False
    last_ping = 0.0
    last_pong = time.time()
    cloud_ok = None
    last_report = 0.0
    print("[bridge] running — Ctrl+C to stop")

    while True:
        t0 = time.time()

        # board responses -> acks (matched first-in, first-out)
        while True:
            try:
                kind, value, at = board.events.get_nowait()
            except queue.Empty:
                break
            if kind == "pong":
                pong = True
                last_pong = at
                for i, c in enumerate(inflight):
                    if c[1] == "PING":
                        acks.append({"id": c[0], "ok": True, "value": None})
                        del inflight[i]
                        break
            else:
                for i, c in enumerate(inflight):
                    # only a response that arrived after the command and matches it confirms it
                    if c[1] != "PING" and at >= c[2] and matches(c[1], c[3] if len(c) > 3 and not isinstance(c[3], bool) else None, value):
                        acks.append({"id": c[0], "ok": True, "value": value})
                        del inflight[i]
                        print(f"[led] confirmed LED_STATUS:{value} (command {c[0]})")
                        break
        for c in inflight:
            if c[1] != "PING" and len(c) == 4 and t0 - c[2] > STATUS_AFTER:
                board.write("STATUS")  # firmware answers LED_STATUS:<0-255>
                c.append(True)
        while inflight and t0 - inflight[0][2] > ACK_TIMEOUT:
            c = inflight.popleft()
            acks.append({"id": c[0], "ok": False, "value": None})
            print(f"[led] no response to {c[1]} (command {c[0]})")

        if board.ser and t0 - last_ping > PING_EVERY:
            board.write("PING")
            last_ping = t0
        # values keep arriving but the board stopped answering: reopen the port (the UNO resets)
        if board.ser and board.opened_at and t0 - max(last_pong, board.opened_at) > NO_PONG_RESET:
            print("[serial] board does not answer commands, reconnecting")
            board.reset()
            last_pong = time.time()

        raw = board.latest_raw if board.ok else None
        try:
            commands = cloud.sync(raw, board.ok, board.port, pong, acks)
            if cloud_ok is not True:
                print("[cloud] connected")
            cloud_ok = True
            acks, pong = [], False
        except Exception as e:  # network down: keep serial running, retry next loop
            if cloud_ok is not False:
                print(f"[cloud] sync failed, retrying: {e}")
            cloud_ok = False
            commands = []
            time.sleep(0.5)

        for c in commands:
            line = f"LED:{c['value']}" if c["command"] == "LED" else c["command"]
            if c["command"] in ("LED_ON", "LED_OFF", "LED"):
                # a newer light command supersedes unconfirmed older ones
                for old in [o for o in inflight if o[1] in ("LED_ON", "LED_OFF", "LED")]:
                    inflight.remove(old)
                    acks.append({"id": old[0], "ok": False, "value": None})
            if board.write(line):
                inflight.append([c["id"], c["command"], time.time(), c.get("value")])
                print(f"[led] sent {line} (command {c['id']})")
            else:
                acks.append({"id": c["id"], "ok": False, "value": None})
                print(f"[led] board not connected, {line} failed")

        if t0 - last_report > REPORT_EVERY:
            last_report = t0
            print(f"[status] serial={'ok ' + str(board.port) if board.ok else 'not connected'} | "
                  f"sensor={board.latest_raw if board.ok else '-'} ({board.sensor_lines} lines) | "
                  f"cloud={'ok' if cloud_ok else 'retrying'}")

        dt = time.time() - t0
        if dt < SYNC_INTERVAL:
            time.sleep(SYNC_INTERVAL - dt)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\n[bridge] stopped")
