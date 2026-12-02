use crate::haomd_paths::haomd_config_file;
use crate::{err_payload, new_trace_id, ok, ErrorCode, ResultPayload};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::AppHandle;
use tokio::fs;

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct CloudProviderCfg {
    pub id: String,
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub client_id: String,
    #[serde(default)]
    pub api_key: String,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct CloudSettingsCfg {
    #[serde(default)]
    pub providers: Vec<CloudProviderCfg>,
}

fn cloud_settings_path(app: &AppHandle) -> std::io::Result<PathBuf> {
    haomd_config_file(app, "cloud_settings.json")
}

#[tauri::command]
pub async fn load_cloud_settings(app: AppHandle) -> ResultPayload<CloudSettingsCfg> {
    let trace = new_trace_id();
    let path = match cloud_settings_path(&app) {
        Ok(path) => path,
        Err(err) => {
            return err_payload(
                ErrorCode::IoError,
                format!("获取云端设置路径失败: {err}"),
                trace,
            )
        }
    };
    match fs::read(path).await {
        Ok(bytes) => match serde_json::from_slice(&bytes) {
            Ok(cfg) => ok(cfg, trace),
            Err(err) => err_payload(
                ErrorCode::IoError,
                format!("解析云端设置失败: {err}"),
                trace,
            ),
        },
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
            ok(CloudSettingsCfg::default(), trace)
        }
        Err(err) => err_payload(
            ErrorCode::IoError,
            format!("读取云端设置失败: {err}"),
            trace,
        ),
    }
}

#[tauri::command]
pub async fn save_cloud_settings(app: AppHandle, cfg: CloudSettingsCfg) -> ResultPayload<()> {
    let trace = new_trace_id();
    let path = match cloud_settings_path(&app) {
        Ok(path) => path,
        Err(err) => {
            return err_payload(
                ErrorCode::IoError,
                format!("获取云端设置路径失败: {err}"),
                trace,
            )
        }
    };
    let bytes = match serde_json::to_vec_pretty(&cfg) {
        Ok(bytes) => bytes,
        Err(err) => {
            return err_payload(
                ErrorCode::IoError,
                format!("序列化云端设置失败: {err}"),
                trace,
            )
        }
    };
    match fs::write(path, bytes).await {
        Ok(()) => ok((), trace),
        Err(err) => err_payload(
            ErrorCode::IoError,
            format!("保存云端设置失败: {err}"),
            trace,
        ),
    }
}
