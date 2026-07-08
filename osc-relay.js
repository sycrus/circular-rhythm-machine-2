#!/usr/bin/env node
/**
 * osc-relay.js — WebSocket → UDP OSC bridge
 *
 * Browsers can't send UDP, so CRM2 sends JSON over WebSocket to this relay,
 * which encodes it as OSC binary and forwards it via UDP to your synth
 * (Pure Data, Max/MSP, SuperCollider, etc.).
 *
 * Usage:
 *   node osc-relay.js [wsPort] [oscHost] [oscPort]
 *
 * Defaults:
 *   WebSocket :9999  ←  browser connects here
 *   OSC UDP → localhost:9998  ←  Pd [netreceive -u -b 9998]
 */

import dgram from 'node:dgram';
import crypto from 'node:crypto';
import { WebSocketServer } from 'ws';

// --- config ---

const WS_PORT = parseInt(process.argv[2], 10) || 9999;
const OSC_HOST = process.argv[3] || 'localhost';
const OSC_PORT = parseInt(process.argv[4], 10) || 9998;

const udp = dgram.createSocket('udp4');

// --- OSC binary encoder ---

function pad4(n) {
  while (n % 4 !== 0) n++;
  return n;
}

function encodeOsc(address, args) {
  // Address string (null-terminated, 4-byte aligned)
  const addrBuf = Buffer.from(address + '\0', 'ascii');
  const addrPadded = Buffer.alloc(pad4(addrBuf.length));
  addrBuf.copy(addrPadded);

  // Type tag string
  const types = ',' + args.map((a) => (typeof a === 'number' ? 'f' : 's')).join('');
  const typeBuf = Buffer.from(types + '\0', 'ascii');
  const typePadded = Buffer.alloc(pad4(typeBuf.length));
  typeBuf.copy(typePadded);

  // Arguments (big-endian)
  const argChunks = [];
  for (const arg of args) {
    if (typeof arg === 'number') {
      const b = Buffer.alloc(4);
      b.writeFloatBE(arg, 0);
      argChunks.push(b);
    } else {
      const s = String(arg);
      const sb = Buffer.from(s + '\0', 'ascii');
      const sp = Buffer.alloc(pad4(sb.length));
      sb.copy(sp);
      argChunks.push(sp);
    }
  }

  return Buffer.concat([addrPadded, typePadded, ...argChunks]);
}

function sendOsc(address, args) {
  const packet = encodeOsc(address, args);
  udp.send(packet, 0, packet.length, OSC_PORT, OSC_HOST, (err) => {
    if (err) console.error(`[osc-relay] UDP error: ${err.message}`);
  });
}

// --- WebSocket server ---

const wss = new WebSocketServer({ port: WS_PORT });

wss.on('listening', () => {
  console.log(`[osc-relay] WebSocket server listening on ws://localhost:${WS_PORT}`);
  console.log(`[osc-relay] Forwarding OSC to ${OSC_HOST}:${OSC_PORT}`);
});

wss.on('connection', (ws) => {
  console.log(`[osc-relay] Browser connected (${wss.clients.size} client(s))`);

  ws.on('message', (data) => {
    try {
      const msg = JSON.parse(data.toString());
      if (msg.type === 'osc') {
        const { address, args, scheduleTime } = msg;

        const st = scheduleTime != null
          ? (typeof scheduleTime === 'number' ? scheduleTime.toFixed(3) : String(scheduleTime))
          : 'now';
        console.log(`  → ${address} ${JSON.stringify(args)} @${st}`);

        sendOsc(address, args || [1.0]);
      }
    } catch (e) {
      console.error(`[osc-relay] Bad message: ${e.message}`);
    }
  });

  ws.on('close', () => {
    console.log(`[osc-relay] Browser disconnected (${wss.clients.size} client(s))`);
  });

  ws.on('error', (err) => {
    console.error(`[osc-relay] WebSocket error: ${err.message}`);
  });
});

wss.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`[osc-relay] Port ${WS_PORT} is already in use.`);
    console.error(`[osc-relay] Try: node osc-relay.js ${WS_PORT + 1}`);
  } else {
    console.error(`[osc-relay] ${err.message}`);
  }
  process.exit(1);
});

// --- cleanup ---

process.on('SIGINT', () => {
  console.log('\n[osc-relay] Shutting down.');
  udp.close();
  process.exit(0);
});
