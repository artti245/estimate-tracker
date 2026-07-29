import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { requireAuth, requireRole } from "./src/middleware/auth.ts";
import { db } from "./src/db/index.ts";
import { projects, estimateLines, workers, reports, completionLines } from "./src/db/schema.ts";
import { eq } from "drizzle-orm";

import { projectsRouter } from "./src/api/projects.ts";
import { reportsRouter } from "./src/api/reports.ts";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '50mb' }));

  // API Routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });
  
  app.get("/api/me", requireAuth, (req: any, res) => {
    res.json(req.dbUser);
  });
  
  app.use("/api/projects", projectsRouter);
  app.use("/api/reports", reportsRouter);

  // Example project fetching
  app.get("/api/projects", requireAuth, requireRole("owner", "foreman"), async (req: any, res) => {
    try {
      const allProjects = await db.select().from(projects);
      res.json(allProjects);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
