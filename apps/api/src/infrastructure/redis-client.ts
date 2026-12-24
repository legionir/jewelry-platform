/**
 * کلاینت حداقلی Redis (RESP2) بدون وابستگی خارجی برای storeهای مشترک چندنمونه‌ای.
 * فقط commandهای متنی/عددی موردنیاز rate limit و idempotency را پشتیبانی می‌کند.
 */
import net from 'node:net';

export type RedisValue = string | number | null | RedisValue[];

export interface RedisCommandClient {
  command(...args: string[]): Promise<RedisValue>;
}

interface Pending {
  resolve: (value: RedisValue) => void;
  reject: (error: Error) => void;
}

function encodeCommand(args: string[]): string {
  return `*${args.length}\r\n` + args.map((arg) => `$${Buffer.byteLength(arg)}\r\n${arg}\r\n`).join('');
}

/** تجزیهٔ یک مقدار RESP2 از بافر؛ در صورت incomplete بودن null برمی‌گرداند. */
function parseReply(buffer: Buffer, offset = 0): { value: RedisValue; next: number } | null {
  if (offset >= buffer.length) return null;
  const lineEnd = buffer.indexOf('\r\n', offset, 'utf8');
  if (lineEnd === -1) return null;
  const prefix = String.fromCharCode(buffer[offset]!);
  const line = buffer.toString('utf8', offset + 1, lineEnd);
  const afterLine = lineEnd + 2;
  if (prefix === '+') return { value: line, next: afterLine };
  if (prefix === '-') throw new Error(line);
  if (prefix === ':') return { value: Number(line), next: afterLine };
  if (prefix === '$') {
    const length = Number(line);
    if (length < 0) return { value: null, next: afterLine };
    const end = afterLine + length;
    if (buffer.length < end + 2) return null;
    return { value: buffer.toString('utf8', afterLine, end), next: end + 2 };
  }
  if (prefix === '*') {
    const count = Number(line);
    if (count < 0) return { value: null, next: afterLine };
    const values: RedisValue[] = [];
    let cursor = afterLine;
    for (let i = 0; i < count; i += 1) {
      const parsed = parseReply(buffer, cursor);
      if (parsed === null) return null;
      values.push(parsed.value);
      cursor = parsed.next;
    }
    return { value: values, next: cursor };
  }
  throw new Error(`Invalid RESP prefix: ${prefix}`);
}

export class RedisConnection implements RedisCommandClient {
  private buffer = Buffer.alloc(0);
  private readonly pending: Pending[] = [];
  private closed = false;

  private constructor(private readonly socket: net.Socket) {
    socket.on('data', (chunk: Buffer) => this.onData(chunk));
    socket.on('error', (error) => this.failAll(error));
    socket.on('close', () => this.failAll(new Error('Redis connection closed')));
  }

  static connect(url: string): Promise<RedisConnection> {
    const parsed = new URL(url);
    if (parsed.protocol !== 'redis:' && parsed.protocol !== 'rediss:') {
      return Promise.reject(new Error('Redis URL must start with redis:// or rediss://'));
    }
    const host = parsed.hostname;
    const port = Number(parsed.port || 6379);
    return new Promise((resolve, reject) => {
      const socket = net.createConnection({ host, port });
      const onError = (error: Error) => reject(error);
      socket.once('error', onError);
      socket.once('connect', () => {
        socket.off('error', onError);
        const connection = new RedisConnection(socket);
        const password = decodeURIComponent(parsed.password);
        if (password.length > 0) {
          connection
            .command('AUTH', password)
            .then(() => resolve(connection))
            .catch(reject);
          return;
        }
        resolve(connection);
      });
    });
  }

  command(...args: string[]): Promise<RedisValue> {
    if (this.closed) return Promise.reject(new Error('Redis connection closed'));
    return new Promise((resolve, reject) => {
      this.pending.push({ resolve, reject });
      this.socket.write(encodeCommand(args));
    });
  }

  close(): void {
    this.closed = true;
    this.socket.end();
  }

  private onData(chunk: Buffer): void {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    for (;;) {
      let parsed: { value: RedisValue; next: number } | null;
      try {
        parsed = parseReply(this.buffer, 0);
      } catch (error) {
        this.buffer = Buffer.alloc(0);
        const pending = this.pending.shift();
        pending?.reject(error instanceof Error ? error : new Error(String(error)));
        continue;
      }
      if (parsed === null) return;
      this.buffer = this.buffer.subarray(parsed.next);
      const pending = this.pending.shift();
      pending?.resolve(parsed.value);
    }
  }

  private failAll(error: Error): void {
    this.closed = true;
    while (this.pending.length > 0) {
      this.pending.shift()?.reject(error);
    }
  }
}
