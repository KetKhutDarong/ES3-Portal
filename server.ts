import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import backendApp from './backend/src/app.js';
import { connectDB } from './backend/src/config/database.js';
import { seedMonitorOnly } from './backend/src/config/db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  // Connect to MongoDB if MONGODB_URI is provided
  await connectDB();
  seedMonitorOnly();

  const app = express();
  const httpServer = http.createServer(app);
  const PORT = Number(process.env.PORT) || 3000;

  // Trust reverse proxy for Cloud Run and dev environments
  app.set('trust proxy', 1);

  // Mount backend API application strictly for /api endpoints
  app.use((req, res, next) => {
    if (req.url.startsWith('/api')) {
      return backendApp(req, res, next);
    }
    next();
  });

  // Vite integration for client preview
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    if (!process.env.DISABLE_HMR) {
      process.env.DISABLE_HMR = 'true';
    }
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[Unified Server] Applet listening on http://0.0.0.0:${PORT}`);
    console.log(`[Unified Server] Backend API mounted at /api`);
  });
}

startServer().catch((err) => {
  console.error('[Unified Server] Fatal startup error:', err);
  process.exit(1);
});
