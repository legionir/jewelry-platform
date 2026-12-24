import net from 'node:net';
import { describe, expect, it } from 'vitest';
import { RedisConnection } from './redis-client.js';

describe('RedisConnection — framing RESP2', () => {
  it('فرمان EVAL را می‌فرستد و آرایهٔ پاسخ را تجزیه می‌کند', async () => {
    const server = net.createServer((socket) => {
      let data = '';
      socket.on('data', (chunk) => {
        data += chunk.toString('utf8');
        if (data.includes('EVAL')) {
          socket.write('*2\r\n:3\r\n:59000\r\n');
          data = '';
        }
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address() as net.AddressInfo;
    const connection = await RedisConnection.connect(`redis://127.0.0.1:${address.port}`);
    const reply = await connection.command('EVAL', 'return 1', '1', 'k', '60000');
    expect(reply).toEqual([3, 59000]);
    connection.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
});
