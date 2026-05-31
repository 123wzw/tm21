import { Pool } from 'pg';
import type { ScoreMeta, AwarenessState } from '@score-editor/shared';

export class Database {
  private pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({
      connectionString,
    });
  }

  async init() {
    await this.migrate();
  }

  async migrate() {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      await client.query(`
        CREATE TABLE IF NOT EXISTS scores (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          composer TEXT,
          data TEXT NOT NULL,
          yjs_state BYTEA NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          last_synced_at TIMESTAMPTZ
        )
      `);

      await client.query(`
        CREATE TABLE IF NOT EXISTS score_versions (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          score_id TEXT NOT NULL REFERENCES scores(id) ON DELETE CASCADE,
          user_id TEXT NOT NULL,
          data TEXT NOT NULL,
          yjs_update BYTEA NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);

      await client.query(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          color TEXT,
          last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);

      await client.query(`
        CREATE TABLE IF NOT EXISTS collaborations (
          score_id TEXT NOT NULL REFERENCES scores(id) ON DELETE CASCADE,
          user_id TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'editor',
          joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          last_active TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (score_id, user_id)
        )
      `);

      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_scores_updated_at ON scores(updated_at DESC)
      `);

      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_score_versions_score_id ON score_versions(score_id, created_at DESC)
      `);

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async getScores(): Promise<ScoreMeta[]> {
    const result = await this.pool.query(
      'SELECT id, title, updated_at, last_synced_at FROM scores ORDER BY updated_at DESC'
    );
    return result.rows.map(row => ({
      id: row.id,
      title: row.title,
      updatedAt: row.updated_at,
      lastSyncedAt: row.last_synced_at,
    }));
  }

  async getScore(id: string) {
    const result = await this.pool.query(
      'SELECT * FROM scores WHERE id = $1',
      [id]
    );
    if (result.rows.length === 0) return null;
    return result.rows[0];
  }

  async saveScore(score: {
    id: string;
    title: string;
    composer?: string;
    data: string;
    yjs_state: Buffer;
    updated_at: Date;
    last_synced_at?: Date;
  }) {
    const existing = await this.getScore(score.id);

    if (existing) {
      await this.pool.query(
        `UPDATE scores SET
           title = $1,
           composer = $2,
           data = $3,
           yjs_state = $4,
           updated_at = $5,
           last_synced_at = COALESCE($6, last_synced_at)
         WHERE id = $7`,
        [
          score.title,
          score.composer,
          score.data,
          score.yjs_state,
          score.updated_at,
          score.last_synced_at,
          score.id,
        ]
      );
    } else {
      await this.pool.query(
        `INSERT INTO scores (id, title, composer, data, yjs_state, created_at, updated_at, last_synced_at)
         VALUES ($1, $2, $3, $4, $5, NOW(), $6, $7)`,
        [
          score.id,
          score.title,
          score.composer,
          score.data,
          score.yjs_state,
          score.updated_at,
          score.last_synced_at,
        ]
      );
    }

    return this.getScore(score.id);
  }

  async saveVersion(
    scoreId: string,
    userId: string,
    data: string,
    yjsUpdate: Buffer
  ) {
    await this.pool.query(
      `INSERT INTO score_versions (score_id, user_id, data, yjs_update)
       VALUES ($1, $2, $3, $4)`,
      [scoreId, userId, data, yjsUpdate]
    );
  }

  async deleteScore(id: string) {
    await this.pool.query('DELETE FROM scores WHERE id = $1', [id]);
  }

  async upsertUser(userId: string, name: string, color: string) {
    await this.pool.query(
      `INSERT INTO users (id, name, color, last_seen)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         color = EXCLUDED.color,
         last_seen = NOW()`,
      [userId, name, color]
    );
  }

  async updateUserActivity(scoreId: string, userId: string) {
    await this.pool.query(
      `INSERT INTO collaborations (score_id, user_id, last_active)
       VALUES ($1, $2, NOW())
       ON CONFLICT (score_id, user_id) DO UPDATE SET
         last_active = NOW()`,
      [scoreId, userId]
    );
  }

  async getCollaborators(scoreId: string): Promise<AwarenessState[]> {
    const result = await this.pool.query(
      `SELECT u.id, u.name, u.color
       FROM collaborations c
       JOIN users u ON c.user_id = u.id
       WHERE c.score_id = $1
         AND c.last_active > NOW() - INTERVAL '5 minutes'`,
      [scoreId]
    );
    return result.rows.map(row => ({
      userId: row.id,
      userName: row.name,
      color: row.color,
    }));
  }

  async close() {
    await this.pool.end();
  }
}
