import express from 'express';
import http from 'http';
import { WebSocketServer } from 'ws';
import cors from 'cors';
import dotenv from 'dotenv';
import { Database } from './db';
import { SyncManager } from './sync';
import { awarenessRouter } from './routes/awareness';
import { scoresRouter } from './routes/scores';
import { roomsRouter } from './routes/rooms';

dotenv.config();

const PORT = process.env.PORT || 3001;

async function main() {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server });

  app.use(cors());
  app.use(express.json());

  const db = new Database(process.env.DATABASE_URL || '');
  await db.init();

  const syncManager = new SyncManager(db);

  wss.on('connection', (ws, req) => {
    const url = req.url || '/';
    const params = new URLSearchParams(url.split('?')[1] || '');
    const userId = params.get('userId') || 'anonymous';
    const userName = params.get('userName') || 'Anonymous';
    const color = params.get('color') || '#4a6cf7';

    console.log(`WebSocket connected: ${userId} (${userName})`);

    syncManager.addConnection(userId, userName, color, ws);

    ws.on('message', (data) => {
      try {
        const message = JSON.parse(data.toString());
        syncManager.handleMessage(userId, message);
      } catch (error) {
        console.error('Error handling message:', error);
      }
    });

    ws.on('close', () => {
      console.log(`WebSocket disconnected: ${userId}`);
      syncManager.removeConnection(userId);
    });

    ws.on('error', (error) => {
      console.error(`WebSocket error for ${userId}:`, error);
    });
  });

  app.use('/api/scores', scoresRouter(db));
  app.use('/api/awareness', awarenessRouter(syncManager));
  app.use('/api/rooms', roomsRouter(syncManager));

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', uptime: process.uptime() });
  });

  app.get('/api/stats', (req, res) => {
    res.json({
      connectedUsers: syncManager.getConnectionCount(),
      activeDocuments: syncManager.getActiveDocumentCount(),
    });
  });

  server.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    console.log(`🔌 WebSocket server running on ws://localhost:${PORT}`);
    console.log(`🧠 Redis URL: ${process.env.REDIS_URL || 'redis://localhost:6379'}`);
  });

  process.on('SIGINT', async () => {
    console.log('\nShutting down gracefully...');
    syncManager.destroy();
    await db.close();
    server.close();
    process.exit(0);
  });
}

main().catch(console.error);
