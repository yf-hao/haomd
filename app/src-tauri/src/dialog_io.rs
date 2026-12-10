use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;

#[tauri::command]
pub async fn save_remote_image_with_dialog(
    app: AppHandle,
    default_file_name: String,
    image_url: String,
) -> Result<(), String> {
    let bytes = if let Some(data_url) = image_url.strip_prefix("data:image/") {
        let (metadata, encoded) = data_url
            .split_once(',')
            .ok_or_else(|| "图片 Data URL 格式无效".to_string())?;
        if !metadata.ends_with(";base64") {
            return Err("只支持 Base64 图片 Data URL".to_string());
        }
        let bytes = base64::decode(encoded).map_err(|err| format!("解码图片失败: {err}"))?;
        if bytes.len() > 30 * 1024 * 1024 {
            return Err("图片超过 30 MB，无法保存".to_string());
        }
        bytes
    } else {
        let client = crate::http_client::shared_client(Default::default())
            .map_err(|err| format!("创建图片下载客户端失败: {err}"))?;
        let response = client
            .get(&image_url)
            .send()
            .await
            .map_err(|err| format!("下载图片失败: {err}"))?;
        if !response.status().is_success() {
            return Err(format!("下载图片失败: HTTP {}", response.status().as_u16()));
        }
        let bytes = response
            .bytes()
            .await
            .map_err(|err| format!("读取图片内容失败: {err}"))?;
        if bytes.len() > 30 * 1024 * 1024 {
            return Err("图片超过 30 MB，无法保存".to_string());
        }
        bytes.to_vec()
    };

    let dialog = app.dialog().file().set_title("Save Generated Image");
    let dialog = dialog
        .add_filter("Images", &["png", "jpg", "jpeg", "webp"])
        .set_file_name(&default_file_name);

    dialog.save_file(move |file_path| {
        if let Some(path) = file_path {
            if let Some(path_str) = path.as_path() {
                let path_buf = path_str.to_path_buf();
                if let Some(parent) = path_buf.parent() {
                    if let Err(err) = std::fs::create_dir_all(parent) {
                        log::error!("[save_remote_image_with_dialog] 创建目录失败: {}", err);
                        return;
                    }
                }

                if let Err(err) = std::fs::write(&path_buf, &bytes) {
                    log::error!("[save_remote_image_with_dialog] 写入文件失败: {}", err);
                }
            }
        }
    });

    Ok(())
}

#[tauri::command]
pub async fn save_text_with_dialog(
    app: AppHandle,
    default_file_name: String,
    content: String,
) -> Result<(), String> {
    let dialog = app.dialog().file().set_title("Save AI History as Markdown");
    let dialog = dialog
        .add_filter("Markdown", &["md"])
        .add_filter("Text", &["txt"])
        .set_file_name(&default_file_name);

    let content_to_write = content.clone();
    dialog.save_file(move |file_path| {
        if let Some(path) = file_path {
            if let Some(path_str) = path.as_path() {
                let path_buf = path_str.to_path_buf();
                if let Some(parent) = path_buf.parent() {
                    if let Err(err) = std::fs::create_dir_all(parent) {
                        log::error!("[save_text_with_dialog] 创建目录失败: {}", err);
                        return;
                    }
                }

                if let Err(err) = std::fs::write(&path_buf, content_to_write.as_bytes()) {
                    log::error!("[save_text_with_dialog] 写入文件失败: {}", err);
                }
            }
        }
    });

    Ok(())
}

#[tauri::command]
pub async fn save_ai_sessions_json_with_dialog(
    app: AppHandle,
    default_file_name: String,
    content: String,
) -> Result<(), String> {
    let dialog = app
        .dialog()
        .file()
        .set_title("Save AI Sessions as JSON")
        .set_file_name(&default_file_name);

    let content_to_write = content.clone();
    dialog.save_file(move |file_path| {
        if let Some(path) = file_path {
            if let Some(path_str) = path.as_path() {
                let path_buf = path_str.to_path_buf();
                if let Some(parent) = path_buf.parent() {
                    if let Err(err) = std::fs::create_dir_all(parent) {
                        log::error!("[save_ai_sessions_json_with_dialog] 创建目录失败: {}", err);
                        return;
                    }
                }

                if let Err(err) = std::fs::write(&path_buf, content_to_write.as_bytes()) {
                    log::error!("[save_ai_sessions_json_with_dialog] 写入文件失败: {}", err);
                }
            }
        }
    });

    Ok(())
}
