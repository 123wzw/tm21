use serde::{Serialize, Deserialize};
use chrono::{DateTime, Utc};
use uuid::Uuid;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Pitch {
    pub step: String,
    pub octave: i32,
    pub accidental: Option<String>,
    pub alter: Option<i32>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Note {
    pub id: String,
    pub pitch: Pitch,
    pub note_type: String,
    pub duration: f64,
    pub voice: i32,
    pub measure: i32,
    pub position: f64,
    pub chord: Option<bool>,
    pub rest: Option<bool>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Measure {
    pub id: String,
    pub number: i32,
    pub notes: Vec<Note>,
    pub width: Option<f64>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct TimeSignature {
    pub beats: i32,
    pub beat_type: i32,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct KeySignature {
    pub fifths: i32,
    pub mode: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Score {
    #[serde(default = "default_id")]
    pub id: String,
    pub title: String,
    pub composer: Option<String>,
    pub measures: Vec<Measure>,
    pub time_signature: TimeSignature,
    pub key_signature: KeySignature,
    pub clef: String,
    #[serde(default)]
    pub data: String,
    #[serde(default)]
    pub yjs_state: Vec<u8>,
    #[serde(default = "now")]
    pub created_at: DateTime<Utc>,
    #[serde(default = "now")]
    pub updated_at: DateTime<Utc>,
    #[serde(default)]
    pub last_synced_at: Option<DateTime<Utc>>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ScoreMeta {
    pub id: String,
    pub title: String,
    pub updated_at: DateTime<Utc>,
    pub last_synced_at: Option<DateTime<Utc>>,
}

fn default_id() -> String {
    Uuid::new_v4().to_string()
}

fn now() -> DateTime<Utc> {
    Utc::now()
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct CursorPosition {
    pub measure: i32,
    pub position: f64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct SelectionRange {
    pub start: CursorPosition,
    pub end: CursorPosition,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct AwarenessState {
    pub user_id: String,
    pub user_name: String,
    pub color: String,
    pub cursor: Option<CursorPosition>,
    pub selection: Option<SelectionRange>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct SyncMessage {
    pub message_type: String,
    pub doc_id: String,
    pub user_id: String,
    pub payload: serde_json::Value,
    pub timestamp: i64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ScoreVersion {
    pub id: String,
    pub score_id: String,
    pub title: String,
    pub data: String,
    pub yjs_update: Vec<u8>,
    pub parent_version_id: Option<String>,
    pub created_at: DateTime<Utc>,
    pub description: Option<String>,
}
