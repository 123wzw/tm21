use tokio::net::TcpStream;
use tokio_tungstenite::{MaybeTlsStream, WebSocketStream, tungstenite::protocol::Message};
use futures_util::{SinkExt, StreamExt};
use anyhow::{Result, Context};
use serde::{Serialize, Deserialize};
use crate::models::{Score, AwarenessState};
use std::sync::Arc;
use tokio::sync::Mutex;

#[derive(Clone)]
pub struct SyncClient {
    server_url: String,
    user_id: String,
    connection: Arc<Mutex<Option<WebSocketStream<MaybeTlsStream<TcpStream>>>>>,
}

#[derive(Serialize, Deserialize, Debug)]
struct WsMessage {
    r#type: String,
    doc_id: String,
    user_id: String,
    payload: serde_json::Value,
    timestamp: i64,
}

impl SyncClient {
    pub async fn new(server_url: &str, user_id: &str) -> Result<Self> {
        let (ws_stream, _) = tokio_tungstenite::connect_async(server_url)
            .await
            .context("Failed to connect to sync server")?;

        Ok(SyncClient {
            server_url: server_url.to_string(),
            user_id: user_id.to_string(),
            connection: Arc::new(Mutex::new(Some(ws_stream))),
        })
    }

    pub async fn sync_score(&self, score: &Score) -> Result<()> {
        let msg = WsMessage {
            r#type: "sync".to_string(),
            doc_id: score.id.clone(),
            user_id: self.user_id.clone(),
            payload: serde_json::to_value(score)?,
            timestamp: chrono::Utc::now().timestamp_millis(),
        };

        self.send_message(msg).await?;
        Ok(())
    }

    pub async fn send_awareness(&self, doc_id: &str, awareness: AwarenessState) -> Result<()> {
        let msg = WsMessage {
            r#type: "awareness".to_string(),
            doc_id: doc_id.to_string(),
            user_id: self.user_id.clone(),
            payload: serde_json::to_value(awareness)?,
            timestamp: chrono::Utc::now().timestamp_millis(),
        };

        self.send_message(msg).await?;
        Ok(())
    }

    async fn send_message(&self, msg: WsMessage) -> Result<()> {
        let mut conn_guard = self.connection.lock().await;
        if let Some(ws_stream) = conn_guard.as_mut() {
            let json = serde_json::to_string(&msg)?;
            ws_stream.send(Message::Text(json))
                .await
                .context("Failed to send message")?;
        }
        Ok(())
    }

    pub async fn receive_messages(&self, callback: impl Fn(WsMessage) + Send + 'static) -> Result<()> {
        let connection = self.connection.clone();

        tokio::spawn(async move {
            loop {
                let mut conn_guard = connection.lock().await;
                if let Some(ws_stream) = conn_guard.as_mut() {
                    match ws_stream.next().await {
                        Some(Ok(Message::Text(text))) => {
                            if let Ok(msg) = serde_json::from_str::<WsMessage>(&text) {
                                callback(msg);
                            }
                        }
                        Some(Ok(Message::Binary(data))) => {
                            if let Ok(msg) = serde_json::from_slice::<WsMessage>(&data) {
                                callback(msg);
                            }
                        }
                        Some(Err(e)) => {
                            eprintln!("WebSocket error: {}", e);
                            break;
                        }
                        None => {
                            break;
                        }
                        _ => {}
                    }
                }
            }
        });

        Ok(())
    }

    pub async fn disconnect(&self) -> Result<()> {
        let mut conn_guard = self.connection.lock().await;
        if let Some(mut ws_stream) = conn_guard.take() {
            let _ = ws_stream.close(None).await;
        }
        Ok(())
    }
}
