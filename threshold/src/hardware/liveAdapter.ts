import type { HardwareAdapter, RawReading, ConnectionStatus } from '../types/hardware';
import { LIVE, liveConfigured } from '../config/hardwareConfig';

/**
 * Live adapter — Supabase Realtime relay.
 *
 *   Arduino → USB serial → bridge/threshold_bridge.py → bridge_sync() → sensor_state / bridge_status
 *   → Realtime (postgres_changes) → this adapter → UI
 *
 *   UI → insert led_commands (LED_ON / LED_OFF) → bridge → Arduino → LED_STATUS:<0-255>
 *   → bridge marks the command 'acked' and writes led_state → this adapter → UI
 *
 * Connected is shown only while sensor values keep arriving. Only the
 * publishable key is used in the browser.
 */
type Sb = import('@supabase/supabase-js').SupabaseClient;
type Channel = ReturnType<Sb['channel']>;
type LightCb = (s: { on: boolean; confirmedAt: number } | { failed: true }) => void;

let shared: Promise<Sb> | null = null;
function client(): Promise<Sb> {
  if (!shared) {
    shared = import('@supabase/supabase-js').then(({ createClient }) =>
      createClient(LIVE.supabaseUrl, LIVE.supabaseAnonKey, { auth: { persistSession: false } }),
    );
  }
  return shared;
}

/** Stores one finished experiment summary (not raw samples). Silent if Live is not configured. */
export async function logExperiment(row: { experiment: 'grasp' | 'compression' | 'calibration'; mode: 'demo' | 'live'; summary: unknown }) {
  if (!liveConfigured()) return;
  try {
    const sb = await client();
    await sb.from('experiment_logs').insert(row);
  } catch {
    /* logging must never break an experiment */
  }
}

export class LiveAdapter implements HardwareAdapter {
  readonly mode = 'live' as const;
  private client: Sb | null = null;
  private channel: Channel | null = null;
  private status: ConnectionStatus = 'disconnected';
  private sensorSubs = new Set<(r: RawReading) => void>();
  private lightSubs = new Set<LightCb>();
  private statusSubs = new Set<(s: ConnectionStatus, detail?: string) => void>();
  private lastSensorAt = 0;
  private serialOk = false;
  private bridgeAt = 0;
  private watchdog: number | null = null;
  private pending: { id: number | null; on: boolean; timer: number } | null = null;

