//! Implementations of the Rust SDK's [Authenticator] and [MutationUploader] traits delegating to
//! connectors created in JavaScript.

use crate::error::{PowerSyncTauriError, Result};
use crate::sync_threads::{CallError, JsConnection, RequestId, SyncRequest, SyncThreadRegistry};
use async_trait::async_trait;
use powersync::error::PowerSyncError;
use powersync::{
    Authenticator, CheckpointMode, MutationUploader, RequestsCheckpointMode, SyncOptions,
};
use serde::Deserialize;
use serde_json::Value;
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;
use std::time::Duration;

/// Options passed to `connect()` in JavaScript that are forwarded to the Rust SDK.
#[derive(Deserialize, Default)]
pub struct ConnectOptions {
    pub retry_delay_ms: Option<f64>,
    pub include_default_streams: Option<bool>,
    pub checkpoint_mode: Option<JsCheckpointMode>,
}

#[derive(Deserialize)]
#[serde(tag = "mode", rename_all = "lowercase")]
pub enum JsCheckpointMode {
    Legacy,
    Requests { retry_delay_ms: Option<f64> },
}

#[derive(Debug, thiserror::Error)]
#[error("{0}")]
struct JsConnectorError(String);

#[derive(Clone)]
pub struct JsConnector {
    registry: Arc<SyncThreadRegistry>,
    connection: Arc<JsConnection>,
}

impl JsConnector {
    /// Runs a connector callback in JavaScript, mapping errors to [PowerSyncError]s.
    async fn call(
        &self,
        method: &'static str,
        make_request: impl Fn(RequestId, String) -> SyncRequest,
    ) -> std::result::Result<Value, PowerSyncError> {
        let connection = &self.connection;
        self.registry
            .call(connection, |request| {
                make_request(request, connection.id.clone())
            })
            .await
            .map_err(|e| {
                // The Rust SDK doesn't have a public constructor for generic errors, so we report
                // all errors from JavaScript as upload errors.
                PowerSyncError::upload_error(JsConnectorError(match e {
                    CallError::Cancelled => {
                        format!("{method}() was cancelled because the database was disconnected")
                    }
                    CallError::Js(message) => format!("{method}() failed in JavaScript: {message}"),
                }))
            })
    }
}

fn unexpected_result(method: &str, value: &Value) -> PowerSyncError {
    PowerSyncError::upload_error(JsConnectorError(format!(
        "{method}() returned an unexpected value: {value}"
    )))
}

#[async_trait]
impl Authenticator for JsConnector {
    async fn resolve_credentials(&self) -> std::result::Result<Arc<String>, PowerSyncError> {
        let value = self
            .call("resolveCredentials", |request, connection| {
                SyncRequest::ResolveCredentials {
                    request,
                    connection,
                }
            })
            .await?;

        match value {
            Value::String(token) => Ok(Arc::new(token)),
            other => Err(unexpected_result("resolveCredentials", &other)),
        }
    }

    fn invalidate_credentials(&self) {
        if self.connection.shape.invalidate {
            self.registry.send_to_active(
                &self.connection,
                SyncRequest::InvalidateCredentials {
                    connection: self.connection.id.clone(),
                },
            );
        }
    }

    fn post_checkpoint_request<'a>(
        &'a self,
        client_id: &'a str,
        request_id: i64,
    ) -> Option<Pin<Box<dyn Future<Output = std::result::Result<i64, PowerSyncError>> + Send + 'a>>>
    {
        if !self.connection.shape.checkpoint_requests {
            return None;
        }

        Some(Box::pin(async move {
            let value = self
                .call("postCheckpointRequest", |request, connection| {
                    SyncRequest::PostCheckpointRequest {
                        request,
                        connection,
                        client_id: client_id.to_string(),
                        request_id: request_id.to_string(),
                    }
                })
                .await?;

            let parsed = match &value {
                Value::String(s) => s.parse::<i64>().ok(),
                Value::Number(n) => n.as_i64(),
                _ => None,
            };
            parsed.ok_or_else(|| unexpected_result("postCheckpointRequest", &value))
        }))
    }
}

#[async_trait]
impl MutationUploader for JsConnector {
    async fn upload(&self) -> std::result::Result<(), PowerSyncError> {
        self.call("upload", |request, connection| SyncRequest::Upload {
            request,
            connection,
        })
        .await
        .map(|_| ())
    }
}

/// Creates Rust SDK [SyncOptions] delegating to JavaScript for the given connection.
pub fn build_sync_options(
    registry: Arc<SyncThreadRegistry>,
    connection: Arc<JsConnection>,
    options: &ConnectOptions,
) -> Result<SyncOptions> {
    let connector = JsConnector {
        registry,
        connection: connection.clone(),
    };

    let mut sync_options = match (&connection.shape.endpoint, connection.shape.upload) {
        (Some(endpoint), true) => SyncOptions::new(endpoint, connector.clone(), connector),
        (Some(endpoint), false) => SyncOptions::download_only(endpoint, connector),
        (None, true) => SyncOptions::upload_only(connector),
        (None, false) => {
            return Err(PowerSyncTauriError::InvalidConnectOptions(
                "connect() requires an authenticator, an upload function, or both.".to_string(),
            ))
        }
    };

    if let Some(delay) = options.retry_delay_ms {
        sync_options.with_retry_delay(duration_from_millis("retryDelayMs", delay)?);
    }
    if let Some(include) = options.include_default_streams {
        sync_options.set_include_default_streams(include);
    }
    match &options.checkpoint_mode {
        None | Some(JsCheckpointMode::Legacy) => {}
        Some(JsCheckpointMode::Requests { retry_delay_ms }) => {
            let mode = match retry_delay_ms {
                // Like the JavaScript SDK, ignore values below the minimum.
                Some(delay) => RequestsCheckpointMode::with_retry_duration(duration_from_millis(
                    "checkpointMode.requests.retryDelay",
                    *delay,
                )?)
                .unwrap_or_default(),
                None => RequestsCheckpointMode::default(),
            };
            sync_options.with_checkpoint_mode(CheckpointMode::Requests(mode));
        }
    }

    Ok(sync_options)
}

fn duration_from_millis(option: &str, millis: f64) -> Result<Duration> {
    Duration::try_from_secs_f64(millis / 1000.0).map_err(|_| {
        PowerSyncTauriError::InvalidConnectOptions(format!(
            "{option} must be a non-negative number, got {millis}"
        ))
    })
}
