import { Router } from 'express';
import type { Database } from '../db';

export function scoresRouter(db: Database) {
  const router = Router();

  router.get('/', async (req, res) => {
    try {
      const scores = await db.getScores();
      res.json(scores);
    } catch (error) {
      console.error('Error getting scores:', error);
      res.status(500).json({ error: 'Failed to get scores' });
    }
  });

  router.get('/:id', async (req, res) => {
    try {
      const score = await db.getScore(req.params.id);
      if (!score) {
        res.status(404).json({ error: 'Score not found' });
        return;
      }
      res.json(score);
    } catch (error) {
      console.error('Error getting score:', error);
      res.status(500).json({ error: 'Failed to get score' });
    }
  });

  router.post('/', async (req, res) => {
    try {
      const { id, title, composer, data, yjs_state } = req.body;
      if (!id || !title || !data || !yjs_state) {
        res.status(400).json({ error: 'Missing required fields' });
        return;
      }

      const yjsBuffer = Buffer.isBuffer(yjs_state)
        ? yjs_state
        : Buffer.from(yjs_state, 'base64');

      const score = await db.saveScore({
        id,
        title,
        composer,
        data,
        yjs_state: yjsBuffer,
        updated_at: new Date(),
        last_synced_at: new Date(),
      });

      res.json(score);
    } catch (error) {
      console.error('Error creating score:', error);
      res.status(500).json({ error: 'Failed to create score' });
    }
  });

  router.put('/:id', async (req, res) => {
    try {
      const { title, composer, data, yjs_state, user_id } = req.body;
      const existing = await db.getScore(req.params.id);

      if (!existing) {
        res.status(404).json({ error: 'Score not found' });
        return;
      }

      const yjsBuffer = yjs_state
        ? (Buffer.isBuffer(yjs_state) ? yjs_state : Buffer.from(yjs_state, 'base64'))
        : existing.yjs_state;

      if (yjs_state && user_id) {
        await db.saveVersion(
          req.params.id,
          user_id,
          data || existing.data,
          yjsBuffer
        );
      }

      const score = await db.saveScore({
        id: req.params.id,
        title: title || existing.title,
        composer: composer !== undefined ? composer : existing.composer,
        data: data || existing.data,
        yjs_state: yjsBuffer,
        updated_at: new Date(),
        last_synced_at: new Date(),
      });

      res.json(score);
    } catch (error) {
      console.error('Error updating score:', error);
      res.status(500).json({ error: 'Failed to update score' });
    }
  });

  router.delete('/:id', async (req, res) => {
    try {
      const existing = await db.getScore(req.params.id);
      if (!existing) {
        res.status(404).json({ error: 'Score not found' });
        return;
      }

      await db.deleteScore(req.params.id);
      res.json({ success: true });
    } catch (error) {
      console.error('Error deleting score:', error);
      res.status(500).json({ error: 'Failed to delete score' });
    }
  });

  router.get('/:id/collaborators', async (req, res) => {
    try {
      const collaborators = await db.getCollaborators(req.params.id);
      res.json(collaborators);
    } catch (error) {
      console.error('Error getting collaborators:', error);
      res.status(500).json({ error: 'Failed to get collaborators' });
    }
  });

  return router;
}
