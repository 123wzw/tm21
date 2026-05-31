import { Router } from 'express';
import type { SyncManager } from '../sync';
import type { AwarenessState } from '@score-editor/shared';

export function awarenessRouter(syncManager: SyncManager) {
  const router = Router();

  router.post('/broadcast', (req, res) => {
    try {
      const awareness = req.body as AwarenessState;
      if (!awareness.userId || !awareness.userName) {
        res.status(400).json({ error: 'Missing required fields' });
        return;
      }

      syncManager.broadcastAwarenessUpdate(awareness);
      res.json({ success: true });
    } catch (error) {
      console.error('Error broadcasting awareness:', error);
      res.status(500).json({ error: 'Failed to broadcast awareness' });
    }
  });

  router.get('/:docId', (req, res) => {
    try {
      const collaborators = syncManager.getActiveCollaborators(req.params.docId);
      res.json(collaborators);
    } catch (error) {
      console.error('Error getting collaborators:', error);
      res.status(500).json({ error: 'Failed to get collaborators' });
    }
  });

  router.get('/stats', (req, res) => {
    try {
      res.json({
        connectedUsers: syncManager.getConnectionCount(),
        activeDocuments: syncManager.getActiveDocumentCount(),
      });
    } catch (error) {
      console.error('Error getting stats:', error);
      res.status(500).json({ error: 'Failed to get stats' });
    }
  });

  return router;
}
