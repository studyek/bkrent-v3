import { createServer } from 'node:http';
import { readFileSync, readdirSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Readable } from 'node:stream';
import { DatabaseSync } from 'node:sqlite';
import { networkInterfaces } from 'node:os';
import { pathToFileURL } from 'node:url';
import { app } from '../src/server.mjs';

const state = process.env.BKRENT_DATA_DIR
  ? pathToFileURL(resolve(process.env.BKRENT_DATA_DIR) + '/')
  : new URL('../.data/', import.meta.url);
mkdirSync(state, { recursive: true });
const db = new DatabaseSync(new URL('bkrent.sqlite', state));
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');

if (!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='rooms'").get()) {
  db.exec('BEGIN');
  try {
    db.exec(readFileSync(new URL('../drizzle/0000_bkrent.sql', import.meta.url), 'utf8'));
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

db.exec(`CREATE TABLE IF NOT EXISTS v2_sessions (
  id TEXT PRIMARY KEY,
  version INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);`);

const DB = {
  prepare(sql) {
    const s = db.prepare(sql);
    return {
      bind(...a) {
        return {
          first: async () => s.get(...a),
          all: async () => ({ results: s.all(...a) }),
          run: async () => s.run(...a)
        };
      }
    };
  }
};

const binaryExts = new Set(['png', 'webp', 'jpg', 'jpeg', 'gif', 'ico']);
function readPublic(dirUrl, prefix = '') {
  const out = {};
  for (const entry of readdirSync(dirUrl, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      Object.assign(out, readPublic(new URL(entry.name + '/', dirUrl), prefix + entry.name + '/'));
    } else if (entry.isFile()) {
      const rel = prefix + entry.name;
      const ext = entry.name.split('.').at(-1)?.toLowerCase() ?? '';
      out[rel] = readFileSync(new URL(entry.name, dirUrl), binaryExts.has(ext) ? 'base64' : 'utf8');
    }
  }
  return out;
}

const folder = new URL('../public/', import.meta.url);
const assets = readPublic(folder);
const handler = app(assets);

const flag = name => {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
};
const port = Number(flag('--port') || process.env.PORT || 8787);
const host = flag('--host') || '0.0.0.0';

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost:' + port));
    const init = { method: req.method, headers: req.headers };
    if (!['GET', 'HEAD'].includes(req.method)) {
      init.body = Readable.toWeb(req);
      init.duplex = 'half';
    }
    const response = await handler.fetch(new Request(url, init), { DB });
    res.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) Readable.fromWeb(response.body).pipe(res);
    else res.end();
  } catch {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
}).listen(port, host, () => {
  console.log('BKRent V3 (Máy tính): http://localhost:' + port + '/');
  console.log('BKRent V1 (Quầy):     http://localhost:' + port + '/quay');
  let interfaces = {};
  try {
    interfaces = networkInterfaces();
  } catch {}
  for (const entries of Object.values(interfaces)) {
    for (const entry of entries ?? []) {
      if (entry.family === 'IPv4' && !entry.internal) {
        console.log('Cùng Wi-Fi (V3):      http://' + entry.address + ':' + port + '/');
        console.log('Cùng Wi-Fi (V1):      http://' + entry.address + ':' + port + '/quay');
      }
    }
  }
});