  async connect() {
    if (!liveConfigured()) {
      this.setStatus('error', 'Live 연결 설정(VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY)이 없습니다.');
      return;
    }
    if (!this.retrying) this.setStatus('connecting', '브리지의 센서 데이터를 기다리고 있습니다.');
    // watchdog runs from the start so a hanging request never leaves the UI in Connecting
    if (!this.watchdog) this.watchdog = window.setInterval(() => this.checkFresh(), 500);
    try {
      this.client = await client();
      const [{ data: bridge, error: e1 }, { data: led }] = await Promise.all([
        this.client.from('bridge_status').select('serial_ok, heartbeat_at').eq('id', 1).maybeSingle(),
        this.client.from('led_state').select('level, confirmed_at').eq('id', 1).maybeSingle(),
      ]);
      if (e1) throw e1;
      if (bridge?.heartbeat_at) {
        this.bridgeAt = new Date(bridge.heartbeat_at).getTime();
        this.serialOk = !!bridge.serial_ok;
      }
      if (led && typeof led.level === 'number') {
        const s = { on: led.level > 0, confirmedAt: new Date(led.confirmed_at ?? Date.now()).getTime() };
        this.lightSubs.forEach((cb) => cb(s));
      }
      this.channel = this.client
        .channel('threshold-h04')
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'sensor_state' }, (payload) => {
          const row = payload.new as { raw: number | null };
          if (typeof row.raw !== 'number' || !Number.isFinite(row.raw)) return;
          this.lastSensorAt = Date.now();
          const r = { raw: row.raw, t: this.lastSensorAt };
          this.sensorSubs.forEach((cb) => cb(r));
          if (this.status !== 'connected') this.checkFresh();
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'bridge_status' }, (payload) => {
          const row = payload.new as { serial_ok: boolean };
          this.bridgeAt = Date.now();
          this.serialOk = !!row.serial_ok;
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'led_commands' }, (payload) => {
          this.onCommand(payload.new as { id: number; status: string; ack_value: number | null });
        })
        .subscribe((s) => {
          if (s === 'SUBSCRIBED') this.checkFresh();
          else if ((s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') && this.channel) {
            // not closed by us → rejoin quietly; the stale-data watchdog decides what the UI shows
            this.scheduleRejoin();
          }
        });
      document.addEventListener('visibilitychange', this.onVisible);
    } catch (e) {
      this.setStatus('disconnected', `Supabase에 연결하지 못했습니다. 다시 시도합니다. (${e instanceof Error ? e.message : 'network'})`);
      this.scheduleRejoin();
    }
  }

  private rejoin: number | null = null;
  private retrying = false;
  private scheduleRejoin() {
    if (this.rejoin) return;
    this.retrying = true; // keep the current status while rejoining
    this.rejoin = window.setTimeout(() => {
      this.rejoin = null;
      this.teardown();
      void this.connect();
    }, 2000);
  }

  /** Phones suspend sockets in the background; resubscribe when the page returns. */
  private onVisible = () => {
    if (document.visibilityState === 'visible' && Date.now() - this.lastSensorAt > LIVE.staleAfterMs) {
      this.teardown();
      void this.connect();
    }
  };

  private checkFresh() {
    const now = Date.now();
    const fresh = now - this.lastSensorAt < LIVE.staleAfterMs;
    const bridgeAlive = now - this.bridgeAt < LIVE.staleAfterMs;
    if (fresh) {
      this.retrying = false;
      if (this.status !== 'connected') this.setStatus('connected');
      return;
    }
    // stale data is never shown as Live
    const detail = !bridgeAlive
      ? '브리지가 실행 중이 아닙니다. 노트북에서 Serial Bridge를 실행해 주세요.'
      : !this.serialOk
        ? '브리지는 실행 중이지만 Arduino가 연결되지 않았습니다. USB 연결을 확인해 주세요.'
        : '센서 데이터가 3초 이상 수신되지 않았습니다.';
    if (this.status === 'connected') this.setStatus('disconnected', detail);
    else if (this.status === 'connecting' && now - this.connectStartedAt > 4000) this.setStatus('disconnected', detail);
    else if (this.status === 'disconnected') this.setStatus('disconnected', detail);
  }
  private connectStartedAt = Date.now();

  private onCommand(row: { id: number; status: string; ack_value: number | null }) {
    const p = this.pending;
    if (!p || p.id !== row.id) return;
    if (row.status === 'acked') {
      window.clearTimeout(p.timer);
      this.pending = null;
      const on = typeof row.ack_value === 'number' ? row.ack_value > 0 : p.on;
      this.lightSubs.forEach((cb) => cb({ on, confirmedAt: Date.now() }));
    } else if (row.status === 'failed') {
      this.fail();
    }
  }

  private fail() {
    if (this.pending) window.clearTimeout(this.pending.timer);
    this.pending = null;
    this.lightSubs.forEach((cb) => cb({ failed: true }));
  }

  private teardown() {
    if (this.watchdog) window.clearInterval(this.watchdog);
    this.watchdog = null;
    document.removeEventListener('visibilitychange', this.onVisible);
    const ch = this.channel;
    this.channel = null;
    if (ch && this.client) void this.client.removeChannel(ch);
  }

  disconnect() {
    if (this.rejoin) window.clearTimeout(this.rejoin);
    this.rejoin = null;
    this.retrying = false;
    this.teardown();
    if (this.pending) this.fail();
    this.setStatus('disconnected');
  }

  async setLight(on: boolean) {
    if (!this.client || this.status !== 'connected') {
      this.lightSubs.forEach((cb) => cb({ failed: true }));
      return;
    }
    const timer = window.setTimeout(() => this.fail(), LIVE.lightTimeoutMs);
    this.pending = { id: null, on, timer };
    const { data, error } = await this.client
      .from('led_commands')
      .insert({ command: on ? 'LED_ON' : 'LED_OFF' })
      .select('id, status, ack_value')
      .single();
    if (error || !data) {
      this.fail();
      return;
    }
    if (!this.pending) return;
    this.pending.id = data.id as number;
    // in case the ack arrived before the id was known, check once
    const { data: row } = await this.client.from('led_commands').select('id, status, ack_value').eq('id', data.id).maybeSingle();
    if (row) this.onCommand(row as { id: number; status: string; ack_value: number | null });
  }

  subscribeSensor(cb: (r: RawReading) => void) {
    this.sensorSubs.add(cb);
    return () => this.sensorSubs.delete(cb) as unknown as void;
  }
  subscribeLightState(cb: LightCb) {
    this.lightSubs.add(cb);
    return () => this.lightSubs.delete(cb) as unknown as void;
  }
  getConnectionStatus() {
    return this.status;
  }
  subscribeStatus(cb: (s: ConnectionStatus, detail?: string) => void) {
    this.statusSubs.add(cb);
    return () => this.statusSubs.delete(cb) as unknown as void;
  }
  private setStatus(s: ConnectionStatus, detail?: string) {
    if (s === 'connecting') this.connectStartedAt = Date.now();
    this.status = s;
    this.statusSubs.forEach((cb) => cb(s, detail));
  }
}
