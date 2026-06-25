import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import peopleRoutes from "./routes/people";
import dimensionsRoutes from "./routes/dimensions";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json({ limit: "5mb" }));

// API routes
app.use("/api/people", peopleRoutes);
app.use("/api/dimensions", dimensionsRoutes);

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

// Production: serve frontend static files
const distPath = path.resolve(__dirname, "..", "dist");
app.use(express.static(distPath));

// SPA fallback: serve index.html for any non-API route
app.get("/{*path}", (req, res) => {
  if (req.path.startsWith("/api")) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.sendFile(path.join(distPath, "index.html"), (err) => {
    if (err) {
      res.status(404).json({ error: "Frontend not built. Run 'npm run build' first." });
    }
  });
});

app.listen(PORT, () => {
  console.log(`🚔 警员能力模型系统服务端已启动`);
  console.log(`   API: http://localhost:${PORT}/api`);
  console.log(`   前端: http://localhost:${PORT}`);
});

export default app;
