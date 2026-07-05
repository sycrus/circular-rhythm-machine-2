import type { Mapping } from '../types';

interface MidiDeviceInfo {
  id: string;
  name: string;
}

export class MidiOutput {
  private access: MIDIAccess | null = null;
  private output: MIDIOutput | null = null;
  private mappingLookup = new Map<string, Mapping>();
  private activeNotes = new Set<string>();

  async init(): Promise<boolean> {
    if (!('requestMIDIAccess' in navigator)) {
      return false;
    }
    try {
      this.access = await navigator.requestMIDIAccess();
      return true;
    } catch {
      return false;
    }
  }

  getDevices(): MidiDeviceInfo[] {
    if (!this.access) return [];
    return Array.from(this.access.outputs.values()).map(o => ({
      id: o.id,
      name: o.name ?? 'Unknown',
    }));
  }

  setOutputDevice(deviceId: string): void {
    if (!this.access) return;
    const device = this.access.outputs.get(deviceId);
    if (device) {
      this.output = device;
    }
  }

  getActiveDeviceName(): string | null {
    return this.output?.name ?? null;
  }

  setMappings(mappings: Mapping[]): void {
    this.mappingLookup.clear();
    for (const m of mappings) {
      const key = `${m.trackIndex}:${m.classifierLabel}`;
      this.mappingLookup.set(key, m);
    }
  }

  sendNoteOn(trackIndex: number, classifierLabel: string, time: number): void {
    if (!this.output) return;
    const key = `${trackIndex}:${classifierLabel}`;
    const mapping = this.mappingLookup.get(key);
    if (!mapping) return;

    const status = 0x90 | mapping.midiChannel;
    this.output.send(
      new Uint8Array([status, mapping.midiNote, mapping.velocity]),
      time,
    );
    this.activeNotes.add(key);
  }

  sendNoteOff(trackIndex: number, classifierLabel: string, time: number): void {
    if (!this.output) return;
    const key = `${trackIndex}:${classifierLabel}`;
    const mapping = this.mappingLookup.get(key);
    if (!mapping) return;

    const status = 0x80 | mapping.midiChannel;
    this.output.send(
      new Uint8Array([status, mapping.midiNote, 0]),
      time,
    );
    this.activeNotes.delete(key);
  }

  allNotesOff(time: number): void {
    for (const key of this.activeNotes) {
      const mapping = this.mappingLookup.get(key);
      if (!mapping) continue;
      const status = 0x80 | mapping.midiChannel;
      this.output?.send(
        new Uint8Array([status, mapping.midiNote, 0]),
        time,
      );
    }
    this.activeNotes.clear();
  }

  dispose(): void {
    this.output = null;
    this.access = null;
    this.mappingLookup.clear();
    this.activeNotes.clear();
  }
}
