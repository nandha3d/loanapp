import { createConnection } from 'node:net';

const SCAN_TIMEOUT_MS = 15_000;
const MAX_REPLY_BYTES = 1024;

export function scanWithClamd(content: Buffer, host: string, port: number): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const socket = createConnection({ host, port });
    const unavailable = () => {
      clearTimeout(deadline);
      socket.destroy();
      reject(new Error('NIDHI_EVIDENCE_SCANNER_UNAVAILABLE'));
    };
    const deadline = setTimeout(unavailable, SCAN_TIMEOUT_MS);
    let response = '';

    socket.once('connect', () => {
      const chunkLength = Buffer.alloc(4);
      chunkLength.writeUInt32BE(content.length);
      socket.write('zINSTREAM\0');
      socket.write(chunkLength);
      socket.write(content);
      socket.write(Buffer.alloc(4));
    });
    socket.on('data', (chunk: Buffer) => {
      response += chunk.toString('latin1');
      if (response.length > MAX_REPLY_BYTES) return unavailable();
      const terminator = response.indexOf('\0');
      if (terminator < 0) return;
      const reply = response.slice(0, terminator);
      const infected = /^stream: ([A-Za-z0-9_.-]+) FOUND$/.exec(reply);
      if (reply !== 'stream: OK' && !infected) return unavailable();
      clearTimeout(deadline);
      socket.destroy();
      resolve(infected?.[1] ?? null);
    });
    socket.on('error', unavailable);
    socket.once('close', unavailable);
  });
}
