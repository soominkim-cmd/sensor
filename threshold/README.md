# THRESHOLD

**Virtual Prototyping for Agricultural Robotics — Between Contact and Damage.**

THRESHOLD는 농업 로봇의 비손상 파지를 탐색하는 촉각 기반 가상 프로토타이핑 시스템입니다. 압력 센서가 들어간 조명 위에 토마토를 올리거나 누르면, 그 입력이 모바일 웹의 가상 로봇 H04의 파지 동작과 토마토의 변형으로 이어집니다.

Korea University, School of Art & Design — Design Prototyping, Track B, 2026.

| | URL |
| --- | --- |
| Overview | https://soominkim-cmd.github.io/sensor/threshold/ |
| Interface (mobile) | https://soominkim-cmd.github.io/sensor/threshold/interface/ |
| Source | https://github.com/soominkim-cmd/sensor/tree/main/threshold |

The Overview's QR code points to the Interface URL.

## Robot model

The virtual robot is the **Allegro Hand V5 Sense** by Wonik Robotics, a commercial robot hand (4 fingers: 3 fingers + 1 thumb, 16 active degrees of freedom, 16 pressure sensing channels, DC motor actuation, tactile feedback). THRESHOLD uses it as the basis for virtual prototyping of agricultural grasping; it does not claim tomato-harvesting performance for the product.

- Geometry and kinematics come from the official repository [Wonikrobotics-git/allegro_hand_ros2_V5_Sense](https://github.com/Wonikrobotics-git/allegro_hand_ros2_V5_Sense) (`urdf/allegro_hand_description_right.urdf`, `meshes/*.stl`), MIT License, Copyright (c) 2026 WonikRobotics_official. The license is included at `public/assets/allegro/LICENSE-allegro_hand_ros2_V5_Sense.txt`.
- `scripts/allegro/export.py` converts the STL meshes into line data (`public/assets/allegro/allegro-v5-sense.bin`, `src/robotics/allegro/allegro.json`): crease lines from the meshes' own sharp edges, silhouettes and occlusion from decimated copies. Nothing is redrawn.
- `src/robotics/allegro/allegroModel.ts` applies the URDF joint origins, axes and limits (forward kinematics) and draws the hand as technical line work. `scripts/allegro/solve.py` solves the closed grasp pose within the joint limits.
- The cylindrical mount above the wrist flange is a virtual visualisation structure, not part of the product.

## Architecture

```
Arduino UNO ── USB serial 9600 ──▶ bridge/threshold_bridge.py (exhibition laptop)
 FSR402 → A0                          │  bridge_sync() every ~100 ms (sensor value, heartbeat, acks)
 LED    → D9 (PWM)                     ▼
                                    Supabase (project "sensor")
                                     sensor_state · bridge_status · led_state · led_commands · experiment_logs
                                       │ Realtime
                                       ▼
                                    Interface (phone) ── LED_ON / LED_OFF ──▶ led_commands
```

- **Overview** (`index.html`): project presentation, always Dark.
- **Interface** (`interface/index.html`): Grasp, Compression, Analysis, Station Light. Dark / Cobalt Blueprint theme. Demo and Live modes.
- The Arduino firmware is unchanged. Serial protocol:
  - board → laptop: `0–1023` every 100 ms, `LED_STATUS:<0–255>`, `PONG`
  - laptop → board: `LED_ON`, `LED_OFF`, `LED:<0–255>`, `PING`, `STATUS`
- Input is shown as relative values (0–100) and raw sensor values (0–1023). No physical units are used because the sensor is not calibrated in force.

### Live mode rules

- **Connected** is shown only while sensor values keep arriving (less than 3 s old). Otherwise the Interface shows Disconnected with the reason (bridge not running, Arduino unplugged, no data).
- The Station Light changes state only after the board answers `LED_STATUS`. No answer within 4 s → Command Failed.
- The Realtime channel reconnects by itself after a network drop or when the phone returns from the background.
- Calibration (Live → status menu): **Empty** stores the empty-platform baseline, **Loaded** sets the detection threshold halfway to the loaded value, ± adjusts the threshold. Values are kept per device.

### Supabase

Schema: `supabase/schema.sql`.

- Row Level Security on every table. The browser can read state, insert LED commands (name and value only) and insert experiment summaries. It cannot write sensor values, connection status or acknowledgements.
- The bridge writes through the `bridge_sync` function, which checks `BRIDGE_TOKEN` against a SHA-256 hash in a private schema. No service_role key is used.
- No high-frequency data accumulates: the sensor value is one row that is overwritten, commands keep the latest 200 rows, experiment logs the latest 500 (one row per finished run). Commands are rate limited.

## Exhibition day

1. Plug the Arduino into the Mac (USB).
2. Start the bridge:

   ```bash
   cd ~/sensor/threshold
   source .venv/bin/activate
   python bridge/threshold_bridge.py
   ```

   It finds the port automatically (`--list` shows ports, `--port /dev/cu.usbmodemXXXX` fixes one). Expected output: `[cloud] connected`, `[serial] open /dev/cu.usbmodem…`.
3. Open the Interface on the phone (scan the QR on the Overview). The status pill should show **Live · Connected**.
4. Calibrate once: empty platform → **Empty**, tomato on the platform → **Loaded**.

Stop the bridge with `Ctrl+C`. If the USB cable is pulled, the bridge keeps running and reconnects when it is plugged back in.

## Setup

### Bridge (one time, macOS)

```bash
cd ~/sensor/threshold
python3 -m venv .venv
source .venv/bin/activate
pip install -r bridge/requirements.txt
cp bridge/.env.example bridge/.env     # then fill SUPABASE_ANON_KEY and BRIDGE_TOKEN
```

`bridge/.env` is git-ignored. Close the Arduino IDE Serial Monitor before starting the bridge, because only one program can open the port.

### Web

```bash
npm install
cp .env.example .env.local   # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY (publishable key)
npm run dev                  # Overview: http://localhost:5173/  Interface: http://localhost:5173/interface/
npm run build
```

Without the Supabase variables the Interface runs in Demo mode only.

### Deploy

GitHub Pages via `.github/workflows/deploy.yml` at the repository root. Each push to `main` builds the root site and this project into `/threshold/`. The workflow sets `BASE_PATH`, `VITE_DEPLOYED_INTERFACE_URL` and `VITE_GITHUB_URL`. The publishable Supabase key can be overridden with the repository secrets `THRESHOLD_SUPABASE_URL` and `THRESHOLD_SUPABASE_ANON_KEY`.

## Never commit

- `bridge/.env` (BRIDGE_TOKEN)
- `.env`, `.env.local`
- any service_role key
