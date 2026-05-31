use rusqlite::{params, Connection, Result};
use chrono::{DateTime, Utc};
use crate::models::{Score, ScoreMeta, ScoreVersion};

pub struct Database {
    conn: Connection,
}

impl Database {
    pub fn new(db_path: &std::path::Path) -> Result<Self> {
        let conn = Connection::open(db_path)?;
        conn.execute(
            "CREATE TABLE IF NOT EXISTS scores (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                composer TEXT,
                data TEXT NOT NULL,
                yjs_state BLOB NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                last_synced_at TEXT
            )",
            [],
        )?;

        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_scores_updated_at ON scores(updated_at DESC)",
            [],
        )?;

        conn.execute(
            "CREATE TABLE IF NOT EXISTS score_versions (
                id TEXT PRIMARY KEY,
                score_id TEXT NOT NULL,
                title TEXT NOT NULL,
                data TEXT NOT NULL,
                yjs_update BLOB NOT NULL,
                parent_version_id TEXT,
                created_at TEXT NOT NULL,
                description TEXT,
                FOREIGN KEY (score_id) REFERENCES scores(id) ON DELETE CASCADE
            )",
            [],
        )?;

        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_score_versions_score_id ON score_versions(score_id, created_at DESC)",
            [],
        )?;

        Ok(Database { conn })
    }

    pub fn list_scores(&self) -> Result<Vec<ScoreMeta>> {
        let mut stmt = self.conn.prepare(
            "SELECT id, title, updated_at, last_synced_at FROM scores ORDER BY updated_at DESC"
        )?;

        let score_iter = stmt.query_map([], |row| {
            Ok(ScoreMeta {
                id: row.get(0)?,
                title: row.get(1)?,
                updated_at: DateTime::parse_from_rfc3339(&row.get::<_, String>(2)?)
                    .unwrap()
                    .with_timezone(&Utc),
                last_synced_at: row.get::<_, Option<String>>(3)?.map(|s| {
                    DateTime::parse_from_rfc3339(&s).unwrap().with_timezone(&Utc)
                }),
            })
        })?;

        let mut scores = Vec::new();
        for score in score_iter {
            scores.push(score?);
        }

        Ok(scores)
    }

    pub fn get_score(&self, id: &str) -> Result<Option<Score>> {
        let mut stmt = self.conn.prepare(
            "SELECT id, title, composer, data, yjs_state, created_at, updated_at, last_synced_at
             FROM scores WHERE id = ?1"
        )?;

        let mut rows = stmt.query(params![id])?;

        if let Some(row) = rows.next()? {
            let data: String = row.get(3)?;
            let yjs_state: Vec<u8> = row.get(4)?;
            let id: String = row.get(0)?;
            let title: String = row.get(1)?;
            let composer: Option<String> = row.get(2)?;

            let mut score: Score = serde_json::from_str(&data)
                .unwrap_or_else(|_| Score {
                    id: id.clone(),
                    title: title.clone(),
                    composer: composer.clone(),
                    measures: Vec::new(),
                    time_signature: crate::models::TimeSignature { beats: 4, beat_type: 4 },
                    key_signature: crate::models::KeySignature { fifths: 0, mode: "major".to_string() },
                    clef: "treble".to_string(),
                    data: String::new(),
                    yjs_state: Vec::new(),
                    created_at: Utc::now(),
                    updated_at: Utc::now(),
                    last_synced_at: None,
                });

            score.id = id;
            score.title = title;
            score.composer = composer;
            score.data = data;
            score.yjs_state = yjs_state;
            score.created_at = DateTime::parse_from_rfc3339(&row.get::<_, String>(5)?)
                .unwrap()
                .with_timezone(&Utc);
            score.updated_at = DateTime::parse_from_rfc3339(&row.get::<_, String>(6)?)
                .unwrap()
                .with_timezone(&Utc);
            score.last_synced_at = row.get::<_, Option<String>>(7)?.map(|s| {
                DateTime::parse_from_rfc3339(&s).unwrap().with_timezone(&Utc)
            });

            Ok(Some(score))
        } else {
            Ok(None)
        }
    }

    pub fn save_score(&self, score: &Score) -> Result<()> {
        let data = serde_json::to_string(score).unwrap_or_default();
        let created_at = score.created_at.to_rfc3339();
        let updated_at = score.updated_at.to_rfc3339();
        let last_synced_at = score.last_synced_at.map(|dt| dt.to_rfc3339());

        self.conn.execute(
            "INSERT INTO scores (id, title, composer, data, yjs_state, created_at, updated_at, last_synced_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
             ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                composer = excluded.composer,
                data = excluded.data,
                yjs_state = excluded.yjs_state,
                updated_at = excluded.updated_at,
                last_synced_at = excluded.last_synced_at",
            params![
                score.id,
                score.title,
                score.composer,
                data,
                score.yjs_state,
                created_at,
                updated_at,
                last_synced_at,
            ],
        )?;

        Ok(())
    }

    pub fn delete_score(&self, id: &str) -> Result<()> {
        self.conn.execute("DELETE FROM scores WHERE id = ?1", params![id])?;
        Ok(())
    }

    pub fn create_version(
        &self,
        score_id: &str,
        title: &str,
        data: &str,
        yjs_update: &[u8],
        parent_version_id: Option<&str>,
        description: Option<&str>,
    ) -> Result<String> {
        let id = uuid::Uuid::new_v4().to_string();
        let created_at = Utc::now().to_rfc3339();

        self.conn.execute(
            "INSERT INTO score_versions (
                id, score_id, title, data, yjs_update, parent_version_id, created_at, description
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                id,
                score_id,
                title,
                data,
                yjs_update,
                parent_version_id,
                created_at,
                description,
            ],
        )?;

        Ok(id)
    }

    pub fn list_versions(&self, score_id: &str) -> Result<Vec<ScoreVersion>> {
        let mut stmt = self.conn.prepare(
            "SELECT id, score_id, title, data, yjs_update, parent_version_id, created_at, description
             FROM score_versions
             WHERE score_id = ?1
             ORDER BY created_at DESC"
        )?;

        let version_iter = stmt.query_map(params![score_id], |row| {
            Ok(ScoreVersion {
                id: row.get(0)?,
                score_id: row.get(1)?,
                title: row.get(2)?,
                data: row.get(3)?,
                yjs_update: row.get(4)?,
                parent_version_id: row.get(5)?,
                created_at: DateTime::parse_from_rfc3339(&row.get::<_, String>(6)?)
                    .unwrap()
                    .with_timezone(&Utc),
                description: row.get(7)?,
            })
        })?;

        let mut versions = Vec::new();
        for version in version_iter {
            versions.push(version?);
        }

        Ok(versions)
    }

    pub fn get_version(&self, id: &str) -> Result<Option<ScoreVersion>> {
        let mut stmt = self.conn.prepare(
            "SELECT id, score_id, title, data, yjs_update, parent_version_id, created_at, description
             FROM score_versions WHERE id = ?1"
        )?;

        let mut rows = stmt.query(params![id])?;

        if let Some(row) = rows.next()? {
            Ok(Some(ScoreVersion {
                id: row.get(0)?,
                score_id: row.get(1)?,
                title: row.get(2)?,
                data: row.get(3)?,
                yjs_update: row.get(4)?,
                parent_version_id: row.get(5)?,
                created_at: DateTime::parse_from_rfc3339(&row.get::<_, String>(6)?)
                    .unwrap()
                    .with_timezone(&Utc),
                description: row.get(7)?,
            }))
        } else {
            Ok(None)
        }
    }
}
