#!/usr/bin/env node
/**
 * کلاینت mínimo MCP روی Streamable HTTP (بدون وابستگی) — برای سرورهای remote مثل Stitch.
 * فقط از fetch داخلی Node (>=20) استفاده می‌کند تا نیاز به نصب پکیج نباشد.
 *
 * قرارداد پروتکل: JSON-RPC 2.0 روی POST؛ نتیجه در body (text/event-stream یا json).
 * این ماژول هیچ فرضی دربارهٔ نام ابزارها یا احراز هویت ندارد؛ هدرها را فراهم‌کننده می‌دهد.
 */

const DEFAULT_PROTOCOL = '2025-06-18';
const SUPPORTED = ['2025-06-18', '2025-03-26', '2024-11-05'];

/** خطای پروتکل با کد JSON-RPC؛ برای تفکیک خطای سرور از خطای شبکه. */
export class McpError extends Error {
  constructor(message, { code, data, status } = {}) {
    super(message);
    this.name = 'McpError';
    this.code = code;
    this.data = data;
    this.status = status;
  }
}

function requestId() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

/** استخراج پیام‌های JSON-RPC از body (json یا sse). */
function parseBody(contentType, text) {
  const ct = (contentType || '').toLowerCase();
  if (ct.includes('text/event-stream')) {
    const out = [];
    for (const line of text.split(/\r?\n/)) {
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload) continue;
      try { out.push(JSON.parse(payload)); } catch { /* خطای نامعتبر را نادیده می‌گیریم */ }
    }
    const last = out.find((m) => m && (m.result !== undefined || m.error));
    return last || null;
  }
  if (!text.trim()) return null;
  try { return JSON.parse(text); } catch { return null; }
}

/**
 * ساخت کلاینت. هیچ درخواستی تا فراخوانی init() فرستاده نمی‌شود.
 * @param {{url:string, headers?:Record<string,string>, fetchImpl?:typeof fetch, protocol?:string, timeoutMs?:number}} opts
 */
export function createMcpClient(opts) {
  if (!opts?.url) throw new TypeError('createMcpClient: url is required');
  const url = opts.url;
  const baseHeaders = { accept: 'application/json, text/event-stream', 'content-type': 'application/json', ...(opts.headers || {}) };
  const fetchImpl = opts.fetchImpl || fetch;
  const timeoutMs = opts.timeoutMs ?? 120000;
  let protocol = opts.protocol || DEFAULT_PROTOCOL;
  let sessionHeader = null;
  let initialized = false;

  async function send(method, params, { notification = false, expectResult = true } = {}) {
    const body = { jsonrpc: '2.0', method };
    if (notification) body.id = null; else body.id = requestId();
    if (params !== undefined) body.params = params;
    const headers = { ...baseHeaders };
    if (sessionHeader) headers['mcp-session-id'] = sessionHeader;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let res;
    try {
      res = await fetchImpl(url, { method: 'POST', headers, body: JSON.stringify(body), signal: ctrl.signal });
    } catch (e) {
      clearTimeout(timer);
      throw new McpError(`network error: ${e.message}`, { status: 0 });
    }
    clearTimeout(timer);
    const sid = res.headers.get('mcp-session-id');
    if (sid) sessionHeader = sid;
    const text = await res.text();
    if (res.status === 401 || res.status === 403) {
      throw new McpError(`authentication rejected (HTTP ${res.status})`, { status: res.status });
    }
    if (res.status >= 400 && !text.trim()) {
      throw new McpError(`HTTP ${res.status} with empty body`, { status: res.status });
    }
    if (!expectResult) return null;
    const msg = parseBody(res.headers.get('content-type'), text);
    if (!msg) {
      if (res.status >= 400) throw new McpError(`HTTP ${res.status}: ${text.slice(0, 300)}`, { status: res.status });
      throw new McpError(`empty or unparsable response for ${method} (HTTP ${res.status}, ${res.headers.get('content-type')})`, { status: res.status });
    }
    if (msg.error) throw new McpError(`${method} failed: ${msg.error.message}`, { code: msg.error.code, data: msg.error.data, status: res.status });
    return msg.result;
  }

  return {
    get protocol() { return protocol; },
    get initialized() { return initialized; },
    /** دست‌دادن MCP؛ نتیجهٔ سرور (نام/نسخه/قابلیت‌ها) را برمی‌گرداند. */
    async init() {
      const result = await send('initialize', {
        protocolVersion: protocol,
        capabilities: {},
        clientInfo: { name: 'jewelry-platform-stitch-runner', version: '0.1.0' },
      });
      if (result?.protocolVersion && SUPPORTED.includes(result.protocolVersion)) protocol = result.protocolVersion;
      await send('notifications/initialized', undefined, { notification: true, expectResult: false });
      initialized = true;
      return result;
    },
    /** فهرست ابزارها؛ صفحه‌بندی را دنبال می‌کند. */
    async listTools() {
      const tools = [];
      let cursor;
      do {
        const r = await send('tools/list', cursor ? { cursor } : {});
        if (Array.isArray(r?.tools)) tools.push(...r.tools);
        cursor = r?.nextCursor;
      } while (cursor);
      return tools;
    },
    /** فراخوانی ابزار؛ محتوای متنی را به رشته می‌چسباند. */
    async callTool(name, args) {
      const r = await send('tools/call', { name, arguments: args || {} });
      const content = Array.isArray(r?.content) ? r.content : [];
      const text = content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
      return { ...r, text };
    },
    /** پایان نشست با HTTP DELETE (طبق Streamable HTTP)؛ best-effort. */
    async close() {
      if (!sessionHeader) return;
      const sid = sessionHeader;
      sessionHeader = null;
      initialized = false;
      const { 'content-type': _omit, ...headers } = { ...baseHeaders, 'mcp-session-id': sid };
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 10000);
      try {
        await fetchImpl(url, { method: 'DELETE', headers, signal: ctrl.signal });
      } catch { /* بستن best-effort است */ } finally {
        clearTimeout(timer);
      }
    },
  };
}
