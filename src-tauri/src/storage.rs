use chrono::{Local, Utc};
use rusqlite::{params, Connection, OpenFlags};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::fs;
use std::path::{Path, PathBuf};

const DB_FILENAME: &str = "dart-scorer.db";
const CONFIG_FILENAME: &str = "storage-location.json";
const DEFAULT_FOLDER_NAME: &str = "DartScorerPro";
const BACKUPS_SUBDIR: &str = "backups";
const MAX_BACKUPS: usize = 10;

const MAX_PLAYERS: usize = 200;
const MAX_PLAYER_NAME_LEN: usize = 50;
const MAX_PLAYERS_JSON_BYTES: usize = 2 * 1024 * 1024;
const MAX_SETTINGS_JSON_BYTES: usize = 64 * 1024;
const MAX_MATCH_JSON_BYTES: usize = 256 * 1024;
const MAX_ACTIVE_MATCH_JSON_BYTES: usize = 2 * 1024 * 1024;
const MAX_PLAYED_AT_LEN: usize = 40;
const MAX_FILENAME_LEN: usize = 100;
const MAX_COMPETITION_ID_LEN: usize = 64;
const MAX_COMPETITION_TITLE_LEN: usize = 80;
const MAX_COMPETITION_PAYLOAD_BYTES: usize = 1024 * 1024;
const MAX_COMPETITIONS_LIST: i64 = 200;
const CURRENT_SCHEMA_VERSION: u32 = 4;

fn is_safe_filename(name: &str, ext: &str) -> bool {
    if name.is_empty() || name.len() > MAX_FILENAME_LEN || !name.to_ascii_lowercase().ends_with(ext) {
        return false;
    }
    if name.contains("..") {
        return false;
    }
    name.bytes()
        .all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'_' || b == b'-')
}

