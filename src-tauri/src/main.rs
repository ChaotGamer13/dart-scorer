// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod storage;

use chrono::Local;
use serde::Serialize;
use serde_json::Value;
use std::fs;
use std::path::PathBuf;
use std::process::Command;
use std::sync::Mutex;
use storage::{
    BackupCreateResult, BackupEntry, CompetitionRecordPayload, MatchRecordPayload, StorageInfo,
    StorageManager,
};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;

struct AppState {
    storage: Mutex<StorageManager>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct StorageChangeResult {
    ok: bool,
    cancelled: bool,
    new_path: Option<String>,
    error: Option<String>,
}

#[tauri::command]
fn load_players(state: State<'_, AppState>) -> Result<Vec<Value>, String> {
    let storage = state
        .storage
        .lock()
        .map_err(|_| "Speichersperre fehlgeschlagen.".to_string())?;
    storage.load_players()
}

#[tauri::command]
fn save_players(state: State<'_, AppState>, players: Vec<Value>) -> Result<(), String> {
    let mut storage = state
        .storage
        .lock()
        .map_err(|_| "Speichersperre fehlgeschlagen.".to_string())?;
    storage.save_players(&players)
}

#[tauri::command]
fn load_settings(state: State<'_, AppState>) -> Result<Value, String> {
    let storage = state
        .storage
        .lock()
        .map_err(|_| "Speichersperre fehlgeschlagen.".to_string())?;
    storage.load_settings()
}

#[tauri::command]
fn save_settings(state: State<'_, AppState>, settings: Value) -> Result<(), String> {
    let storage = state
        .storage
        .lock()
        .map_err(|_| "Speichersperre fehlgeschlagen.".to_string())?;
    storage.save_settings(&settings)
}

#[tauri::command]
fn get_storage_info(state: State<'_, AppState>) -> Result<StorageInfo, String> {
    let storage = state
        .storage
        .lock()
        .map_err(|_| "Speichersperre fehlgeschlagen.".to_string())?;
    Ok(storage.get_info())
}

#[tauri::command]
fn save_match(
    state: State<'_, AppState>,
    mode: String,
    played_at: String,
    winner_id: Option<i64>,
    summary_json: Value,
) -> Result<i64, String> {
    let storage = state
        .storage
        .lock()
        .map_err(|_| "Speichersperre fehlgeschlagen.".to_string())?;
    storage.save_match(&mode, &played_at, winner_id, &summary_json)
}

#[tauri::command]
fn load_matches(state: State<'_, AppState>, limit: Option<i64>) -> Result<Vec<MatchRecordPayload>, String> {
    let storage = state
        .storage
        .lock()
        .map_err(|_| "Speichersperre fehlgeschlagen.".to_string())?;
    storage.load_matches(limit.unwrap_or(100))
}

#[tauri::command]
fn save_active_match(state: State<'_, AppState>, payload: Value) -> Result<(), String> {
    let storage = state
        .storage
        .lock()
        .map_err(|_| "Speichersperre fehlgeschlagen.".to_string())?;
    storage.save_active_match(&payload)
}

#[tauri::command]
fn load_active_match(state: State<'_, AppState>) -> Result<Option<Value>, String> {
    let storage = state
        .storage
        .lock()
        .map_err(|_| "Speichersperre fehlgeschlagen.".to_string())?;
    storage.load_active_match()
}

#[tauri::command]
fn clear_active_match(state: State<'_, AppState>) -> Result<(), String> {
    let storage = state
        .storage
        .lock()
        .map_err(|_| "Speichersperre fehlgeschlagen.".to_string())?;
    storage.clear_active_match()
}

#[tauri::command]
fn save_competition(
    state: State<'_, AppState>,
    id: String,
    comp_type: String,
    title: String,
    status: String,
    created_at: String,
    updated_at: String,
    payload_json: Value,
) -> Result<(), String> {
    let storage = state
        .storage
        .lock()
        .map_err(|_| "Speichersperre fehlgeschlagen.".to_string())?;
    storage.save_competition(
        &id,
        &comp_type,
        &title,
        &status,
        &created_at,
        &updated_at,
        &payload_json,
    )
}

#[tauri::command]
fn list_competitions(state: State<'_, AppState>) -> Result<Vec<CompetitionRecordPayload>, String> {
    let storage = state
        .storage
        .lock()
        .map_err(|_| "Speichersperre fehlgeschlagen.".to_string())?;
    storage.list_competitions()
}

#[tauri::command]
fn get_competition(
    state: State<'_, AppState>,
    id: String,
) -> Result<Option<CompetitionRecordPayload>, String> {
    let storage = state
        .storage
        .lock()
        .map_err(|_| "Speichersperre fehlgeschlagen.".to_string())?;
    storage.get_competition(&id)
}

#[tauri::command]
fn delete_competition(state: State<'_, AppState>, id: String) -> Result<(), String> {
    let storage = state
        .storage
        .lock()
        .map_err(|_| "Speichersperre fehlgeschlagen.".to_string())?;
    storage.delete_competition(&id)
}

#[tauri::command]
fn list_backups(state: State<'_, AppState>) -> Result<Vec<BackupEntry>, String> {
    let storage = state
        .storage
        .lock()
        .map_err(|_| "Speichersperre fehlgeschlagen.".to_string())?;
    Ok(storage.list_backups())
}

#[tauri::command]
fn restore_backup(state: State<'_, AppState>, file_name: String) -> Result<(), String> {
    let mut storage = state
        .storage
        .lock()
        .map_err(|_| "Speichersperre fehlgeschlagen.".to_string())?;
    storage.restore_backup(&file_name)
}

#[tauri::command]
fn create_backup_now(state: State<'_, AppState>) -> Result<BackupCreateResult, String> {
    let storage = state
        .storage
        .lock()
        .map_err(|_| "Speichersperre fehlgeschlagen.".to_string())?;
    let stamp = Local::now().format("%Y-%m-%d_%H-%M-%S").to_string();
    storage.create_backup(&stamp)
}

#[tauri::command]
fn choose_storage_directory(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<StorageChangeResult, String> {
    let picked = app
        .dialog()
        .file()
        .set_title("Speicherordner für Dart Scorer Pro wählen")
        .blocking_pick_folder();

    let Some(folder_path) = picked else {
        return Ok(StorageChangeResult {
            ok: false,
            cancelled: true,
            new_path: None,
            error: None,
        });
    };

    let path_buf: PathBuf = folder_path
        .into_path()
        .map_err(|e| format!("Ungültiger Ordnerpfad: {e}"))?;

    let mut storage = state
        .storage
        .lock()
        .map_err(|_| "Speichersperre fehlgeschlagen.".to_string())?;

    match storage.switch_directory(path_buf, true) {
        Ok(new_path) => Ok(StorageChangeResult {
            ok: true,
            cancelled: false,
            new_path: Some(new_path),
            error: None,
        }),
        Err(err) => Ok(StorageChangeResult {
            ok: false,
            cancelled: false,
            new_path: None,
            error: Some(err),
        }),
    }
}

#[tauri::command]
fn reset_storage_directory(state: State<'_, AppState>) -> Result<StorageChangeResult, String> {
    let mut storage = state
        .storage
        .lock()
        .map_err(|_| "Speichersperre fehlgeschlagen.".to_string())?;

    let default_dir = storage.default_dir();
    match storage.switch_directory(default_dir, false) {
        Ok(new_path) => Ok(StorageChangeResult {
            ok: true,
            cancelled: false,
            new_path: Some(new_path),
            error: None,
        }),
        Err(err) => Ok(StorageChangeResult {
            ok: false,
            cancelled: false,
            new_path: None,
            error: Some(err),
        }),
    }
}

const MAX_EXPORT_BYTES: usize = 5 * 1024 * 1024;
const MAX_PNG_BYTES: usize = 10 * 1024 * 1024;
const MAX_SUGGESTED_NAME_LEN: usize = 100;

fn is_safe_export_name_ext(name: &str, ext: &str) -> bool {
    !name.is_empty()
        && name.len() <= MAX_SUGGESTED_NAME_LEN
        && name.to_ascii_lowercase().ends_with(ext)
        && !name.contains("..")
        && name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'_' || b == b'-')
}

fn is_safe_export_name(name: &str) -> bool {
    is_safe_export_name_ext(name, ".json")
}

fn decode_base64_strict(input: &str) -> Result<Vec<u8>, String> {
    let cleaned: Vec<u8> = input
        .bytes()
        .filter(|b| !b.is_ascii_whitespace())
        .collect();
    if cleaned.is_empty() || cleaned.len() % 4 != 0 {
        return Err("Ungültige Base64-PNG-Daten.".to_string());
    }
    let max_encoded = (MAX_PNG_BYTES / 3 + 1) * 4;
    if cleaned.len() > max_encoded {
        return Err("Die PNG-Datei ist zu groß (max. 10 MB).".to_string());
    }

    let val = |b: u8| -> Result<u8, String> {
        match b {
            b'A'..=b'Z' => Ok(b - b'A'),
            b'a'..=b'z' => Ok(b - b'a' + 26),
            b'0'..=b'9' => Ok(b - b'0' + 52),
            b'+' => Ok(62),
            b'/' => Ok(63),
            _ => Err("Ungültiges Zeichen in Base64-Daten.".to_string()),
        }
    };

    let mut out = Vec::with_capacity((cleaned.len() / 4) * 3);
    for chunk in cleaned.chunks_exact(4) {
        let a = val(chunk[0])?;
        let b = val(chunk[1])?;
        out.push((a << 2) | (b >> 4));
        if chunk[2] != b'=' {
            let c = val(chunk[2])?;
            out.push(((b & 0x0f) << 4) | (c >> 2));
            if chunk[3] != b'=' {
                let d = val(chunk[3])?;
                out.push(((c & 0x03) << 6) | d);
            }
        } else if chunk[3] != b'=' {
            return Err("Ungültiges Base64-Padding.".to_string());
        }
    }

    if out.len() > MAX_PNG_BYTES {
        return Err("Die PNG-Datei ist zu groß (max. 10 MB).".to_string());
    }
    Ok(out)
}

#[tauri::command]
fn save_png_file(
    app: AppHandle,
    default_file_name: String,
    base64_data: String,
) -> Result<Option<String>, String> {
    let raw_b64 = base64_data
        .strip_prefix("data:image/png;base64,")
        .unwrap_or(&base64_data);
    let bytes = decode_base64_strict(raw_b64)?;

    // Verify PNG magic signature before writing anything to disk
    const PNG_SIG: [u8; 8] = [0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a];
    if bytes.len() < 8 || bytes[..8] != PNG_SIG {
        return Err("Die übergebenen Daten sind keine gültige PNG-Datei.".to_string());
    }

    let safe_name = if is_safe_export_name_ext(&default_file_name, ".png") {
        default_file_name
    } else {
        "dart-scorer-export.png".to_string()
    };

    let dest = app
        .dialog()
        .file()
        .set_title("PNG speichern")
        .set_file_name(&safe_name)
        .add_filter("PNG Image", &["png"])
        .blocking_save_file();

    let Some(file_path) = dest else {
        return Ok(None);
    };

    let path = file_path
        .into_path()
        .map_err(|e| format!("Ungültiger Speicherpfad: {e}"))?;

    fs::write(&path, &bytes)
        .map_err(|e| format!("PNG-Datei konnte nicht geschrieben werden: {e}"))?;

    Ok(Some(path.to_string_lossy().to_string()))
}

#[tauri::command]
fn open_storage_directory(state: State<'_, AppState>) -> Result<(), String> {
    let dir = {
        let storage = state
            .storage
            .lock()
            .map_err(|_| "Speichersperre fehlgeschlagen.".to_string())?;
        storage.current_dir().to_path_buf()
    };

    if !dir.is_dir() {
        return Err("Der Speicherordner existiert nicht.".to_string());
    }
    let canonical_dir = fs::canonicalize(&dir)
        .map_err(|e| format!("Speicherordner konnte nicht aufgelöst werden: {e}"))?;
    if !canonical_dir.is_dir() {
        return Err("Der Speicherordner ist kein gültiges Verzeichnis.".to_string());
    }

    #[cfg(target_os = "windows")]
    let status = Command::new("explorer").arg(&canonical_dir).spawn();
    #[cfg(target_os = "macos")]
    let status = Command::new("open").arg(&canonical_dir).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let status = Command::new("xdg-open").arg(&canonical_dir).spawn();

    status
        .map(|_| ())
        .map_err(|e| format!("Ordner konnte nicht geöffnet werden: {e}"))
}

#[tauri::command]
fn export_backup(
    app: AppHandle,
    json_content: String,
    suggested_file_name: String,
) -> Result<(), String> {
    if json_content.len() > MAX_EXPORT_BYTES {
        return Err("Die Backup-Datei ist zu groß (max. 5 MB).".to_string());
    }
    let safe_name = if is_safe_export_name(&suggested_file_name) {
        suggested_file_name
    } else {
        "dart-scorer-backup.json".to_string()
    };

    let dest = app
        .dialog()
        .file()
        .set_title("Backup speichern")
        .set_file_name(&safe_name)
        .add_filter("JSON Backup", &["json"])
        .blocking_save_file();

    let Some(file_path) = dest else {
        return Err("Export abgebrochen.".to_string());
    };

    let path = file_path
        .into_path()
        .map_err(|e| format!("Ungültiger Speicherpfad: {e}"))?;

    fs::write(&path, json_content)
        .map_err(|e| format!("Backup-Datei konnte nicht geschrieben werden: {e}"))
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let tauri::WindowEvent::CloseRequested { .. } = event {
                    if let Some(sb) = window.app_handle().get_webview_window("scoreboard") {
                        let _ = sb.close();
                    }
                }
            }
        })
        .setup(|app| {
            #[cfg(desktop)]
            {
                app.handle().plugin(
                    tauri_plugin_window_state::Builder::new()
                        .with_denylist(&["scoreboard"])
                        .build(),
                )?;
                app.handle()
                    .plugin(tauri_plugin_updater::Builder::new().build())?;
                app.handle().plugin(tauri_plugin_process::init())?;
            }
            let config_dir = app
                .path()
                .app_config_dir()
                .map_err(|e| format!("App-Config-Pfad nicht verfügbar: {e}"))?;
            let manager = StorageManager::init(config_dir)?;
            app.manage(AppState {
                storage: Mutex::new(manager),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_players,
            save_players,
            load_settings,
            save_settings,
            get_storage_info,
            save_match,
            load_matches,
            save_active_match,
            load_active_match,
            clear_active_match,
            save_competition,
            list_competitions,
            get_competition,
            delete_competition,
            list_backups,
            restore_backup,
            create_backup_now,
            choose_storage_directory,
            reset_storage_directory,
            open_storage_directory,
            export_backup,
            save_png_file,
        ])
        .run(tauri::generate_context!())
        .expect("Fehler beim Starten von Dart Scorer Pro");
}
