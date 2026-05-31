import express from 'express';
import { roomManager } from '../rooms/RoomManager';
import type { SyncManager } from '../sync';

export function roomsRouter(syncManager: SyncManager) {
  const router = express.Router();

  router.get('/', async (req, res) => {
    try {
      const activeRooms = await roomManager.getActiveRooms();
      const roomsWithStats = await Promise.all(
        activeRooms.map(async (docId) => {
          const room = roomManager.getRoom(docId);
          return {
            id: docId,
            clientCount: room?.clients.size || 0,
            lastUpdated: room?.lastUpdated || 0,
          };
        })
      );

      res.json({
        rooms: roomsWithStats,
      });
    } catch (error) {
      console.error('Error fetching rooms:', error);
      res.status(500).json({ error: 'Failed to fetch rooms' });
    }
  });

  router.get('/:docId', (req, res) => {
    try {
      const { docId } = req.params;
      const room = roomManager.getRoom(docId);

      if (!room) {
        return res.status(404).json({ error: 'Room not found' });
      }

      const collaborators = syncManager.getActiveCollaborators(docId);

      res.json({
        id: docId,
        clientCount: room.clients.size,
        lastUpdated: room.lastUpdated,
        collaborators,
      });
    } catch (error) {
      console.error('Error fetching room:', error);
      res.status(500).json({ error: 'Failed to fetch room' });
    }
  });

  router.get('/:docId/collaborators', (req, res) => {
    try {
      const { docId } = req.params;
      const collaborators = syncManager.getActiveCollaborators(docId);

      res.json({
        collaborators,
      });
    } catch (error) {
      console.error('Error fetching collaborators:', error);
      res.status(500).json({ error: 'Failed to fetch collaborators' });
    }
  });

  router.post('/:docId/broadcast', (req, res) => {
    try {
      const { docId } = req.params;
      const { message } = req.body;

      if (!message) {
        return res.status(400).json({ error: 'Message is required' });
      }

      const room = roomManager.getRoom(docId);
      if (!room) {
        return res.status(404).json({ error: 'Room not found' });
      }

      res.json({
        success: true,
        clientCount: room.clients.size,
      });
    } catch (error) {
      console.error('Error broadcasting message:', error);
      res.status(500).json({ error: 'Failed to broadcast message' });
    }
  });

  return router;
}
