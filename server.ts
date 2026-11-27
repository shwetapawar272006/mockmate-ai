import "dotenv/config";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import express from "express";
import { createApp } from "./server/app.ts";
import { config } from "./server/config.ts";
import { closeDb } from "./server/db.ts";
import { attachWebSocketServer } from "./server/ws.ts";

async function startServer() {
  const app = createApp();
  const server = http.createServer(app);
  attachWebSocketServer(server);

  if (config.nodeEnv !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  server.listen(config.port, "0.0.0.0", () => {
    console.log(`MockMate server listening on http://0.0.0.0:${config.port}`);
  });

  const shutdown = () => {
    server.close(() => {
      closeDb();
      process.exit(0);
    });
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

startServer().catch((err) => {
  console.error("Failed to start MockMate server:", err);
  process.exit(1);
});
