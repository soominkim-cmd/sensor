export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';
export type Mode = 'demo' | 'live';
export type LightState = 'off' | 'turningOn' | 'on' | 'turningOff' | 'failed';

export interface RawReading {
  /** Raw sensor value as delivered by the board (or demo model). */
  raw: number;
  /** Device or receive time, ms since epoch. */
  t: number;
}

export interface HardwareAdapter {
  readonly mode: Mode;
  connect(): Promise<void>;
  disconnect(): void;
  subscribeSensor(cb: (r: RawReading) => void): () => void;
  /** Sends a command. The state changes only when the hardware confirms. */
  setLight(on: boolean): Promise<void>;
  subscribeLightState(cb: (s: { on: boolean; confirmedAt: number } | { failed: true }) => void): () => void;
  getConnectionStatus(): ConnectionStatus;
  subscribeStatus(cb: (s: ConnectionStatus, detail?: string) => void): () => void;
}
