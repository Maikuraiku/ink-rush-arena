import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { fileURLToPath } from "node:url";
import { extname, resolve, sep } from "node:path";
import { networkInterfaces } from "node:os";
import { spawn } from "node:child_process";
import { handleRoom } from "./server/room.mjs";

const assets = fileURLToPath(new URL("./public/", import.meta.url));
const sqlite = new DatabaseSync(":memory:");
sqlite.exec(`CREATE TABLE ink_rooms (
  code TEXT PRIMARY KEY,
  host_key TEXT NOT NULL,
  guest_key TEXT,
  phase TEXT NOT NULL DEFAULT 'waiting',
  expires_at INTEGER NOT NULL,
  host_seen INTEGER NOT NULL,
  guest_seen INTEGER NOT NULL DEFAULT 0,
  host_seq INTEGER NOT NULL DEFAULT 0,
  guest_seq INTEGER NOT NULL DEFAULT 0,
  host_packet TEXT,
  guest_packet TEXT
);
CREATE INDEX ink_rooms_expiry ON ink_rooms(expires_at);`);
const db = {
  prepare(query) {
    const prepared = sqlite.prepare(query);
    return {
      bind(...params) {
        return { first: () => prepared.get(...params), run: () => prepared.run(...params) };
      }
    };
  }
};
const types = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json", ".png": "image/png", ".webp": "image/webp",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml",
  ".ico": "image/x-icon", ".woff2": "font/woff2", ".ttf": "font/ttf", ".mp3": "audio/mpeg"
};
const argv = process.argv.slice(2);
const option = (key, fallback) => argv.includes(key) ? argv[argv.indexOf(key) + 1] : fallback;
const port = Number(option("--port", process.env.PORT || "4173"));
const host = option("--host", process.env.HOST || (process.env.PORT ? "0.0.0.0" : "127.0.0.1"));
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host}`);
    if (url.pathname === "/api/room") {
      const chunks = [];
      let length = 0;
      for await (const chunk of req) {
        length += chunk.length;
        if (length > 120_000) { res.writeHead(413); res.end(); return; }
        chunks.push(chunk);
      }
      const request = new Request(url, { method: req.method, headers: req.headers,
        body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks) });
      const result = await handleRoom(request, db);
      res.writeHead(result.status, Object.fromEntries(result.headers));
      res.end(await result.text());
      return;
    }
    if (!["GET", "HEAD"].includes(req.method)) { res.writeHead(405); res.end(); return; }
    const path = decodeURIComponent(url.pathname);
    const filename = resolve(assets, "." + (path === "/" ? "/index.html" : path));
    if (!filename.startsWith(resolve(assets) + sep) || !(await stat(filename)).isFile()) {
      res.writeHead(404); res.end(); return;
    }
    res.writeHead(200, { "Content-Type": types[extname(filename).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-cache", "X-Ink-Room-Relay": "1" });
    if (req.method === "HEAD") res.end();
    else createReadStream(filename).on("error", () => res.destroy()).pipe(res);
  } catch (failure) {
    const status = failure.code === "ENOENT" || failure.code === "ENOTDIR" ? 404 : 500;
    if (status === 500) console.error(failure);
    if (!res.headersSent) res.writeHead(status);
    res.end();
  }
});
server.on("error", failure => {
  console.error(failure.code === "EADDRINUSE"
    ? `ポート ${port} は使用中です。別のポートを指定してください（--port 4174）。`
    : failure.message);
  process.exitCode = 1;
});
server.listen(port, host, () => {
  const boundPort = server.address().port;
  const localHost = ["::", "0.0.0.0"].includes(host) ? "127.0.0.1" : host;
  const localURL = `http://${localHost.includes(":") ? "[" + localHost + "]" : localHost}:${boundPort}/`;
  console.log(`INK RUSH • ${localURL}`);
  if (["::", "0.0.0.0"].includes(host)) {
    const addresses = new Set(Object.values(networkInterfaces()).flat()
      .filter(net => net && net.family === "IPv4" && !net.internal).map(net => net.address));
    for (const address of addresses) console.log(`同じWi-Fi・LANから  http://${address}:${boundPort}/`);
  }
  if (process.platform === "win32" && argv.includes("--open")) {
    const browser = spawn("rundll32.exe", ["url.dll,FileProtocolHandler", localURL], { detached: true, stdio: "ignore", windowsHide: true });
    browser.on("error", () => console.log(`ブラウザーで開いてください。 ${localURL}`));
    browser.unref();
  }
});
