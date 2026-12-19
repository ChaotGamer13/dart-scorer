use chrono::{Local, Utc};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::fs;
use std::path::{Path, PathBuf};

const DB_FILENAME: &str = "dart-scorer.db";
const CONFIG_FILENAME: &str = "storage-location.json";
const DEFAULT_FOLDER_NAME: &str = "DartScorerPro";
const BACKUPS_SUBDIR: &str = "backups";
const MAX_BACKUPS: usize = 10;

#[derive(Debug, Serialize, Deserialize)]
struct LocationConfig {
    custom_dir: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageInfo {
    pub current_path: String,
    pub default_path: String,
    pub db_file_path: String,
    pub is_custom_path: bool,
    pub backup_count: usize,
    pub last_backup_at: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupCreateResult {
    pub ok: bool,
    pub file_name: Option<String>,
    pub error: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupEntry {
    pub file_name: String,
    pub size_bytes: u64,
    pub modified_at: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MatchRecordPayload {
    pub id: Option<i64>,
    pub mode: String,
    pub played_at: String,
    pub winner_id: Option<i64>,
    pub summary_json: Value,
}

pub struct StorageManager {
    config_file: PathBuf,
    default_dir: PathBuf,
    current_dir: PathBuf,
    conn: Connection,
}

impl StorageManager {
    pub fn init(app_config_dir: PathBuf) -> Result<Self, String> {
        fs::create_dir_all(&app_config_dir)
            .map_err(|e| format!("Konfigurationsordner konnte nicht erstellt werden: {e}"))?;

        let config_file = app_config_dir.join(CONFIG_FILENAME);
        let default_dir = resolve_default_dir();
        let configured_dir = read_location_config(&config_file)
            .and_then(|c| c.custom_dir)
            .map(PathBuf::from)
            .filter(|p| p.is_absolute());

        let current_dir = match configured_dir {
            Some(dir) if fs::create_dir_all(&dir).is_ok() => dir,
            _ => {
                fs::create_dir_all(&default_dir)
                    .map_err(|e| format!("Speicherordner konnte nicht erstellt werden: {e}"))?;
                default_dir.clone()
            }
        };

        let conn = open_and_migrate_db(&current_dir.join(DB_FILENAME))?;
        let manager = Self {
            config_file,
            default_dir,
            current_dir,
            conn,
        };

        // Best-effort automatic backup once per day on startup
        let _ = manager.ensure_daily_backup();

        Ok(manager)
    }

    pub fn current_dir(&self) -> &Path {
        &self.current_dir
    }

    pub fn db_path(&self) -> PathBuf {
        self.current_dir.join(DB_FILENAME)
    }

    pub fn load_players(&self) -> Result<Vec<Value>, String> {
        let mut stmt = self
            .conn
            .prepare("SELECT data_json FROM players ORDER BY rowid ASC")
            .map_err(|e| format!("Spieler konnten nicht gelesen werden: {e}"))?;

        let rows = stmt
            .query_map([], |row| row.get::<_, String>(0))
            .map_err(|e| format!("Spielerabfrage fehlgeschlagen: {e}"))?;

        let mut players = Vec::new();
        for row in rows {
            let json_str = row.map_err(|e| format!("Datensatz konnte nicht gelesen werden: {e}"))?;
            if let Ok(val) = serde_json::from_str::<Value>(&json_str) {
                players.push(val);
            }
        }
        Ok(players)
    }

    pub fn save_players(&mut self, players: &[Value]) -> Result<(), String> {
        let tx = self
            .conn
            .transaction()
            .map_err(|e| format!("Transaktion konnte nicht gestartet werden: {e}"))?;

        tx.execute("DELETE FROM players", [])
            .map_err(|e| format!("Spielertabelle konnte nicht aktualisiert werden: {e}"))?;

        let now = Utc::now().to_rfc3339();
        {
            let mut stmt = tx
                .prepare(
                    "INSERT INTO players (id, name, data_json, updated_at) VALUES (?1, ?2, ?3, ?4)",
                )
                .map_err(|e| format!("SQL-Statement fehlgeschlagen: {e}"))?;

            for player in players {
                let id = player
                    .get("id")
                    .and_then(|v| v.as_i64())
                    .ok_or_else(|| "Spielerprofil hat keine gültige ID.".to_string())?;
                let name = player
                    .get("name")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                let data_json = serde_json::to_string(player)
                    .map_err(|e| format!("Serialisierung fehlgeschlagen: {e}"))?;
                stmt.execute(params![id, name, data_json, &now])
                    .map_err(|e| format!("Spieler konnte nicht gespeichert werden: {e}"))?;
            }
        }

        tx.commit()
            .map_err(|e| format!("Transaktion konnte nicht abgeschlossen werden: {e}"))?;
        Ok(())
    }

    pub fn load_settings(&self) -> Result<Value, String> {
        let res: Result<String, rusqlite::Error> = self.conn.query_row(
            "SELECT value_json FROM settings WHERE key = 'app'",
            [],
            |row| row.get(0),
        );
        match res {
            Ok(json_str) => serde_json::from_str::<Value>(&json_str)
                .map_err(|e| format!("Einstellungen sind beschädigt: {e}")),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(Value::Object(serde_json::Map::new())),
            Err(e) => Err(format!("Einstellungen konnten nicht geladen werden: {e}")),
        }
    }

    pub fn save_settings(&self, settings: &Value) -> Result<(), String> {
        let json_str = serde_json::to_string(settings)
            .map_err(|e| format!("Einstellungen konnten nicht serialisiert werden: {e}"))?;
        let now = Utc::now().to_rfc3339();
        self.conn
            .execute(
                "INSERT INTO settings (key, value_json, updated_at) VALUES ('app', ?1, ?2)
                 ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at",
                params![json_str, now],
            )
            .map_err(|e| format!("Einstellungen konnten nicht gespeichert werden: {e}"))?;
        Ok(())
    }

    pub fn save_match(
        &self,
        mode: &str,
        played_at: &str,
        winner_id: Option<i64>,
        summary_json: &Value,
    ) -> Result<i64, String> {
        let json_str = serde_json::to_string(summary_json)
            .map_err(|e| format!("Match-Zusammenfassung konnte nicht serialisiert werden: {e}"))?;
        self.conn
            .execute(
                "INSERT INTO matches (mode, played_at, winner_id, summary_json) VALUES (?1, ?2, ?3, ?4)",
                params![mode, played_at, winner_id, json_str],
            )
            .map_err(|e| format!("Match konnte nicht gespeichert werden: {e}"))?;
        Ok(self.conn.last_insert_rowid())
    }

    pub fn load_matches(&self, limit: i64) -> Result<Vec<MatchRecordPayload>, String> {
        let safe_limit = limit.clamp(1, 500);
        let mut stmt = self
            .conn
            .prepare(
                "SELECT id, mode, played_at, winner_id, summary_json FROM matches ORDER BY id DESC LIMIT ?1",
            )
            .map_err(|e| format!("Matches konnten nicht gelesen werden: {e}"))?;

        let rows = stmt
            .query_map(params![safe_limit], |row| {
                let id: i64 = row.get(0)?;
                let mode: String = row.get(1)?;
                let played_at: String = row.get(2)?;
                let winner_id: Option<i64> = row.get(3)?;
                let summary_str: String = row.get(4)?;
                Ok((id, mode, played_at, winner_id, summary_str))
            })
            .map_err(|e| format!("Match-Abfrage fehlgeschlagen: {e}"))?;

        let mut list = Vec::new();
        for row in rows {
            let (id, mode, played_at, winner_id, summary_str) =
                row.map_err(|e| format!("Match-Datensatz konnte nicht gelesen werden: {e}"))?;
            if let Ok(summary_json) = serde_json::from_str::<Value>(&summary_str) {
                list.push(MatchRecordPayload {
                    id: Some(id),
                    mode,
                    played_at,
                    winner_id,
                    summary_json,
                });
            }
        }
        Ok(list)
    }

    pub fn save_active_match(&self, payload: &Value) -> Result<(), String> {
        let json_str = serde_json::to_string(payload)
            .map_err(|e| format!("Laufendes Match konnte nicht serialisiert werden: {e}"))?;
        let now = Utc::now().to_rfc3339();
        self.conn
            .execute(
                "INSERT INTO settings (key, value_json, updated_at) VALUES ('active_match', ?1, ?2)
                 ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at",
                params![json_str, now],
            )
            .map_err(|e| format!("Laufendes Match konnte nicht gespeichert werden: {e}"))?;
        Ok(())
    }

    pub fn load_active_match(&self) -> Result<Option<Value>, String> {
        let res: Result<String, rusqlite::Error> = self.conn.query_row(
            "SELECT value_json FROM settings WHERE key = 'active_match'",
            [],
            |row| row.get(0),
        );
        match res {
            Ok(json_str) => serde_json::from_str::<Value>(&json_str)
                .map(Some)
                .map_err(|e| format!("Gespeichertes Match ist beschädigt: {e}")),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(format!("Laufendes Match konnte nicht geladen werden: {e}")),
        }
    }

    pub fn clear_active_match(&self) -> Result<(), String> {
        self.conn
            .execute("DELETE FROM settings WHERE key = 'active_match'", [])
            .map_err(|e| format!("Laufendes Match konnte nicht gelöscht werden: {e}"))?;
        Ok(())
    }

    pub fn list_backups(&self) -> Vec<BackupEntry> {
        let mut files = list_backup_files(&self.current_dir);
        files.reverse(); // newest first
        files
            .into_iter()
            .filter_map(|path| {
                let file_name = path.file_name()?.to_str()?.to_string();
                let meta = fs::metadata(&path).ok()?;
                let modified_at = meta.modified().ok().map(|m| {
                    let dt: chrono::DateTime<Utc> = m.into();
                    dt.to_rfc3339()
                });
                Some(BackupEntry {
                    file_name,
                    size_bytes: meta.len(),
                    modified_at,
                })
            })
            .collect()
    }

    pub fn restore_backup(&mut self, file_name: &str) -> Result<(), String> {
        // Strict validation: single basename ending in .db (blocks path traversal)
        if file_name.is_empty()
            || file_name.contains('/')
            || file_name.contains('\\')
            || file_name.contains("..")
            || !file_name.to_ascii_lowercase().ends_with(".db")
        {
            return Err("Ungültiger Backup-Dateiname.".to_string());
        }

        let backup_path = self.current_dir.join(BACKUPS_SUBDIR).join(file_name);
        if !backup_path.is_file() {
            return Err("Die ausgewählte Backup-Datei wurde nicht gefunden.".to_string());
        }

        // Verify the backup can be opened as SQLite before touching live DB
        {
            let check = open_and_migrate_db(&backup_path)?;
            let _ = check.query_row("SELECT count(*) FROM players", [], |row| row.get::<_, i64>(0))
                .map_err(|e| format!("Backup-Datei enthält keine gültige Spieler-Tabelle: {e}"))?;
        }

        // Safety snapshot of current DB before restoring
        let safety_stamp = format!("pre-restore-{}", Local::now().format("%Y-%m-%d_%H-%M-%S"));
        let _ = self.create_backup(&safety_stamp);

        let db_path = self.db_path();
        // Close current connection cleanly before replacing file
        let dummy = Connection::open_in_memory()
            .map_err(|e| format!("Verbindung konnte nicht gewechselt werden: {e}"))?;
        self.conn = dummy;

        // Remove WAL/SHM sidecars if present so restored DB opens cleanly
        let _ = fs::remove_file(db_path.with_extension("db-wal"));
        let _ = fs::remove_file(db_path.with_extension("db-shm"));

        fs::copy(&backup_path, &db_path)
            .map_err(|e| format!("Backup konnte nicht wiederhergestellt werden: {e}"))?;

        self.conn = open_and_migrate_db(&db_path)?;
        Ok(())
    }

    pub fn get_info(&self) -> StorageInfo {
        let backups = list_backup_files(&self.current_dir);
        let last_backup_at = backups
            .last()
            .and_then(|p| p.file_name())
            .and_then(|n| n.to_str())
            .map(|s| s.to_string());

        StorageInfo {
            current_path: self.current_dir.to_string_lossy().to_string(),
            default_path: self.default_dir.to_string_lossy().to_string(),
            db_file_path: self.db_path().to_string_lossy().to_string(),
            is_custom_path: self.current_dir != self.default_dir,
            backup_count: backups.len(),
            last_backup_at,
        }
    }

    pub fn create_backup(&self, prefix: &str) -> Result<BackupCreateResult, String> {
        let backup_dir = self.current_dir.join(BACKUPS_SUBDIR);
        fs::create_dir_all(&backup_dir)
            .map_err(|e| format!("Backup-Ordner konnte nicht erstellt werden: {e}"))?;

        let file_name = format!("dart-scorer-{prefix}.db");
        let dest = backup_dir.join(&file_name);
        if dest.exists() {
            let _ = fs::remove_file(&dest);
        }

        let dest_str = dest.to_string_lossy().to_string();
        self.conn
            .execute("VACUUM INTO ?1", params![dest_str])
            .map_err(|e| format!("SQLite-Backup fehlgeschlagen: {e}"))?;

        prune_old_backups(&backup_dir);

        Ok(BackupCreateResult {
            ok: true,
            file_name: Some(file_name),
            error: None,
        })
    }

    fn ensure_daily_backup(&self) -> Result<(), String> {
        let today = Local::now().format("%Y-%m-%d").to_string();
        let target = self
            .current_dir
            .join(BACKUPS_SUBDIR)
            .join(format!("dart-scorer-{today}.db"));
        if target.exists() {
            return Ok(());
        }
        let _ = self.create_backup(&today)?;
        Ok(())
    }

    pub fn switch_directory(&mut self, new_dir: PathBuf, persist_as_custom: bool) -> Result<String, String> {
        if !new_dir.is_absolute() {
            return Err("Der gewählte Speicherpfad ist kein gültiger absoluter Pfad.".to_string());
        }
        fs::create_dir_all(&new_dir)
            .map_err(|e| format!("Zielordner konnte nicht erstellt werden: {e}"))?;

        let new_db_path = new_dir.join(DB_FILENAME);

        // If the target folder doesn't have a DB yet, snapshot our current DB into it.
        if new_dir != self.current_dir && !new_db_path.exists() {
            let dest_str = new_db_path.to_string_lossy().to_string();
            self.conn
                .execute("VACUUM INTO ?1", params![dest_str])
                .map_err(|e| format!("Datenbank konnte nicht in den neuen Ordner kopiert werden: {e}"))?;
        }

        let new_conn = open_and_migrate_db(&new_db_path)?;

        let cfg = LocationConfig {
            custom_dir: if persist_as_custom {
                Some(new_dir.to_string_lossy().to_string())
            } else {
                None
            },
        };
        write_location_config(&self.config_file, &cfg)?;

        self.conn = new_conn;
        self.current_dir = new_dir;
        Ok(self.current_dir.to_string_lossy().to_string())
    }

    pub fn default_dir(&self) -> PathBuf {
        self.default_dir.clone()
    }
}

fn resolve_default_dir() -> PathBuf {
    if let Some(docs) = dirs::document_dir() {
        return docs.join(DEFAULT_FOLDER_NAME);
    }
    if let Some(data) = dirs::data_local_dir() {
        return data.join(DEFAULT_FOLDER_NAME);
    }
    PathBuf::from(DEFAULT_FOLDER_NAME)
}

fn open_and_migrate_db(db_path: &Path) -> Result<Connection, String> {
    let conn = Connection::open(db_path)
        .map_err(|e| format!("SQLite-Datenbank konnte nicht geöffnet werden: {e}"))?;

    conn.execute_batch(
        "
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;
        PRAGMA synchronous = NORMAL;

        CREATE TABLE IF NOT EXISTS meta (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS players (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            data_json TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value_json TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS matches (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            mode TEXT NOT NULL,
            played_at TEXT NOT NULL,
            winner_id INTEGER,
            summary_json TEXT NOT NULL
        );

        INSERT OR IGNORE INTO meta (key, value) VALUES ('schema_version', '1');
        ",
    )
    .map_err(|e| format!("Datenbank-Schema konnte nicht initialisiert werden: {e}"))?;

    Ok(conn)
}

fn read_location_config(config_file: &Path) -> Option<LocationConfig> {
    let content = fs::read_to_string(config_file).ok()?;
    serde_json::from_str::<LocationConfig>(&content).ok()
}

fn write_location_config(config_file: &Path, cfg: &LocationConfig) -> Result<(), String> {
    let json = serde_json::to_string_pretty(cfg)
        .map_err(|e| format!("Pfadkonfiguration konnte nicht serialisiert werden: {e}"))?;
    let tmp = config_file.with_extension("json.tmp");
    fs::write(&tmp, json)
        .map_err(|e| format!("Pfadkonfiguration konnte nicht geschrieben werden: {e}"))?;
    fs::rename(&tmp, config_file)
        .map_err(|e| format!("Pfadkonfiguration konnte nicht gespeichert werden: {e}"))?;
    Ok(())
}

fn list_backup_files(storage_dir: &Path) -> Vec<PathBuf> {
    let backup_dir = storage_dir.join(BACKUPS_SUBDIR);
    let Ok(entries) = fs::read_dir(&backup_dir) else {
        return Vec::new();
    };
    let mut files: Vec<PathBuf> = entries
        .filter_map(|e| e.ok())
        .map(|e| e.path())
        .filter(|p| {
            p.is_file()
                && p.extension()
                    .and_then(|ext| ext.to_str())
                    .map(|ext| ext.eq_ignore_ascii_case("db"))
                    .unwrap_or(false)
        })
        .collect();
    files.sort();
    files
}

fn prune_old_backups(backup_dir: &Path) {
    let Ok(entries) = fs::read_dir(backup_dir) else {
        return;
    };
    let mut files: Vec<PathBuf> = entries
        .filter_map(|e| e.ok())
        .map(|e| e.path())
        .filter(|p| {
            p.is_file()
                && p.extension()
                    .and_then(|ext| ext.to_str())
                    .map(|ext| ext.eq_ignore_ascii_case("db"))
                    .unwrap_or(false)
        })
        .collect();
    files.sort();
    if files.len() > MAX_BACKUPS {
        let remove_count = files.len() - MAX_BACKUPS;
        for path in files.into_iter().take(remove_count) {
            let _ = fs::remove_file(path);
        }
    }
}
