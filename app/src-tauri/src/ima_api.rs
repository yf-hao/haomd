use crate::cloud_settings::{CloudProviderCfg, CloudSettingsCfg};
use crate::{err_payload, new_trace_id, ok, ErrorCode, ResultPayload};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use tauri::AppHandle;
use tokio::fs;

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ImaNoteSummary {
    #[serde(alias = "note_id")]
    pub note_id: String,
    pub title: String,
    #[serde(default)]
    pub summary: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ImaNotePage {
    pub notes: Vec<ImaNoteSummary>,
    pub next_cursor: Option<String>,
    pub is_end: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ImaNoteContent {
    pub content: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ImaKnowledgeBase {
    #[serde(alias = "kb_id", alias = "id")]
    pub kb_id: String,
    #[serde(alias = "kb_name", alias = "name")]
    pub kb_name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default, alias = "base_type")]
    pub base_type: String,
    #[serde(default, alias = "role_type")]
    pub role_type: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ImaKnowledgeEntry {
    #[serde(alias = "media_id")]
    pub media_id: String,
    pub title: String,
    #[serde(default, alias = "media_type")]
    pub media_type: i32,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ImaKnowledgeFolder {
    #[serde(alias = "folder_id", alias = "id")]
    pub folder_id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default, alias = "parent_folder_id")]
    pub parent_folder_id: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ImaKnowledgePage {
    pub knowledge_bases: Vec<ImaKnowledgeBase>,
    pub entries: Vec<ImaKnowledgeEntry>,
    pub folders: Vec<ImaKnowledgeFolder>,
    pub current_path: Vec<ImaKnowledgeFolder>,
    pub next_cursor: Option<String>,
    pub is_end: bool,
}

fn provider_from_settings(settings: CloudSettingsCfg) -> Result<CloudProviderCfg, String> {
    let provider = settings
        .providers
        .into_iter()
        .find(|p| p.id == "ima")
        .ok_or_else(|| "请先在设置 → 云端配置 IMA".to_string())?;
    if !provider.enabled {
        return Err("请先在设置 → 云端启用 IMA".to_string());
    }
    if provider.client_id.trim().is_empty() || provider.api_key.trim().is_empty() {
        return Err("请先在设置 → 云端填写 IMA Client ID 和 API Key".to_string());
    }
    Ok(provider)
}

async fn load_provider(app: &AppHandle) -> Result<CloudProviderCfg, String> {
    let path = crate::haomd_paths::haomd_config_file(app, "cloud_settings.json")
        .map_err(|err| format!("读取云端配置路径失败: {err}"))?;
    let bytes = fs::read(path)
        .await
        .map_err(|err| format!("读取云端配置失败: {err}"))?;
    let settings: CloudSettingsCfg =
        serde_json::from_slice(&bytes).map_err(|err| format!("解析云端配置失败: {err}"))?;
    provider_from_settings(settings)
}

async fn ima_request(app: &AppHandle, api_path: &str, body: Value) -> Result<Value, String> {
    let provider = load_provider(app).await?;
    let client = reqwest::Client::builder()
        .connect_timeout(std::time::Duration::from_secs(10))
        .timeout(std::time::Duration::from_secs(20))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|err| format!("创建网络请求失败: {err}"))?;
    let response = client
        .post(format!("https://ima.qq.com/{api_path}"))
        .header("ima-openapi-clientid", provider.client_id.trim())
        .header("ima-openapi-apikey", provider.api_key.trim())
        .json(&body)
        .send()
        .await
        .map_err(|_| "连接 IMA 失败，请检查网络或凭证".to_string())?;
    let status = response.status();
    let bytes = response
        .bytes()
        .await
        .map_err(|_| "读取 IMA 响应失败".to_string())?;
    if !status.is_success() {
        return Err(format!("IMA 请求失败（HTTP {status}）"));
    }
    let parsed: Value =
        serde_json::from_slice(&bytes).map_err(|_| "IMA 返回了无法解析的响应".to_string())?;
    let code = ["code", "retcode"].iter().find_map(|key| {
        parsed.get(*key).and_then(|value| {
            value
                .as_i64()
                .or_else(|| value.as_str().and_then(|v| v.parse().ok()))
        })
    });
    if code != Some(0) {
        let message = parsed
            .get("msg")
            .and_then(Value::as_str)
            .or_else(|| parsed.get("errmsg").and_then(Value::as_str))
            .unwrap_or("服务返回错误");
        return Err(format!("IMA：{message}"));
    }
    Ok(parsed.get("data").cloned().unwrap_or(Value::Null))
}

fn api_error<T>(message: String, trace: String) -> ResultPayload<T> {
    err_payload(ErrorCode::UNKNOWN, message, trace)
}

fn value_as_string(value: Option<&Value>) -> String {
    match value {
        Some(Value::String(value)) => value.clone(),
        Some(Value::Number(value)) => value.to_string(),
        Some(Value::Bool(value)) => value.to_string(),
        _ => String::new(),
    }
}

fn first_string_field(value: &Value, keys: &[&str]) -> String {
    keys.iter()
        .find_map(|key| value.get(*key))
        .map(|value| value_as_string(Some(value)))
        .unwrap_or_default()
}

#[tauri::command]
pub async fn ima_list_notes(app: AppHandle, cursor: Option<String>) -> ResultPayload<ImaNotePage> {
    let trace = new_trace_id();
    let body =
        json!({"folder_id":"", "sort_type":0, "cursor":cursor.unwrap_or_default(), "limit":20});
    let data = match ima_request(&app, "openapi/note/v1/list_note", body).await {
        Ok(data) => data,
        Err(err) => return api_error(err, trace),
    };
    let Some(note_values) = data.get("note_book_list").and_then(Value::as_array) else {
        return api_error("IMA 响应中缺少笔记列表".to_string(), trace);
    };
    let notes = match note_values
        .iter()
        .cloned()
        .map(serde_json::from_value)
        .collect::<Result<Vec<ImaNoteSummary>, _>>()
    {
        Ok(notes) => notes,
        Err(_) => return api_error("IMA 返回的笔记列表格式无法识别".to_string(), trace),
    };
    ok(
        ImaNotePage {
            notes,
            next_cursor: data
                .get("next_cursor")
                .and_then(Value::as_str)
                .map(str::to_string),
            is_end: data.get("is_end").and_then(Value::as_bool).unwrap_or(true),
        },
        trace,
    )
}

#[tauri::command]
pub async fn ima_get_note_content(
    app: AppHandle,
    note_id: String,
) -> ResultPayload<ImaNoteContent> {
    let trace = new_trace_id();
    if note_id.trim().is_empty() {
        return api_error("缺少笔记 ID".to_string(), trace);
    }
    let content = match export_note_markdown(&app, &note_id).await {
        Ok(content) => content,
        Err(err) => return api_error(err, trace),
    };
    ok(ImaNoteContent { content }, trace)
}

async fn export_note_markdown(app: &AppHandle, note_id: &str) -> Result<String, String> {
    let data = ima_request(
        app,
        "openapi/note/v1/export_note",
        json!({"note_id":note_id, "target_content_format":1}),
    )
    .await?;
    let content_url = data
        .get("content_url")
        .and_then(Value::as_str)
        .ok_or_else(|| "IMA 导出笔记时没有返回正文下载地址".to_string())?;
    let url = url::Url::parse(content_url).map_err(|_| "IMA 正文下载地址无效".to_string())?;
    let host = url.host_str().unwrap_or_default().to_ascii_lowercase();
    if url.scheme() != "https" || !(host == "ima.qq.com" || host.ends_with(".myqcloud.com")) {
        return Err("IMA 正文下载地址不受支持".to_string());
    }
    let client = reqwest::Client::builder()
        .connect_timeout(std::time::Duration::from_secs(10))
        .timeout(std::time::Duration::from_secs(30))
        .redirect(reqwest::redirect::Policy::limited(5))
        .build()
        .map_err(|err| format!("创建笔记下载请求失败: {err}"))?;
    let response = client
        .get(url)
        .send()
        .await
        .map_err(|_| "下载 IMA 笔记正文失败".to_string())?;
    if !response.status().is_success() {
        return Err(format!(
            "下载 IMA 笔记正文失败（HTTP {}）",
            response.status()
        ));
    }
    if response
        .content_length()
        .is_some_and(|size| size > 10 * 1024 * 1024)
    {
        return Err("IMA 笔记正文超过 10 MB".to_string());
    }
    let bytes = response
        .bytes()
        .await
        .map_err(|_| "读取 IMA 笔记正文失败".to_string())?;
    if bytes.len() > 10 * 1024 * 1024 {
        return Err("IMA 笔记正文超过 10 MB".to_string());
    }
    let markdown = String::from_utf8(bytes.to_vec())
        .map_err(|_| "IMA 导出的正文不是有效 UTF-8".to_string())?;
    Ok(cache_ima_images(app, markdown).await)
}

async fn cache_ima_images(app: &AppHandle, markdown: String) -> String {
    let image_regex =
        match regex::Regex::new(r#"https://notebook\.ima\.myqcloud\.com/[^\s\)\]>\"']+"#) {
            Ok(regex) => regex,
            Err(_) => return markdown,
        };
    let urls = image_regex
        .find_iter(&markdown)
        .map(|m| m.as_str().replace("\\&", "&"))
        .collect::<std::collections::BTreeSet<_>>();
    log::info!(
        "[ima-images] export markdown contains {} unique image URL(s)",
        urls.len()
    );
    let mut rewritten = markdown;
    for source_url in urls {
        let parsed = match url::Url::parse(&source_url) {
            Ok(url) => url,
            Err(err) => {
                log::warn!("[ima-images] invalid image URL in export markdown: {err}");
                continue;
            }
        };
        let image_path = parsed.path().to_string();
        let mut hasher = Sha256::new();
        hasher.update(parsed.path().as_bytes());
        let key = format!("{:x}", hasher.finalize());
        let client = match reqwest::Client::builder()
            .connect_timeout(std::time::Duration::from_secs(10))
            .timeout(std::time::Duration::from_secs(20))
            .redirect(reqwest::redirect::Policy::none())
            .build()
        {
            Ok(client) => client,
            Err(_) => continue,
        };
        let response = match client.get(&source_url).send().await {
            Ok(response) if response.status().is_success() => response,
            Ok(response) => {
                let status = response.status();
                let detail = response.text().await.unwrap_or_default();
                log::warn!(
                    "[ima-images] download failed: path={image_path}, http={status}, response={}",
                    detail.chars().take(160).collect::<String>()
                );
                continue;
            }
            Err(err) => {
                log::warn!("[ima-images] request failed: path={image_path}, error={err}");
                continue;
            }
        };
        if response
            .content_length()
            .is_some_and(|length| length > 8 * 1024 * 1024)
        {
            continue;
        }
        let mime = response
            .headers()
            .get(reqwest::header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("")
            .split(';')
            .next()
            .unwrap_or("")
            .trim()
            .to_ascii_lowercase();
        if !mime.starts_with("image/") {
            log::warn!(
                "[ima-images] unexpected content type: path={image_path}, content_type={mime}"
            );
            continue;
        }
        let extension = match mime.as_str() {
            "image/jpeg" => "jpg",
            "image/png" => "png",
            "image/gif" => "gif",
            "image/webp" => "webp",
            "image/svg+xml" => "svg",
            "image/avif" => "avif",
            _ => "bin",
        };
        let bytes = match response.bytes().await {
            Ok(bytes) if bytes.len() <= 8 * 1024 * 1024 => bytes,
            Ok(bytes) => {
                log::warn!(
                    "[ima-images] image exceeds 8 MB: path={image_path}, bytes={}",
                    bytes.len()
                );
                continue;
            }
            Err(err) => {
                log::warn!("[ima-images] failed to read image: path={image_path}, error={err}");
                continue;
            }
        };
        let directory = match crate::haomd_paths::haomd_config_subdir(app, "ima-image-cache") {
            Ok(path) => path,
            Err(err) => {
                log::warn!("[ima-images] failed to open cache directory: {err}");
                continue;
            }
        };
        let destination = directory.join(format!("{key}.{extension}"));
        if !destination.exists() && fs::write(&destination, &bytes).await.is_err() {
            log::warn!("[ima-images] failed to write cache file: path={image_path}, cache_key={key}.{extension}");
            continue;
        }
        log::info!(
            "[ima-images] cached image: path={image_path}, cache_key={key}.{extension}, bytes={}",
            bytes.len()
        );
        let marker = format!("ima-cache://{key}.{extension}");
        rewritten = rewritten
            .replace(&source_url, &marker)
            .replace(&source_url.replace('&', "\\&"), &marker);
    }
    rewritten
}

#[tauri::command]
pub async fn ima_load_cached_image(app: AppHandle, cache_key: String) -> ResultPayload<String> {
    let trace = new_trace_id();
    let Some((hash, extension)) = cache_key.split_once('.') else {
        return api_error("IMA 缓存图片标识无效".to_string(), trace);
    };
    if hash.len() != 64
        || !hash.bytes().all(|byte| byte.is_ascii_hexdigit())
        || !matches!(
            extension,
            "jpg" | "png" | "gif" | "webp" | "svg" | "avif" | "bin"
        )
    {
        return api_error("IMA 缓存图片标识无效".to_string(), trace);
    }
    let directory = match crate::haomd_paths::haomd_config_subdir(&app, "ima-image-cache") {
        Ok(path) => path,
        Err(err) => return api_error(format!("打开 IMA 图片缓存失败: {err}"), trace),
    };
    let path = directory.join(format!("{hash}.{extension}"));
    let bytes = match fs::read(path).await {
        Ok(bytes) => bytes,
        Err(_) => return api_error("IMA 本地图片缓存不存在".to_string(), trace),
    };
    if bytes.len() > 8 * 1024 * 1024 {
        return api_error("IMA 缓存图片超过 8 MB".to_string(), trace);
    }
    let mime = match extension {
        "jpg" => "image/jpeg",
        "png" => "image/png",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        "avif" => "image/avif",
        _ => "application/octet-stream",
    };
    ok(
        format!("data:{mime};base64,{}", base64::encode(bytes)),
        trace,
    )
}

#[tauri::command]
pub async fn ima_fetch_image(
    app: AppHandle,
    source_url: String,
    note_id: Option<String>,
) -> ResultPayload<String> {
    let trace = new_trace_id();
    let parsed_url = match url::Url::parse(source_url.trim()) {
        Ok(url) => url,
        Err(_) => return api_error("IMA 图片地址无效".to_string(), trace),
    };
    let Some(host) = parsed_url.host_str() else {
        return api_error("IMA 图片地址无效".to_string(), trace);
    };
    let host = host.to_ascii_lowercase();
    let is_ima_host = host == "ima.qq.com";
    let is_trusted_media_host = is_ima_host
        || host.ends_with(".myqcloud.com")
        || host.ends_with(".qpic.cn")
        || host.ends_with(".gtimg.cn")
        || host.ends_with(".qlogo.cn");
    if parsed_url.scheme() != "https" || !is_trusted_media_host {
        return api_error(
            "为了保护隐私，HaoMD 只代读 IMA 和腾讯云图片地址".to_string(),
            trace,
        );
    }

    let request = reqwest::Client::builder()
        .connect_timeout(std::time::Duration::from_secs(10))
        .timeout(std::time::Duration::from_secs(20))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|err| {
            err_payload(
                ErrorCode::UNKNOWN,
                format!("创建图片请求失败: {err}"),
                trace.clone(),
            )
        });
    let client = match request {
        Ok(client) => client,
        Err(err) => return err,
    };
    let mut image_request = client.get(parsed_url.clone());
    if is_ima_host {
        let provider = match load_provider(&app).await {
            Ok(provider) => provider,
            Err(err) => return api_error(err, trace),
        };
        image_request = image_request
            .header("ima-openapi-clientid", provider.client_id.trim())
            .header("ima-openapi-apikey", provider.api_key.trim());
    }
    let mut response = match image_request.send().await {
        Ok(response) => response,
        Err(_) => {
            return api_error(
                "IMA 图片下载失败，请在 IMA 客户端查看原图".to_string(),
                trace,
            )
        }
    };
    // IMA embeds short-lived signed image URLs in note JSON. Refresh the note once
    // after an expired URL, then retry the URL with the same media path.
    if !response.status().is_success() {
        if let Some(mut note_id) = note_id.filter(|id| !id.trim().is_empty()) {
            if note_id.starts_with("note_") {
                let media_info = match ima_request(
                    &app,
                    "openapi/wiki/v1/get_media_info",
                    json!({"media_id":note_id}),
                )
                .await
                {
                    Ok(data) => data,
                    Err(err) => return api_error(err, trace),
                };
                note_id = media_info
                    .get("notebook_ext_info")
                    .and_then(|info| info.get("notebook_id"))
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string();
            }
            if note_id.is_empty() {
                return api_error("无法获取 IMA 笔记 ID，无法刷新图片地址".to_string(), trace);
            }
            let note_data = match ima_request(
                &app,
                "openapi/note/v1/get_doc_content",
                json!({"note_id":note_id, "target_content_format":2}),
            )
            .await
            {
                Ok(data) => data,
                Err(err) => return api_error(err, trace),
            };
            let content = note_data
                .get("content")
                .and_then(Value::as_str)
                .unwrap_or_default();
            let mut fresh_url = None;
            if let Ok(document) = serde_json::from_str::<Value>(content) {
                collect_matching_image_url(&document, parsed_url.path(), &mut fresh_url);
            }
            if let Some(fresh_url) = fresh_url {
                let fresh_parsed = match url::Url::parse(&fresh_url) {
                    Ok(url) if url.scheme() == "https" => url,
                    _ => return api_error("IMA 未返回有效的图片刷新地址".to_string(), trace),
                };
                let fresh_host = fresh_parsed
                    .host_str()
                    .unwrap_or_default()
                    .to_ascii_lowercase();
                if !(fresh_host == "ima.qq.com"
                    || fresh_host.ends_with(".myqcloud.com")
                    || fresh_host.ends_with(".qpic.cn")
                    || fresh_host.ends_with(".gtimg.cn")
                    || fresh_host.ends_with(".qlogo.cn"))
                {
                    return api_error("IMA 图片刷新地址不受支持".to_string(), trace);
                }
                response = match client.get(fresh_parsed).send().await {
                    Ok(response) => response,
                    Err(_) => return api_error("IMA 刷新后的图片下载失败".to_string(), trace),
                };
            }
        }
    }
    if !response.status().is_success() {
        return api_error(
            format!("IMA 图片请求失败（HTTP {}）", response.status()),
            trace,
        );
    }
    if response
        .content_length()
        .is_some_and(|length| length > 8 * 1024 * 1024)
    {
        return api_error("IMA 图片超过 8 MB，暂不支持在编辑区预览".to_string(), trace);
    }
    let mime = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .unwrap_or("")
        .split(';')
        .next()
        .unwrap_or("")
        .trim()
        .to_ascii_lowercase();
    if !mime.starts_with("image/") {
        return api_error("IMA 返回的内容不是图片".to_string(), trace);
    }
    let bytes = match response.bytes().await {
        Ok(bytes) if bytes.len() <= 8 * 1024 * 1024 => bytes,
        Ok(_) => return api_error("IMA 图片超过 8 MB，暂不支持在编辑区预览".to_string(), trace),
        Err(_) => return api_error("读取 IMA 图片失败".to_string(), trace),
    };
    let data_url = format!("data:{mime};base64,{}", base64::encode(bytes));
    ok(data_url, trace)
}

fn collect_matching_image_url(value: &Value, old_path: &str, found: &mut Option<String>) {
    if found.is_some() {
        return;
    }
    match value {
        Value::String(text) => {
            if let Ok(candidate) = url::Url::parse(text) {
                if candidate.scheme() == "https" && candidate.path() == old_path {
                    *found = Some(text.clone());
                }
            }
        }
        Value::Array(items) => {
            for item in items {
                collect_matching_image_url(item, old_path, found);
            }
        }
        Value::Object(items) => {
            for item in items.values() {
                collect_matching_image_url(item, old_path, found);
            }
        }
        _ => {}
    }
}

#[tauri::command]
pub async fn ima_create_note(
    app: AppHandle,
    title: String,
    content: String,
) -> ResultPayload<String> {
    let trace = new_trace_id();
    let title = title.trim();
    if title.is_empty() {
        return api_error("标题不能为空".to_string(), trace);
    }
    if title.len() > 500 || content.len() > 1_000_000 {
        return api_error("标题或正文超过允许长度".to_string(), trace);
    }
    let markdown = if content.trim().is_empty() {
        format!("# {title}")
    } else {
        format!("# {title}\n\n{}", content.trim())
    };
    let data = match ima_request(
        &app,
        "openapi/note/v1/import_doc",
        json!({"content_format":1, "content":markdown}),
    )
    .await
    {
        Ok(data) => data,
        Err(err) => return api_error(err, trace),
    };
    let note_id = data
        .get("note_id")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    if note_id.is_empty() {
        return api_error("IMA 未返回新笔记 ID".to_string(), trace);
    }
    ok(note_id, trace)
}

#[tauri::command]
pub async fn ima_list_knowledge_bases(
    app: AppHandle,
    cursor: Option<String>,
) -> ResultPayload<ImaKnowledgePage> {
    let trace = new_trace_id();
    let data = match ima_request(
        &app,
        "openapi/wiki/v1/search_knowledge_base",
        json!({"query":"", "cursor":cursor.unwrap_or_default(), "limit":20}),
    )
    .await
    {
        Ok(data) => data,
        Err(err) => return api_error(err, trace),
    };
    let Some(values) = data.get("info_list").and_then(Value::as_array) else {
        return api_error("IMA 响应中缺少知识库列表".to_string(), trace);
    };
    let knowledge_bases = values
        .iter()
        .map(|value| ImaKnowledgeBase {
            kb_id: first_string_field(value, &["kb_id", "kbId", "id"]),
            kb_name: first_string_field(value, &["kb_name", "kbName", "name"]),
            description: first_string_field(value, &["description", "desc"]),
            base_type: first_string_field(
                value,
                &[
                    "base_type",
                    "baseType",
                    "knowledge_base_type",
                    "knowledgeBaseType",
                    "type",
                ],
            ),
            role_type: first_string_field(value, &["role_type", "roleType", "role"]),
        })
        .collect::<Vec<_>>();
    if knowledge_bases
        .iter()
        .any(|base| base.kb_id.trim().is_empty())
    {
        return api_error("IMA 返回的知识库列表格式无法识别".to_string(), trace);
    }
    ok(
        ImaKnowledgePage {
            knowledge_bases,
            entries: Vec::new(),
            folders: Vec::new(),
            current_path: Vec::new(),
            next_cursor: data
                .get("next_cursor")
                .and_then(Value::as_str)
                .map(str::to_string),
            is_end: data.get("is_end").and_then(Value::as_bool).unwrap_or(true),
        },
        trace,
    )
}

#[tauri::command]
pub async fn ima_list_knowledge(
    app: AppHandle,
    knowledge_base_id: String,
    folder_id: Option<String>,
    cursor: Option<String>,
) -> ResultPayload<ImaKnowledgePage> {
    let trace = new_trace_id();
    if knowledge_base_id.trim().is_empty() {
        return api_error("缺少知识库 ID".to_string(), trace);
    }
    let mut body = json!({
        "knowledge_base_id": knowledge_base_id,
        "cursor": cursor.unwrap_or_default(),
        "limit": 50,
    });
    if let Some(folder_id) = folder_id.filter(|id| !id.trim().is_empty()) {
        body["folder_id"] = Value::String(folder_id);
    }
    let data = match ima_request(&app, "openapi/wiki/v1/get_knowledge_list", body).await {
        Ok(data) => data,
        Err(err) => return api_error(err, trace),
    };
    let Some(values) = data.get("knowledge_list").and_then(Value::as_array) else {
        return api_error("IMA 响应中缺少知识库内容列表".to_string(), trace);
    };
    let mut entries = Vec::new();
    let mut folders = Vec::new();
    for item in values {
        let is_folder = item.get("folder_id").is_some()
            || item.get("media_type").and_then(Value::as_i64) == Some(99);
        if is_folder {
            let folder = if item.get("folder_id").is_some() {
                serde_json::from_value(item.clone())
            } else {
                serde_json::from_value(json!({
                    "folder_id": item.get("media_id").cloned().unwrap_or(Value::Null),
                    "name": item.get("title").cloned().unwrap_or(Value::Null),
                    "parent_folder_id": item.get("parent_folder_id").cloned().unwrap_or(Value::Null),
                }))
            };
            match folder {
                Ok(folder) => folders.push(folder),
                Err(_) => return api_error("IMA 返回的文件夹格式无法识别".to_string(), trace),
            }
        } else {
            match serde_json::from_value(item.clone()) {
                Ok(entry) => entries.push(entry),
                Err(_) => return api_error("IMA 返回的文档列表格式无法识别".to_string(), trace),
            }
        }
    }
    folders.extend(
        ["folder_list", "folder_infos", "folder_info_list"]
            .iter()
            .find_map(|key| data.get(*key).and_then(Value::as_array))
            .cloned()
            .unwrap_or_default()
            .into_iter()
            .filter_map(|folder| serde_json::from_value(folder).ok())
            .collect::<Vec<ImaKnowledgeFolder>>(),
    );
    let current_path = data
        .get("current_path")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .filter_map(|folder| serde_json::from_value(folder).ok())
        .collect();
    ok(
        ImaKnowledgePage {
            knowledge_bases: Vec::new(),
            entries,
            folders,
            current_path,
            next_cursor: data
                .get("next_cursor")
                .and_then(Value::as_str)
                .map(str::to_string),
            is_end: data.get("is_end").and_then(Value::as_bool).unwrap_or(true),
        },
        trace,
    )
}

#[tauri::command]
pub async fn ima_get_knowledge_preview(
    app: AppHandle,
    media_id: String,
) -> ResultPayload<ImaNoteContent> {
    let trace = new_trace_id();
    if media_id.trim().is_empty() {
        return api_error("缺少文档 ID".to_string(), trace);
    }
    let data = match ima_request(
        &app,
        "openapi/wiki/v1/get_media_info",
        json!({"media_id":media_id}),
    )
    .await
    {
        Ok(data) => data,
        Err(err) => return api_error(err, trace),
    };
    let media_type = data
        .get("media_type")
        .and_then(Value::as_i64)
        .unwrap_or_default();
    if media_type != 11 {
        return api_error(
            "此类知识库文档暂不支持在 HaoMD 中预览，请在 IMA 客户端打开。".to_string(),
            trace,
        );
    }
    let note_id = data
        .get("notebook_ext_info")
        .and_then(|info| info.get("notebook_id"))
        .and_then(Value::as_str)
        .unwrap_or_default();
    if note_id.is_empty() {
        return api_error("IMA 未返回笔记内容 ID".to_string(), trace);
    }
    let content = match export_note_markdown(&app, note_id).await {
        Ok(content) => content,
        Err(err) => return api_error(err, trace),
    };
    ok(ImaNoteContent { content }, trace)
}
