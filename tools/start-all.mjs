#!/usr/bin/env node
/**
 * JIP — اجراکننده کل سیستم با یک دستور.
 *
 * چه چیزی بالا می‌آید:
 *   1) API (Fastify) روی پورت PORT از .env (پیش‌فرض 3000)
 *   2) شش اپ Angular از خروجی build (apps/<app>/dist/<app>/browser) روی پورت‌های ثابت:
 *        manufacturer-web      8201
 *        retailer-web          8202
 *        wholesaler-web        8203
 *        keifi-web             8204
 *        consumer-web          8205
 *        platform-admin-web    8206
 *
 * گزینه‌ها:
 *   --build            قبل از اجرا همه اپ‌ها را build کن (ng build)
 *   --with-infra       استک داکر (postgres/redis/minio) را هم بالا بیاور
 *   --seed             بعد از بالا آمدن API، داده دمو را seed کن
 *   --api-only         فقط API
 *   --no-api           فقط وب‌اپ‌ها
 *
 * استفاده:
 *   pnpm start
 *   pnpm start -- --build
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, readFileSync, createReadStream, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const args = new Set(process.argv.slice(2));
const has = (flag) => args.has(flag);

const APPS = [
  { name: 'manufacturer-web', port: 8201 },
  { name: 'retailer-web', port: 8202 },
  { name: 'wholesaler-web', port: 8203 },
  { name: 'keifi-web', port: 8204 },
  { name: 'consumer-web', port: 8205 },
  { name: 'platform-admin-web', port: 8206 },
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json',
};

// ---------- env ----------
function loadEnv() {
  const envPath = join(ROOT, '.env');
  const env = { ...process.env };
  if (existsSync(envPath)) {
    for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (!(key in env)) env[key] = value;
    }
  }
  return env;
}

function run(cmd, cmdArgs, options = {}) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(cmd, cmdArgs, { stdio: 'inherit', shell: process.platform === 'win32', ...options });
    child.on('error', reject);
    child.on('exit', (code) => (code === 0 ? resolvePromise() : reject(new Error(`${cmd} exited with ${code}`))));
  });
}

// ---------- static server with SPA fallback ----------
function serveApp(app) {
  const distDir = join(ROOT, 'apps', app.name, 'dist', app.name, 'browser');
  if (!existsSync(join(distDir, 'index.html'))) {
    console.error(`[web] ${app.name}: build پیدا نشد (${distDir}). با --build اجرا کن.`);
    return Promise.resolve(null);
  }
  return new Promise((resolvePromise, reject) => {
    const server = createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let file = join(distDir, urlPath === '/' ? 'index.html' : urlPath.slice(1));
      if (!file.startsWith(distDir)) {
        res.writeHead(403);
        res.end('forbidden');
        return;
      }
      if (!existsSync(file) || statSync(file).isDirectory()) file = join(distDir, 'index.html');
      const ext = extname(file).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      createReadStream(file).pipe(res);
    });
    server.on('error', reject);
    server.listen(app.port, '127.0.0.1', () => resolvePromise(server));
  });
}

// ---------- main ----------
async function main() {
  const env = loadEnv();
  const apiPort = Number(env.PORT || 3000);
  const children = [];
  const servers = [];

  const shutdown = () => {
    for (const c of children) {
      try {
        if (process.platform === 'win32' && c.pid) {
          spawn('taskkill', ['/pid', String(c.pid), '/T', '/F'], { stdio: 'ignore' });
        } else {
          c.kill();
        }
      } catch { /* ignore */ }
    }
    for (const s of servers) {
      try { s.close(); } catch { /* ignore */ }
    }
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  if (has('--with-infra')) {
    console.log('[infra] بالا آوردن postgres/redis/minio ...');
    await run('docker', ['compose', '-f', 'infra/docker-compose.yml', '--env-file', '.env', 'up', '-d'], { cwd: ROOT });
  }

  if (has('--build')) {
    console.log('[build] build همه اپ‌ها ...');
    for (const app of APPS) {
      console.log(`[build] ${app.name} ...`);
      await run('npx', ['ng', 'build', app.name, '--configuration', 'development'], {
        cwd: join(ROOT, 'apps', app.name),
      });
    }
  }

  // API
  if (!has('--no-api')) {
    const tsxCli = join(ROOT, 'apps', 'api', 'node_modules', 'tsx', 'dist', 'cli.mjs');
    const api = spawn(process.execPath, [tsxCli, 'src/main.ts'], {
      cwd: join(ROOT, 'apps', 'api'),
      env,
      stdio: 'inherit',
    });
    api.on('exit', (code) => {
      if (code !== 0) console.error(`[api] با کد ${code} تمام شد.`);
    });
    children.push(api);
    console.log(`[api] در حال اجرا روی http://localhost:${apiPort}`);
  }

  // Web apps
  if (!has('--api-only')) {
    for (const app of APPS) {
      const server = await serveApp(app);
      if (!server) continue;
      servers.push(server);
      console.log(`[web] ${app.name} → http://127.0.0.1:${app.port}`);
    }
  }

  if (has('--seed')) {
    console.log('[seed] اجرای داده دمو ...');
    await run(process.execPath, ['scratch/seed-demo.mjs'], { cwd: ROOT });
  }

  console.log('\nسیستم بالا آمد. Ctrl+C برای توقف.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
