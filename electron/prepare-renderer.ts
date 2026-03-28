/**
 * Replaces the unmaintained `electron-next` package (last updated 2018).
 *
 * Dev mode:  starts a Next.js dev server on port 8000.
 * Prod mode: serves the static export from renderer/out via a custom
 *            app:// scheme using the modern protocol.handle() API.
 */

import { app, protocol } from "electron";
import { join, extname } from "path";
import { readFile } from "fs/promises";
import electronIsDev from "electron-is-dev";

// ── Scheme registration (must happen before app.ready) ──────────────

protocol.registerSchemesAsPrivileged([
  {
    scheme: "app",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      bypassCSP: true,
    },
  },
  {
    scheme: "public",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      bypassCSP: true,
    },
  },
]);

// ── Protocol handlers (call after app.ready) ────────────────────────

export function registerProtocolHandlers(): void {
  const outDir = join(app.getAppPath(), "renderer", "out");

  const mimeTypes: Record<string, string> = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
    ".html": "text/html",
    ".css": "text/css",
    ".js": "application/javascript",
    ".json": "application/json",
  };

  // Serve the Next.js static export via app:// scheme
  protocol.handle("app", async (request) => {
    const url = new URL(request.url);
    const filePath = join(outDir, decodeURIComponent(url.pathname));
    const data = await readFile(filePath);
    const ext = extname(filePath).toLowerCase();
    return new Response(new Uint8Array(data) as unknown as ArrayBuffer, {
      headers: {
        "content-type": mimeTypes[ext] || "application/octet-stream",
      },
    });
  });

  // Serve public assets (model comparison images etc.)
  // Manual URL parsing: public:///model-comparison/foo/bar.webp
  // With standard scheme, "model-comparison" is parsed as hostname, not path.
  // Strip the scheme prefix manually to get the full path.
  protocol.handle("public", async (request) => {
    const requestPath = decodeURIComponent(
      request.url.replace(/^public:\/\/\/?/, "/"),
    );
    const baseDir =
      process.env.NODE_ENV === "development"
        ? join(app.getAppPath(), "renderer", "public")
        : outDir;
    const filePath = join(baseDir, requestPath);
    const data = await readFile(filePath);
    const ext = extname(filePath).toLowerCase();
    return new Response(new Uint8Array(data) as unknown as ArrayBuffer, {
      headers: {
        "content-type": mimeTypes[ext] || "application/octet-stream",
      },
    });
  });

  // Serve local files (user-selected images, upscaled output, etc.)
  // Cannot use net.fetch("file://...") here — it would recurse through
  // this handler, causing an infinite loop and memory leak.
  protocol.handle("file", async (request) => {
    const url = new URL(request.url);
    const filePath = decodeURIComponent(url.pathname);
    const data = await readFile(filePath);
    const ext = extname(filePath).toLowerCase();
    return new Response(new Uint8Array(data) as unknown as ArrayBuffer, {
      headers: {
        "content-type": mimeTypes[ext] || "application/octet-stream",
      },
    });
  });
}

// ── Dev server (call before creating the window) ────────────────────

export async function prepareRenderer(): Promise<void> {
  if (!electronIsDev) return;

  // Dynamic require: `next` is a devDependency, unavailable in production
  const next = require("next")({ dev: true, dir: "./renderer" });
  const requestHandler = next.getRequestHandler();

  await next.prepare();

  const { createServer } = require("http");
  const server = createServer(requestHandler);

  server.listen(8000, () => {
    app.on("before-quit", () => server.close());
  });
}
