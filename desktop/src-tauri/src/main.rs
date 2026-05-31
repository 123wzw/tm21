#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod models;
mod db;
mod pdf;
mod crdt;
mod sync;

use std::sync::Mutex;
use tauri::State;
use serde::{Serialize, Deserialize};
use uuid::Uuid;
use chrono::{DateTime, Utc};

pub struct AppState {
    db: Mutex<Option<db::Database>>,
    sync_client: Mutex<Option<sync::SyncClient>>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ScorePayload {
    pub id: String,
    pub title: String,
    pub composer: Option<String>,
    pub data: String,
    pub updated_at: DateTime<Utc>,
}

#[tauri::command]
async fn init_database(state: State<'_, AppState>) -> Result<String, String> {
    let app_dir = tauri::api::path::app_data_dir(
        &tauri::generate_context!().config()
    ).ok_or("Could not get app data directory")?;

    std::fs::create_dir_all(&app_dir).map_err(|e| e.to_string())?;
    let db_path = app_dir.join("scores.db");
    let db = db::Database::new(&db_path).map_err(|e| e.to_string())?;

    *state.db.lock().unwrap() = Some(db);
    Ok("Database initialized".to_string())
}

#[tauri::command]
async fn list_scores(state: State<'_, AppState>) -> Result<Vec<models::ScoreMeta>, String> {
    let db_guard = state.db.lock().unwrap();
    let db = db_guard.as_ref().ok_or("Database not initialized")?;
    db.list_scores().map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_score(state: State<'_, AppState>, id: String) -> Result<Option<models::Score>, String> {
    let db_guard = state.db.lock().unwrap();
    let db = db_guard.as_ref().ok_or("Database not initialized")?;
    db.get_score(&id).map_err(|e| e.to_string())
}

#[tauri::command]
async fn save_score(state: State<'_, AppState>, score: models::Score) -> Result<models::Score, String> {
    let mut score_to_save = score;
    {
        let db_guard = state.db.lock().unwrap();
        let db = db_guard.as_ref().ok_or("Database not initialized")?;

        if score_to_save.id.is_empty() {
            score_to_save.id = Uuid::new_v4().to_string();
            score_to_save.created_at = Utc::now();
        }
        score_to_save.updated_at = Utc::now();

        db.save_score(&score_to_save).map_err(|e| e.to_string())?;
    }

    let sync_client_option = {
        let sync_guard = state.sync_client.lock().unwrap();
        sync_guard.as_ref().map(|c| c.clone())
    };

    if let Some(sync_client) = sync_client_option {
        sync_client.sync_score(&score_to_save).await.map_err(|e| e.to_string())?;
    }

    Ok(score_to_save)
}

#[tauri::command]
async fn delete_score(state: State<'_, AppState>, id: String) -> Result<(), String> {
    let db_guard = state.db.lock().unwrap();
    let db = db_guard.as_ref().ok_or("Database not initialized")?;
    db.delete_score(&id).map_err(|e| e.to_string())
}

#[tauri::command]
async fn export_pdf(score_data: String, title: String, output_path: String) -> Result<String, String> {
    pdf::export_score_to_pdf(&score_data, &title, &output_path)
        .map_err(|e| e.to_string())?;
    Ok(output_path)
}

#[tauri::command]
async fn export_musicxml(score: models::Score, output_path: String) -> Result<String, String> {
    use std::fs::File;
    use std::io::Write;

    let mut file = File::create(&output_path).map_err(|e| e.to_string())?;
    file.write_all(score.data.as_bytes()).map_err(|e| e.to_string())?;

    Ok(output_path)
}

#[tauri::command]
async fn import_musicxml(file_path: String) -> Result<String, String> {
    use std::fs::read_to_string;
    let content = read_to_string(&file_path).map_err(|e| e.to_string())?;
    Ok(content)
}

#[tauri::command]
async fn apply_yjs_update(state: State<'_, AppState>, score_id: String, update: Vec<u8>) -> Result<Vec<u8>, String> {
    let db_guard = state.db.lock().unwrap();
    let db = db_guard.as_ref().ok_or("Database not initialized")?;

    let mut score = db.get_score(&score_id)
        .map_err(|e| e.to_string())?
        .ok_or_else(|| format!("Score {} not found", score_id))?;

    let merged_update = crdt::merge_updates(&score.yjs_state, &update)
        .map_err(|e| e.to_string())?;

    score.yjs_state = merged_update.clone();
    score.updated_at = Utc::now();

    db.save_score(&score).map_err(|e| e.to_string())?;

    Ok(merged_update)
}

#[tauri::command]
async fn get_yjs_state(state: State<'_, AppState>, score_id: String) -> Result<Vec<u8>, String> {
    let db_guard = state.db.lock().unwrap();
    let db = db_guard.as_ref().ok_or("Database not initialized")?;

    let score = db.get_score(&score_id)
        .map_err(|e| e.to_string())?
        .ok_or_else(|| format!("Score {} not found", score_id))?;

    Ok(score.yjs_state)
}

#[tauri::command]
async fn connect_sync_server(state: State<'_, AppState>, server_url: String, user_id: String) -> Result<String, String> {
    let client = sync::SyncClient::new(&server_url, &user_id)
        .await.map_err(|e| e.to_string())?;

    *state.sync_client.lock().unwrap() = Some(client);
    Ok("Connected to sync server".to_string())
}

#[tauri::command]
async fn disconnect_sync_server(state: State<'_, AppState>) -> Result<String, String> {
    *state.sync_client.lock().unwrap() = None;
    Ok("Disconnected from sync server".to_string())
}

#[tauri::command]
async fn send_awareness(state: State<'_, AppState>, doc_id: String, awareness: models::AwarenessState) -> Result<(), String> {
    let sync_client = {
        let sync_guard = state.sync_client.lock().unwrap();
        sync_guard.as_ref().map(|c| c.clone()).ok_or("Not connected to sync server")?
    };
    sync_client.send_awareness(&doc_id, awareness).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn create_version(
    state: State<'_, AppState>,
    score_id: String,
    description: Option<String>,
    yjs_update: Vec<u8>,
) -> Result<String, String> {
    let db_guard = state.db.lock().unwrap();
    let db = db_guard.as_ref().ok_or("Database not initialized")?;

    let score = db.get_score(&score_id)
        .map_err(|e| e.to_string())?
        .ok_or_else(|| format!("Score {} not found", score_id))?;

    let data = serde_json::to_string(&score).unwrap_or_default();
    let desc = description.as_deref();

    db.create_version(
        &score_id,
        &score.title,
        &data,
        &yjs_update,
        None,
        desc,
    ).map_err(|e| e.to_string())
}

#[tauri::command]
async fn list_versions(state: State<'_, AppState>, score_id: String) -> Result<Vec<models::ScoreVersion>, String> {
    let db_guard = state.db.lock().unwrap();
    let db = db_guard.as_ref().ok_or("Database not initialized")?;
    db.list_versions(&score_id).map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_version(state: State<'_, AppState>, id: String) -> Result<Option<models::ScoreVersion>, String> {
    let db_guard = state.db.lock().unwrap();
    let db = db_guard.as_ref().ok_or("Database not initialized")?;
    db.get_version(&id).map_err(|e| e.to_string())
}

#[tauri::command]
async fn restore_version(state: State<'_, AppState>, version_id: String) -> Result<models::Score, String> {
    let db_guard = state.db.lock().unwrap();
    let db = db_guard.as_ref().ok_or("Database not initialized")?;

    let version = db.get_version(&version_id)
        .map_err(|e| e.to_string())?
        .ok_or_else(|| format!("Version {} not found", version_id))?;

    let mut score: models::Score = serde_json::from_str(&version.data)
        .map_err(|e| format!("Failed to parse version data: {}", e))?;

    score.id = version.score_id.clone();
    score.updated_at = Utc::now();

    db.save_score(&score).map_err(|e| e.to_string())?;

    Ok(score)
}

fn main() {
    tauri::Builder::default()
        .manage(AppState {
            db: Mutex::new(None),
            sync_client: Mutex::new(None),
        })
        .invoke_handler(tauri::generate_handler![
            init_database,
            list_scores,
            get_score,
            save_score,
            delete_score,
            export_pdf,
            export_musicxml,
            import_musicxml,
            apply_yjs_update,
            get_yjs_state,
            connect_sync_server,
            disconnect_sync_server,
            send_awareness,
            create_version,
            list_versions,
            get_version,
            restore_version
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