fn is_safe_prefix(prefix: &str) -> bool {
    !prefix.is_empty()
        && prefix.len() <= 64
        && prefix
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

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

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompetitionRecordPayload {
    pub id: String,
    #[serde(rename = "type")]
    pub comp_type: String,
    pub title: String,
    pub status: String,
    pub created_at: String,
    pub updated_at: String,
    pub payload_json: Value,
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
        if players.len() > MAX_PLAYERS {
            return Err(format!("Maximal {MAX_PLAYERS} Spielerprofile erlaubt."));
        }

        let mut prepared: Vec<(i64, String, String)> = Vec::with_capacity(players.len());
        let mut total_bytes: usize = 0;

        for player in players {
            let id = player
                .get("id")
                .and_then(|v| v.as_i64())
                .ok_or_else(|| "Spielerprofil hat keine gültige ID.".to_string())?;
            let name = player
                .get("name")
                .and_then(|v| v.as_str())
                .ok_or_else(|| "Spielerprofil hat keinen gültigen Namen.".to_string())?
                .trim();
            if name.is_empty() || name.chars().count() > MAX_PLAYER_NAME_LEN {
                return Err(format!(
                    "Spielername muss zwischen 1 und {MAX_PLAYER_NAME_LEN} Zeichen lang sein."
                ));
            }
            let data_json = serde_json::to_string(player)
                .map_err(|e| format!("Serialisierung fehlgeschlagen: {e}"))?;
            total_bytes = total_bytes.saturating_add(data_json.len());
            if total_bytes > MAX_PLAYERS_JSON_BYTES {
                return Err("Die Spielerdaten überschreiten das erlaubte Größenlimit (2 MB).".to_string());
            }
            prepared.push((id, name.to_string(), data_json));
        }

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

            for (id, name, data_json) in prepared {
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
        if json_str.len() > MAX_SETTINGS_JSON_BYTES {
            return Err("Einstellungen überschreiten das erlaubte Größenlimit (64 KB).".to_string());
        }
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
        if mode != "x01" && mode != "cricket" {
            return Err("Ungültiger Spielmodus für die Match-Historie.".to_string());
        }
        if played_at.is_empty() || played_at.len() > MAX_PLAYED_AT_LEN {
            return Err("Ungültiger Zeitstempel für das Match.".to_string());
        }
        let json_str = serde_json::to_string(summary_json)
            .map_err(|e| format!("Match-Zusammenfassung konnte nicht serialisiert werden: {e}"))?;
        if json_str.len() > MAX_MATCH_JSON_BYTES {
            return Err("Match-Zusammenfassung überschreitet das erlaubte Größenlimit (256 KB).".to_string());
        }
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
        if json_str.len() > MAX_ACTIVE_MATCH_JSON_BYTES {
            return Err("Laufendes Match überschreitet das erlaubte Größenlimit (2 MB).".to_string());
        }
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

    pub fn save_competition(
        &self,
        id: &str,
        comp_type: &str,
        title: &str,
        status: &str,
        created_at: &str,
        updated_at: &str,
        payload_json: &Value,
    ) -> Result<(), String> {
        let clean_id = id.trim();
        if clean_id.is_empty() || clean_id.len() > MAX_COMPETITION_ID_LEN {
            return Err("Ungültige Wettbewerbs-ID.".to_string());
        }
        if comp_type != "tournament" && comp_type != "league" {
            return Err("Ungültiger Wettbewerbstyp.".to_string());
        }
        if status != "active" && status != "completed" {
            return Err("Ungültiger Wettbewerbsstatus.".to_string());
        }
        let clean_title = title.trim();
        if clean_title.is_empty() || clean_title.chars().count() > MAX_COMPETITION_TITLE_LEN {
            return Err("Ungültiger Wettbewerbstitel.".to_string());
        }
        if created_at.is_empty()
            || created_at.len() > MAX_PLAYED_AT_LEN
            || updated_at.is_empty()
            || updated_at.len() > MAX_PLAYED_AT_LEN
        {
            return Err("Ungültiger Zeitstempel für den Wettbewerb.".to_string());
        }
        let json_str = serde_json::to_string(payload_json)
            .map_err(|e| format!("Wettbewerbsdaten konnten nicht serialisiert werden: {e}"))?;
        if json_str.len() > MAX_COMPETITION_PAYLOAD_BYTES {
            return Err("Wettbewerbsdaten überschreiten das erlaubte Größenlimit (1 MB).".to_string());
        }

        self.conn
            .execute(
                "INSERT INTO competitions (id, type, title, status, created_at, updated_at, payload_json)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
                 ON CONFLICT(id) DO UPDATE SET
                   type = excluded.type,
                   title = excluded.title,
                   status = excluded.status,
                   updated_at = excluded.updated_at,
                   payload_json = excluded.payload_json",
                params![clean_id, comp_type, clean_title, status, created_at, updated_at, json_str],
            )
            .map_err(|e| format!("Wettbewerb konnte nicht gespeichert werden: {e}"))?;
        Ok(())
    }

    pub fn list_competitions(&self) -> Result<Vec<CompetitionRecordPayload>, String> {
        let mut stmt = self
            .conn
            .prepare(
                "SELECT id, type, title, status, created_at, updated_at, payload_json
                 FROM competitions
                 ORDER BY updated_at DESC
                 LIMIT ?1",
            )
            .map_err(|e| format!("Wettbewerbe konnten nicht gelesen werden: {e}"))?;

        let rows = stmt
            .query_map(params![MAX_COMPETITIONS_LIST], |row| {
                let id: String = row.get(0)?;
                let comp_type: String = row.get(1)?;
                let title: String = row.get(2)?;
                let status: String = row.get(3)?;
                let created_at: String = row.get(4)?;
                let updated_at: String = row.get(5)?;
                let payload_str: String = row.get(6)?;
                Ok((id, comp_type, title, status, created_at, updated_at, payload_str))
            })
            .map_err(|e| format!("Wettbewerbsabfrage fehlgeschlagen: {e}"))?;

        let mut list = Vec::new();
        for row in rows {
            let (id, comp_type, title, status, created_at, updated_at, payload_str) =
                row.map_err(|e| format!("Wettbewerbsdatensatz konnte nicht gelesen werden: {e}"))?;
            if let Ok(payload_json) = serde_json::from_str::<Value>(&payload_str) {
                list.push(CompetitionRecordPayload {
                    id,
                    comp_type,
                    title,
                    status,
                    created_at,
                    updated_at,
                    payload_json,
                });
            }
        }
        Ok(list)
    }

    pub fn get_competition(&self, id: &str) -> Result<Option<CompetitionRecordPayload>, String> {
        let clean_id = id.trim();
        if clean_id.is_empty() || clean_id.len() > MAX_COMPETITION_ID_LEN {
            return Err("Ungültige Wettbewerbs-ID.".to_string());
        }
        let res = self.conn.query_row(
            "SELECT id, type, title, status, created_at, updated_at, payload_json
             FROM competitions
             WHERE id = ?1",
            params![clean_id],
            |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, String>(3)?,
                    row.get::<_, String>(4)?,
                    row.get::<_, String>(5)?,
                    row.get::<_, String>(6)?,
                ))
            },
        );
        match res {
            Ok((id, comp_type, title, status, created_at, updated_at, payload_str)) => {
                let payload_json = serde_json::from_str::<Value>(&payload_str)
                    .map_err(|e| format!("Gespeicherter Wettbewerb ist beschädigt: {e}"))?;
                Ok(Some(CompetitionRecordPayload {
                    id,
                    comp_type,
                    title,
                    status,
                    created_at,
                    updated_at,
                    payload_json,
                }))
            }
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(format!("Wettbewerb konnte nicht geladen werden: {e}")),
        }
    }

    pub fn delete_competition(&self, id: &str) -> Result<(), String> {
        let clean_id = id.trim();
        if clean_id.is_empty() || clean_id.len() > MAX_COMPETITION_ID_LEN {
            return Err("Ungültige Wettbewerbs-ID.".to_string());
        }
        self.conn
            .execute("DELETE FROM competitions WHERE id = ?1", params![clean_id])
            .map_err(|e| format!("Wettbewerb konnte nicht gelöscht werden: {e}"))?;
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
        // Strict basename allowlist (blocks path traversal, separators, ADS `:`, null bytes)
        if !is_safe_filename(file_name, ".db") {
            return Err("Ungültiger Backup-Dateiname.".to_string());
        }

        let backup_dir = self.current_dir.join(BACKUPS_SUBDIR);
        let canonical_backup_dir = fs::canonicalize(&backup_dir)
            .map_err(|_| "Der Backup-Ordner wurde nicht gefunden.".to_string())?;
        let backup_path = backup_dir.join(file_name);
        let canonical_backup_path = fs::canonicalize(&backup_path)
            .map_err(|_| "Die ausgewählte Backup-Datei wurde nicht gefunden.".to_string())?;

        // Defend against symlinks / junctions escaping the backup directory
        if !canonical_backup_path.starts_with(&canonical_backup_dir)
            || !canonical_backup_path.is_file()
        {
            return Err("Ungültiger Backup-Dateipfad.".to_string());
        }

        // Verify the backup read-only BEFORE touching live DB or writing WAL sidecars
        {
            let check = Connection::open_with_flags(
                &canonical_backup_path,
                OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
            )
            .map_err(|e| format!("Backup-Datei ist keine gültige SQLite-Datenbank: {e}"))?;
            let _ = check
                .query_row("SELECT count(*) FROM players", [], |row| row.get::<_, i64>(0))
                .map_err(|e| format!("Backup-Datei enthält keine gültige Spieler-Tabelle: {e}"))?;
            verify_integrity(&check)?;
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

        if let Err(e) = fs::copy(&canonical_backup_path, &db_path) {
            // Best-effort reopen of the existing live database so app never stays on in-memory DB
            if let Ok(reopened) = open_and_migrate_db(&db_path) {
                self.conn = reopened;
            }
            return Err(format!("Backup konnte nicht wiederhergestellt werden: {e}"));
        }

        match open_and_migrate_db(&db_path) {
            Ok(new_conn) => {
                self.conn = new_conn;
                Ok(())
            }
            Err(e) => {
                if let Ok(reopened) = open_and_migrate_db(&db_path) {
                    self.conn = reopened;
                }
                Err(e)
            }
        }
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
        if !is_safe_prefix(prefix) {
            return Err("Ungültiger Backup-Präfix.".to_string());
        }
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
        if !new_dir.is_dir() {
            return Err("Der gewählte Pfad ist kein Ordner.".to_string());
        }
        let canonical_dir = fs::canonicalize(&new_dir)
            .map_err(|e| format!("Zielordner konnte nicht aufgelöst werden: {e}"))?;

        let new_db_path = canonical_dir.join(DB_FILENAME);

        // If the target folder doesn't have a DB yet, snapshot our current DB into it.
        if canonical_dir != self.current_dir && !new_db_path.exists() {
            let dest_str = new_db_path.to_string_lossy().to_string();
            self.conn
                .execute("VACUUM INTO ?1", params![dest_str])
                .map_err(|e| format!("Datenbank konnte nicht in den neuen Ordner kopiert werden: {e}"))?;
        }

        let new_conn = open_and_migrate_db(&new_db_path)?;

        let cfg = LocationConfig {
            custom_dir: if persist_as_custom {
                Some(canonical_dir.to_string_lossy().to_string())
            } else {
                None
            },
        };
        write_location_config(&self.config_file, &cfg)?;

        self.conn = new_conn;
        self.current_dir = canonical_dir;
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

fn verify_integrity(conn: &Connection) -> Result<(), String> {
    let mut stmt = conn
        .prepare("PRAGMA integrity_check;")
        .map_err(|e| format!("SQLite-Integritätsprüfung konnte nicht gestartet werden: {e}"))?;
    let rows = stmt
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|e| format!("SQLite-Integritätsprüfung fehlgeschlagen: {e}"))?;

    let mut issues: Vec<String> = Vec::new();
    for row in rows {
        let line = row
            .map_err(|e| format!("Ergebnis der SQLite-Integritätsprüfung unlesbar: {e}"))?;
        if !line.eq_ignore_ascii_case("ok") {
            issues.push(line);
        }
    }

    if !issues.is_empty() {
        return Err(format!(
            "Die SQLite-Datenbank ist beschädigt (PRAGMA integrity_check fehlgeschlagen): {}",
            issues.join("; ")
        ));
    }
    Ok(())
}

fn table_has_column(conn: &Connection, table: &str, column: &str) -> Result<bool, String> {
    let sql = match table {
        "meta" => "PRAGMA table_info(meta)",
        "players" => "PRAGMA table_info(players)",
        "settings" => "PRAGMA table_info(settings)",
        "matches" => "PRAGMA table_info(matches)",
        "competitions" => "PRAGMA table_info(competitions)",
        _ => return Err(format!("Unbekannte Tabelle für Schema-Prüfung: {table}")),
    };
    let mut stmt = conn
        .prepare(sql)
        .map_err(|e| format!("Tabellen-Info konnte nicht gelesen werden ({table}): {e}"))?;
    let rows = stmt
        .query_map([], |row| row.get::<_, String>(1))
        .map_err(|e| format!("Spaltenprüfung fehlgeschlagen ({table}): {e}"))?;
    for row in rows {
        let name = row.map_err(|e| format!("Spaltenname unlesbar ({table}): {e}"))?;
        if name.eq_ignore_ascii_case(column) {
            return Ok(true);
        }
    }
    Ok(false)
}

fn ensure_legacy_columns(conn: &Connection) -> Result<(), String> {
    if !table_has_column(conn, "players", "data_json")? {
        conn.execute_batch("ALTER TABLE players ADD COLUMN data_json TEXT NOT NULL DEFAULT '{}';")
            .map_err(|e| format!("Spalte players.data_json konnte nicht ergänzt werden: {e}"))?;
    }
    if !table_has_column(conn, "players", "updated_at")? {
        conn.execute_batch("ALTER TABLE players ADD COLUMN updated_at TEXT NOT NULL DEFAULT '';")
            .map_err(|e| format!("Spalte players.updated_at konnte nicht ergänzt werden: {e}"))?;
    }
    if !table_has_column(conn, "settings", "updated_at")? {
        conn.execute_batch("ALTER TABLE settings ADD COLUMN updated_at TEXT NOT NULL DEFAULT '';")
            .map_err(|e| format!("Spalte settings.updated_at konnte nicht ergänzt werden: {e}"))?;
    }
    if !table_has_column(conn, "matches", "winner_id")? {
        conn.execute_batch("ALTER TABLE matches ADD COLUMN winner_id INTEGER;")
            .map_err(|e| format!("Spalte matches.winner_id konnte nicht ergänzt werden: {e}"))?;
    }
    if !table_has_column(conn, "matches", "summary_json")? {
        conn.execute_batch("ALTER TABLE matches ADD COLUMN summary_json TEXT NOT NULL DEFAULT '{}';")
            .map_err(|e| format!("Spalte matches.summary_json konnte nicht ergänzt werden: {e}"))?;
    }
    Ok(())
}

fn backfill_v3_player_defaults(tx: &rusqlite::Transaction<'_>) -> Result<(), String> {
    let updates: Vec<(i64, String)> = {
        let mut stmt = tx
            .prepare("SELECT id, data_json FROM players")
            .map_err(|e| format!("Spieler-Migration konnte nicht vorbereitet werden: {e}"))?;
        let rows = stmt
            .query_map([], |row| Ok((row.get::<_, i64>(0)?, row.get::<_, String>(1)?)))
            .map_err(|e| format!("Spieler-Migration fehlgeschlagen: {e}"))?;

        let mut pending: Vec<(i64, String)> = Vec::new();
        for row in rows {
            let (id, raw_json) =
                row.map_err(|e| format!("Spieler-Datensatz bei Migration unlesbar: {e}"))?;
            if let Ok(Value::Object(mut map)) = serde_json::from_str::<Value>(&raw_json) {
                let mut changed = false;
                if !map.contains_key("nickname") {
                    map.insert("nickname".to_string(), Value::String(String::new()));
                    changed = true;
                }
                if !map.contains_key("avatarIcon") {
                    map.insert(
                        "avatarIcon".to_string(),
                        Value::String("target".to_string()),
                    );
                    changed = true;
                }
                if !map.contains_key("accentColor") {
                    map.insert(
                        "accentColor".to_string(),
                        Value::String("#1f8a4c".to_string()),
                    );
                    changed = true;
                }
                if changed {
                    let serialized = serde_json::to_string(&Value::Object(map)).map_err(|e| {
                        format!("Spieler-Migration Serialisierung fehlgeschlagen: {e}")
                    })?;
                    pending.push((id, serialized));
                }
            }
        }
        pending
    };

    if !updates.is_empty() {
        let mut update_stmt = tx
            .prepare("UPDATE players SET data_json = ?1 WHERE id = ?2")
            .map_err(|e| format!("Spieler-Update bei Migration fehlgeschlagen: {e}"))?;
        for (id, json_str) in updates {
            update_stmt
                .execute(params![json_str, id])
                .map_err(|e| format!("Spieler-Profil konnte nicht migriert werden: {e}"))?;
        }
    }
    Ok(())
}

fn migrate_connection(conn: &mut Connection) -> Result<(), String> {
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

        CREATE TABLE IF NOT EXISTS competitions (
            id TEXT PRIMARY KEY,
            type TEXT NOT NULL,
            title TEXT NOT NULL,
            status TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            payload_json TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_competitions_updated_at
            ON competitions(updated_at DESC);
        ",
    )
    .map_err(|e| format!("Datenbank-Schema konnte nicht initialisiert werden: {e}"))?;

    ensure_legacy_columns(conn)?;

    let current_version: u32 = conn
        .query_row("PRAGMA user_version;", [], |row| row.get(0))
        .map_err(|e| format!("Schema-Version konnte nicht gelesen werden: {e}"))?;

    if current_version < CURRENT_SCHEMA_VERSION {
        let now = Utc::now().to_rfc3339();
        let tx = conn
            .transaction()
            .map_err(|e| format!("Migrations-Transaktion konnte nicht gestartet werden: {e}"))?;

        if current_version < 2 {
            // Legacy v0.1 -> v0.2: ensure baseline meta entry exists while preserving all rows
            tx.execute(
                "INSERT INTO meta (key, value) VALUES ('schema_version', '2')
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                [],
            )
            .map_err(|e| format!("Migration auf Schema v2 fehlgeschlagen: {e}"))?;
        }

        if current_version < 3 {
            // v0.2 -> v0.3: backfill optional v0.3 player profile fields and default app settings
            backfill_v3_player_defaults(&tx)?;
            tx.execute(
                "INSERT OR IGNORE INTO settings (key, value_json, updated_at) VALUES ('app', '{}', ?1)",
                params![now],
            )
            .map_err(|e| format!("Standard-Einstellungen bei Migration fehlgeschlagen: {e}"))?;
            tx.execute(
                "INSERT INTO meta (key, value) VALUES ('schema_version', '3')
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                [],
            )
            .map_err(|e| format!("Migration auf Schema v3 fehlgeschlagen: {e}"))?;
        }

        if current_version < 4 {
            // v0.5.x -> v4: competitions table created idempotently above
            tx.execute(
                "INSERT INTO meta (key, value) VALUES ('schema_version', '4')
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                [],
            )
            .map_err(|e| format!("Migration auf Schema v4 fehlgeschlagen: {e}"))?;
        }

        tx.execute_batch(&format!("PRAGMA user_version = {CURRENT_SCHEMA_VERSION};"))
            .map_err(|e| format!("Schema-Version konnte nicht aktualisiert werden: {e}"))?;

        tx.commit()
            .map_err(|e| format!("Migrations-Transaktion konnte nicht abgeschlossen werden: {e}"))?;
    } else {
        conn.execute(
            "INSERT OR IGNORE INTO meta (key, value) VALUES ('schema_version', ?1)",
            params![CURRENT_SCHEMA_VERSION.to_string()],
        )
        .map_err(|e| format!("Schema-Metadaten konnten nicht aktualisiert werden: {e}"))?;
    }

    verify_integrity(conn)?;
    Ok(())
}

fn open_and_migrate_db(db_path: &Path) -> Result<Connection, String> {
    let mut conn = Connection::open(db_path)
        .map_err(|e| format!("SQLite-Datenbank konnte nicht geöffnet werden: {e}"))?;

    // Check file integrity BEFORE executing PRAGMAs or schema migrations
    verify_integrity(&conn)?;

    migrate_connection(&mut conn)?;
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

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn make_temp_dir(label: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "dart-scorer-sec-test-{}-{}",
            label,
            Local::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("create temp dir");
        dir
    }

    fn init_manager(base: &Path) -> StorageManager {
        let config_dir = base.join("config");
        let data_dir = base.join("data");
        fs::create_dir_all(&config_dir).expect("create config dir");
        fs::create_dir_all(&data_dir).expect("create data dir");
        let cfg = LocationConfig {
            custom_dir: Some(data_dir.to_string_lossy().to_string()),
        };
        write_location_config(&config_dir.join(CONFIG_FILENAME), &cfg).expect("write cfg");
        StorageManager::init(config_dir).expect("init manager")
    }

    #[test]
    fn rejects_invalid_backup_filenames_and_ads() {
        let base = make_temp_dir("backup-names");
        let mut mgr = init_manager(&base);

        for bad in [
            "",
            "../dart-scorer.db",
            "sub/backup.db",
            "sub\\backup.db",
            "backup.db:stream",
            "bad\0name.db",
            "not-a-db.txt",
            "space name.db",
        ] {
            assert!(
                mgr.restore_backup(bad).is_err(),
                "expected restore_backup({bad:?}) to fail"
            );
        }

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn rejects_corrupt_backup_without_modifying_it_or_breaking_live_db() {
        let base = make_temp_dir("corrupt-backup");
        let mut mgr = init_manager(&base);
        mgr.save_players(&[json!({ "id": 1, "name": "Alice" })])
            .expect("save player");

        let backup_dir = mgr.current_dir().join(BACKUPS_SUBDIR);
        fs::create_dir_all(&backup_dir).expect("create backup dir");
        let bad_file = backup_dir.join("corrupt.db");
        fs::write(&bad_file, b"not a sqlite database").expect("write corrupt file");

        assert!(mgr.restore_backup("corrupt.db").is_err());
        assert_eq!(
            fs::read(&bad_file).expect("read corrupt file"),
            b"not a sqlite database"
        );
        // Live DB must still be intact and usable
        let players = mgr.load_players().expect("load players");
        assert_eq!(players.len(), 1);

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn enforces_limits_in_save_players_settings_match_and_active_match() {
        let base = make_temp_dir("limits");
        let mut mgr = init_manager(&base);

        // > 200 players rejected
        let too_many: Vec<Value> = (1..=201)
            .map(|i| json!({ "id": i, "name": format!("P{i}") }))
            .collect();
        assert!(mgr.save_players(&too_many).is_err());

        // Name > 50 chars rejected
        let long_name = "A".repeat(60);
        assert!(mgr
            .save_players(&[json!({ "id": 1, "name": long_name })])
            .is_err());

        // Settings > 64 KB rejected
        let huge_settings = json!({ "blob": "x".repeat(70 * 1024) });
        assert!(mgr.save_settings(&huge_settings).is_err());

        // Invalid match mode rejected
        assert!(mgr
            .save_match("invalid_mode", "2026-12-19T12:00:00Z", Some(1), &json!({}))
            .is_err());

        // Oversized match summary rejected
        let huge_summary = json!({ "blob": "x".repeat(300 * 1024) });
        assert!(mgr
            .save_match("x01", "2026-12-19T12:00:00Z", Some(1), &huge_summary)
            .is_err());

        // Oversized active match rejected
        let huge_active = json!({ "blob": "x".repeat(3 * 1024 * 1024) });
        assert!(mgr.save_active_match(&huge_active).is_err());

        // Valid inputs still succeed
        assert!(mgr
            .save_players(&[json!({ "id": 1, "name": "Alice" })])
            .is_ok());
        assert!(mgr
            .save_match("x01", "2026-12-19T12:00:00Z", Some(1), &json!({ "ok": true }))
            .is_ok());

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn rejects_invalid_backup_prefix() {
        let base = make_temp_dir("backup-prefix");
        let mgr = init_manager(&base);

        assert!(mgr.create_backup("../evil").is_err());
        assert!(mgr.create_backup("a/b").is_err());
        assert!(mgr.create_backup("valid_2026-12-19").is_ok());

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn fresh_install_v03_creates_schema_wal_and_passes_integrity_check() {
        let base = make_temp_dir("fresh-v03");
        let db_path = base.join(DB_FILENAME);
        let conn = open_and_migrate_db(&db_path).expect("open fresh v0.3 db");

        let journal_mode: String = conn
            .query_row("PRAGMA journal_mode;", [], |row| row.get(0))
            .expect("read journal_mode");
        assert_eq!(journal_mode.to_ascii_lowercase(), "wal");

        let foreign_keys: i64 = conn
            .query_row("PRAGMA foreign_keys;", [], |row| row.get(0))
            .expect("read foreign_keys");
        assert_eq!(foreign_keys, 1);

        let user_version: u32 = conn
            .query_row("PRAGMA user_version;", [], |row| row.get(0))
            .expect("read user_version");
        assert_eq!(user_version, CURRENT_SCHEMA_VERSION);

        let meta_version: String = conn
            .query_row(
                "SELECT value FROM meta WHERE key = 'schema_version'",
                [],
                |row| row.get(0),
            )
            .expect("read meta schema_version");
        assert_eq!(meta_version, "4");

        assert!(table_has_column(&conn, "players", "data_json").expect("players.data_json"));
        assert!(table_has_column(&conn, "players", "updated_at").expect("players.updated_at"));
        assert!(table_has_column(&conn, "settings", "updated_at").expect("settings.updated_at"));
        assert!(table_has_column(&conn, "matches", "winner_id").expect("matches.winner_id"));
        assert!(table_has_column(&conn, "matches", "summary_json").expect("matches.summary_json"));
        assert!(table_has_column(&conn, "competitions", "payload_json").expect("competitions.payload_json"));
        assert!(verify_integrity(&conn).is_ok());

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn migrates_v01_database_to_v03_without_data_loss() {
        let mut conn = Connection::open_in_memory().expect("open in-memory v0.1 db");
        conn.execute_batch(
            "
            CREATE TABLE meta (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            CREATE TABLE players (
                id INTEGER PRIMARY KEY,
                name TEXT NOT NULL,
                data_json TEXT NOT NULL
            );
            CREATE TABLE settings (
                key TEXT PRIMARY KEY,
                value_json TEXT NOT NULL
            );
            CREATE TABLE matches (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                mode TEXT NOT NULL,
                played_at TEXT NOT NULL
            );
            INSERT INTO meta (key, value) VALUES ('schema_version', '1');
            INSERT INTO players (id, name, data_json) VALUES (1, 'Legacy Alice', '{\"id\":1,\"name\":\"Legacy Alice\"}');
            INSERT INTO matches (mode, played_at) VALUES ('x01', '2026-01-01T10:00:00Z');
            ",
        )
        .expect("seed v0.1 schema");

        migrate_connection(&mut conn).expect("migrate v0.1 -> v0.3");

        let user_version: u32 = conn
            .query_row("PRAGMA user_version;", [], |row| row.get(0))
            .expect("read user_version");
        assert_eq!(user_version, 4);

        let player_json_str: String = conn
            .query_row("SELECT data_json FROM players WHERE id = 1", [], |row| {
                row.get(0)
            })
            .expect("read migrated player");
        let player_json: Value =
            serde_json::from_str(&player_json_str).expect("parse migrated player");
        assert_eq!(player_json["name"], "Legacy Alice");
        assert_eq!(player_json["nickname"], "");
        assert_eq!(player_json["avatarIcon"], "target");
        assert_eq!(player_json["accentColor"], "#1f8a4c");

        let match_count: i64 = conn
            .query_row("SELECT count(*) FROM matches WHERE mode = 'x01'", [], |row| {
                row.get(0)
            })
            .expect("count matches");
        assert_eq!(match_count, 1);

        assert!(table_has_column(&conn, "players", "updated_at").expect("players.updated_at"));
        assert!(table_has_column(&conn, "settings", "updated_at").expect("settings.updated_at"));
        assert!(table_has_column(&conn, "matches", "winner_id").expect("matches.winner_id"));
        assert!(table_has_column(&conn, "matches", "summary_json").expect("matches.summary_json"));
        assert!(verify_integrity(&conn).is_ok());
    }

    #[test]
    fn migrates_v02_database_to_v03_without_data_loss() {
        let mut conn = Connection::open_in_memory().expect("open in-memory v0.2 db");
        conn.execute_batch(
            "
            PRAGMA user_version = 2;
            CREATE TABLE meta (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            CREATE TABLE players (
                id INTEGER PRIMARY KEY,
                name TEXT NOT NULL,
                data_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            CREATE TABLE settings (
                key TEXT PRIMARY KEY,
                value_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            CREATE TABLE matches (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                mode TEXT NOT NULL,
                played_at TEXT NOT NULL,
                winner_id INTEGER,
                summary_json TEXT NOT NULL
            );
            INSERT INTO meta (key, value) VALUES ('schema_version', '2');
            INSERT INTO players (id, name, data_json, updated_at)
              VALUES (1, 'Bob', '{\"id\":1,\"name\":\"Bob\",\"nickname\":\"Bulleye\"}', '2026-06-01T12:00:00Z');
            INSERT INTO settings (key, value_json, updated_at)
              VALUES ('app', '{\"theme\":\"dark\"}', '2026-06-01T12:00:00Z');
            INSERT INTO matches (mode, played_at, winner_id, summary_json)
              VALUES ('cricket', '2026-06-02T14:00:00Z', 1, '{\"legs\":1}');
            ",
        )
        .expect("seed v0.2 schema");

        migrate_connection(&mut conn).expect("migrate v0.2 -> v0.3");

        let user_version: u32 = conn
            .query_row("PRAGMA user_version;", [], |row| row.get(0))
            .expect("read user_version");
        assert_eq!(user_version, 4);

        let player_json_str: String = conn
            .query_row("SELECT data_json FROM players WHERE id = 1", [], |row| {
                row.get(0)
            })
            .expect("read migrated player");
        let player_json: Value =
            serde_json::from_str(&player_json_str).expect("parse migrated player");
        // Existing nickname must be preserved; missing avatar/color receive defaults
        assert_eq!(player_json["nickname"], "Bulleye");
        assert_eq!(player_json["avatarIcon"], "target");
        assert_eq!(player_json["accentColor"], "#1f8a4c");

        let settings_json: String = conn
            .query_row(
                "SELECT value_json FROM settings WHERE key = 'app'",
                [],
                |row| row.get(0),
            )
            .expect("read settings");
        assert!(settings_json.contains("\"theme\":\"dark\""));

        let match_count: i64 = conn
            .query_row("SELECT count(*) FROM matches WHERE mode = 'cricket'", [], |row| {
                row.get(0)
            })
            .expect("count matches");
        assert_eq!(match_count, 1);
        assert!(verify_integrity(&conn).is_ok());
    }

    #[test]
    fn migration_is_idempotent_on_current_v03_database() {
        let mut conn = Connection::open_in_memory().expect("open in-memory db");
        migrate_connection(&mut conn).expect("first migration");

        conn.execute(
            "INSERT INTO players (id, name, data_json, updated_at)
             VALUES (1, 'Alice', '{\"id\":1,\"name\":\"Alice\",\"nickname\":\"Ace\",\"avatarIcon\":\"crown\",\"accentColor\":\"#c83232\"}', '2026-12-01T00:00:00Z')",
            [],
        )
        .expect("insert player");
        conn.execute(
            "INSERT INTO matches (mode, played_at, winner_id, summary_json)
             VALUES ('x01', '2026-12-01T01:00:00Z', 1, '{\"ok\":true}')",
            [],
        )
        .expect("insert match");

        // Run migration multiple times
        migrate_connection(&mut conn).expect("second migration");
        migrate_connection(&mut conn).expect("third migration");

        let player_count: i64 = conn
            .query_row("SELECT count(*) FROM players", [], |row| row.get(0))
            .expect("count players");
        assert_eq!(player_count, 1);

        let match_count: i64 = conn
            .query_row("SELECT count(*) FROM matches", [], |row| row.get(0))
            .expect("count matches");
        assert_eq!(match_count, 1);

        let player_json_str: String = conn
            .query_row("SELECT data_json FROM players WHERE id = 1", [], |row| {
                row.get(0)
            })
            .expect("read player");
        let player_json: Value = serde_json::from_str(&player_json_str).expect("parse player");
        assert_eq!(player_json["avatarIcon"], "crown");
        assert_eq!(player_json["accentColor"], "#c83232");
        assert!(verify_integrity(&conn).is_ok());
    }

    #[test]
    fn detects_corrupted_sqlite_file_with_integrity_check() {
        let base = make_temp_dir("corrupt-db");
        let db_path = base.join(DB_FILENAME);
        fs::write(&db_path, b"this is definitely not a valid sqlite database file")
            .expect("write corrupted file");

        let err = open_and_migrate_db(&db_path)
            .expect_err("corrupted database must be rejected by integrity_check");
        assert!(
            err.contains("PRAGMA integrity_check")
                || err.contains("Integritätsprüfung")
                || err.contains("SQLite"),
            "unexpected error message: {err}"
        );

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn migrates_v050_schema_v3_to_v4_with_competitions_table_and_crud() {
        let base = make_temp_dir("migrate-v3-v4");
        let db_path = base.join(DB_FILENAME);

        // Seed a realistic v0.5.0 (schema v3) database without competitions table
        {
            let conn = Connection::open(&db_path).expect("open v3 db");
            conn.execute_batch(
                "
                PRAGMA user_version = 3;
                CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
                CREATE TABLE players (id INTEGER PRIMARY KEY, name TEXT NOT NULL, data_json TEXT NOT NULL, updated_at TEXT NOT NULL);
                CREATE TABLE settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL, updated_at TEXT NOT NULL);
                CREATE TABLE matches (id INTEGER PRIMARY KEY AUTOINCREMENT, mode TEXT NOT NULL, played_at TEXT NOT NULL, winner_id INTEGER, summary_json TEXT NOT NULL);
                INSERT INTO meta (key, value) VALUES ('schema_version', '3');
                INSERT INTO players (id, name, data_json, updated_at)
                  VALUES (1, 'Alice', '{\"id\":1,\"name\":\"Alice\",\"nickname\":\"Ace\",\"avatarIcon\":\"target\",\"accentColor\":\"#1f8a4c\"}', '2026-12-20T00:00:00Z');
                INSERT INTO matches (mode, played_at, winner_id, summary_json)
                  VALUES ('x01', '2026-12-20T01:00:00Z', 1, '{\"ok\":true}');
                ",
            )
            .expect("seed v3 schema");
        }

        // Open through migration pipeline (now v4)
        let conn = open_and_migrate_db(&db_path).expect("migrate v3 -> v4");
        let user_version: u32 = conn
            .query_row("PRAGMA user_version;", [], |row| row.get(0))
            .expect("read user_version");
        assert_eq!(user_version, 4);
        assert!(table_has_column(&conn, "competitions", "id").expect("competitions.id"));
        assert!(table_has_column(&conn, "competitions", "type").expect("competitions.type"));
        assert!(table_has_column(&conn, "competitions", "title").expect("competitions.title"));
        assert!(table_has_column(&conn, "competitions", "status").expect("competitions.status"));
        assert!(table_has_column(&conn, "competitions", "payload_json").expect("competitions.payload_json"));

        // Existing data preserved losslessly
        let players_count: i64 = conn
            .query_row("SELECT count(*) FROM players", [], |row| row.get(0))
            .expect("count players");
        let matches_count: i64 = conn
            .query_row("SELECT count(*) FROM matches", [], |row| row.get(0))
            .expect("count matches");
        assert_eq!(players_count, 1);
        assert_eq!(matches_count, 1);
        assert!(verify_integrity(&conn).is_ok());
        drop(conn);

        // Verify CRUD & validation through StorageManager
        let mgr = init_manager(&base);
        assert!(mgr
            .save_competition(
                "t_1",
                "invalid",
                "Bad",
                "active",
                "2026-12-21T10:00:00Z",
                "2026-12-21T10:00:00Z",
                &json!({})
            )
            .is_err());

        mgr.save_competition(
            "t_1",
            "tournament",
            "Friday Open",
            "active",
            "2026-12-21T10:00:00Z",
            "2026-12-21T10:05:00Z",
            &json!({ "id": "t_1", "name": "Friday Open" }),
        )
        .expect("save competition");

        let list = mgr.list_competitions().expect("list competitions");
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].title, "Friday Open");

        let fetched = mgr
            .get_competition("t_1")
            .expect("get competition")
            .expect("competition exists");
        assert_eq!(fetched.status, "active");

        mgr.delete_competition("t_1").expect("delete competition");
        assert!(mgr.get_competition("t_1").expect("get after delete").is_none());

        let _ = fs::remove_dir_all(&base);
    }
}
