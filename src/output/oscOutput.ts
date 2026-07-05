import type { OscConfig, Mapping } from '../types';

export class OscOutput {
  private ws: WebSocket | null = null;
  private config: OscConfig;
  private mappingLookup = new Map<string, string>();

  constructor(config: OscConfig) {
    this.config = config;
  }

  async connect(): Promise<void> {
    if (!this.config.enabled) return;

    return new Promise((resolve, reject) => {
      const url = `ws://${this.config.relayHost}:${this.config.relayPort}`;
      this.ws = new WebSocket(url);

      this.ws.onopen = () => {
        resolve();
      };

      this.ws.onerror = () => {
        reject(new Error(`OSC relay not reachable at ${url}`));
      };

      this.ws.onclose = () => {
        // Reconnect logic would go here in future
      };
    });
  }

  setMappings(mappings: Mapping[]): void {
    this.mappingLookup.clear();
    for (const m of mappings) {
      const key = `${m.trackIndex}:${m.classifierLabel}`;
      this.mappingLookup.set(key, m.oscAddress);
    }
  }

  send(address: string, args: (number | string)[], scheduleTime: number): void {
    if (!this.ws || this.ws.readyState !== 1) return; // 1 = WebSocket.OPEN

    const message = {
      type: 'osc' as const,
      address,
      args,
      scheduleTime,
    };

    this.ws.send(JSON.stringify(message));
  }

  sendTrigger(
    trackIndex: number,
    classifierLabel: string,
    time: number,
  ): void {
    const key = `${trackIndex}:${classifierLabel}`;
    const address = this.mappingLookup.get(key);
    if (!address) return;

    this.send(address, [1.0], time);
  }

  disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
