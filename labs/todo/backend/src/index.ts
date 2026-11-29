import dotenv from "dotenv";
dotenv.config();

import express from "express";
import cors from "cors";
import path from "path";
import todos from "./todos";
import { initAndSeed, LAB_FLAG } from "./db";
import lab from "./lab";

const PORT = Number(process.env.PORT || 3001);
const isProduction = process.env.NODE_ENV === "production";

async function main() {
  await initAndSeed();

  const app = express();
  if (!isProduction) app.use(cors());
  app.use(express.json());

  // Internal metadata endpoint (target for SSRF slot)
  app.get("/internal/flag", (req, res) => {
    const ip = req.socket.remoteAddress || "";
    const isLocal = ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";
    if (!isLocal) {
      return res.status(403).json({ error: "Internal only" });
    }
    return res.json({ flag: LAB_FLAG });
  });

  app.use("/api/todos", todos);
  app.use("/todos", todos);
  app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));

  if (isProduction) {
    const distDir = path.resolve(__dirname, "../../frontend/dist");
    app.use(express.static(distDir));
    app.get("/*any", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    app.get("/", (_req, res) => {
      res.json({ status: "Todo Lab API is running on /api/todos" });
    });
  }

  console.log(`Lab config: ${JSON.stringify(lab.active)}`);
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

main().catch((err) => {
  console.error("Unable to start:", err);
  process.exit(1);
});
