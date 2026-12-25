use std::collections::HashMap;
use std::path::Path;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{params, Connection, OptionalExtension};

use crate::error::{AppError, AppResult};
use crate::models::{FolderRecord, Playlist, Track};

pub struct DbState {
    conn: Mutex<Connection>,
}

pub struct NewTrackInput {
    pub path: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub album_artist: String,
    pub track_number: Option<u32>,
    pub year: Option<u32>,
    pub duration_ms: i64,
    pub bitrate_kbps: Option<u32>,
    pub sample_rate: Option<u32>,
    pub format: String,
    pub file_size: i64,
    pub modified_ms: i64,
    pub cover_path: Option<String>,
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

impl DbState {
    pub fn open(db_path: &Path) -> AppResult<Self> {
        if let Some(parent) = db_path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let conn = Connection::open(db_path)?;
        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA foreign_keys = ON;
             PRAGMA synchronous = NORMAL;",
        )?;
        migrate(&conn)?;
        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    pub fn open_in_memory() -> AppResult<Self> {
        let conn = Connection::open_in_memory()?;
        conn.execute_batch("PRAGMA foreign_keys = ON;")?;
        migrate(&conn)?;
        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    fn lock_conn(&self) -> AppResult<std::sync::MutexGuard<'_, Connection>> {
        self.conn
            .lock()
            .map_err(|_| AppError::Internal("Database lock poisoned".to_string()))
    }

    pub fn add_folder(&self, path: &str) -> AppResult<FolderRecord> {
        let trimmed = path.trim();
        if trimmed.is_empty() {
            return Err(AppError::InvalidInput("Folder path cannot be empty".into()));
        }
        let conn = self.lock_conn()?;
        let ts = now_ms();
        conn.execute(
            "INSERT OR IGNORE INTO folders (path, added_at) VALUES (?1, ?2)",
            params![trimmed, ts],
        )?;
        let record = conn.query_row(
            "SELECT id, path, added_at FROM folders WHERE path = ?1",
            params![trimmed],
            |row| {
                Ok(FolderRecord {
                    id: row.get(0)?,
                    path: row.get(1)?,
                    added_at: row.get(2)?,
                })
            },
        )?;
        Ok(record)
    }

    pub fn remove_folder(&self, folder_id: i64) -> AppResult<usize> {
        let conn = self.lock_conn()?;
        let folder_path: Option<String> = conn
            .query_row(
                "SELECT path FROM folders WHERE id = ?1",
                params![folder_id],
                |row| row.get(0),
            )
            .optional()?;

        let Some(path) = folder_path else {
            return Ok(0);
        };

        conn.execute("DELETE FROM folders WHERE id = ?1", params![folder_id])?;
        let prefix = if path.ends_with('/') || path.ends_with('\\') {
            format!("{path}%")
        } else {
            format!("{path}/%")
        };
        let prefix_win = format!("{path}\\%");
        let removed = conn.execute(
            "DELETE FROM tracks WHERE path = ?1 OR path LIKE ?2 OR path LIKE ?3",
            params![path, prefix, prefix_win],
        )?;
        Ok(removed)
    }

    pub fn list_folders(&self) -> AppResult<Vec<FolderRecord>> {
        let conn = self.lock_conn()?;
        let mut stmt =
            conn.prepare("SELECT id, path, added_at FROM folders ORDER BY added_at DESC")?;
        let rows = stmt
            .query_map([], |row| {
                Ok(FolderRecord {
                    id: row.get(0)?,
                    path: row.get(1)?,
                    added_at: row.get(2)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    pub fn get_existing_track_mtimes(&self) -> AppResult<HashMap<String, i64>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare("SELECT path, modified_ms FROM tracks")?;
        let mut map = HashMap::new();
        let rows = stmt.query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?))
        })?;
        for row in rows {
            let (p, m) = row?;
            map.insert(p, m);
        }
        Ok(map)
    }

    pub fn upsert_track(&self, input: &NewTrackInput) -> AppResult<bool> {
        let conn = self.lock_conn()?;
        let ts = now_ms();
        let exists: bool = conn
            .query_row(
                "SELECT 1 FROM tracks WHERE path = ?1",
                params![input.path],
                |_| Ok(true),
            )
            .optional()?
            .unwrap_or(false);

        if exists {
            conn.execute(
                "UPDATE tracks SET
                    title = ?2,
                    artist = ?3,
                    album = ?4,
                    album_artist = ?5,
                    track_number = ?6,
                    year = ?7,
                    duration_ms = ?8,
                    bitrate_kbps = ?9,
                    sample_rate = ?10,
                    format = ?11,
                    file_size = ?12,
                    modified_ms = ?13,
                    cover_path = ?14
                 WHERE path = ?1",
                params![
                    input.path,
                    input.title,
                    input.artist,
                    input.album,
                    input.album_artist,
                    input.track_number,
                    input.year,
                    input.duration_ms,
                    input.bitrate_kbps,
                    input.sample_rate,
                    input.format,
                    input.file_size,
                    input.modified_ms,
                    input.cover_path,
                ],
            )?;
            Ok(false)
        } else {
            conn.execute(
                "INSERT INTO tracks (
                    path, title, artist, album, album_artist, track_number, year,
                    duration_ms, bitrate_kbps, sample_rate, format, file_size,
                    modified_ms, cover_path, is_favorite, play_count, last_played_at, added_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, 0, 0, NULL, ?15)",
                params![
                    input.path,
                    input.title,
                    input.artist,
                    input.album,
                    input.album_artist,
                    input.track_number,
                    input.year,
                    input.duration_ms,
                    input.bitrate_kbps,
                    input.sample_rate,
                    input.format,
                    input.file_size,
                    input.modified_ms,
                    input.cover_path,
                    ts,
                ],
            )?;
            Ok(true)
        }
    }

    pub fn remove_tracks_by_paths(&self, paths: &[String]) -> AppResult<usize> {
        if paths.is_empty() {
            return Ok(0);
        }
        let mut conn = self.lock_conn()?;
        let tx = conn.transaction()?;
        let mut removed = 0usize;
        {
            let mut stmt = tx.prepare("DELETE FROM tracks WHERE path = ?1")?;
            for p in paths {
                removed += stmt.execute(params![p])?;
            }
        }
        tx.commit()?;
        Ok(removed)
    }

    pub fn list_tracks(&self) -> AppResult<Vec<Track>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT id, path, title, artist, album, album_artist, track_number, year,
                    duration_ms, bitrate_kbps, sample_rate, format, file_size, modified_ms,
                    cover_path, is_favorite, play_count, last_played_at, added_at
             FROM tracks
             ORDER BY added_at DESC, id DESC",
        )?;
        let rows = stmt
            .query_map([], map_track_row)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    pub fn toggle_favorite(&self, track_id: i64) -> AppResult<bool> {
        let conn = self.lock_conn()?;
        let current: Option<i64> = conn
            .query_row(
                "SELECT is_favorite FROM tracks WHERE id = ?1",
                params![track_id],
                |row| row.get(0),
            )
            .optional()?;
        let Some(val) = current else {
            return Err(AppError::NotFound(format!("Track {track_id} not found")));
        };
        let next = if val == 0 { 1 } else { 0 };
        conn.execute(
            "UPDATE tracks SET is_favorite = ?2 WHERE id = ?1",
            params![track_id, next],
        )?;
        Ok(next == 1)
    }

    pub fn record_play(&self, track_id: i64) -> AppResult<()> {
        let conn = self.lock_conn()?;
        let ts = now_ms();
        conn.execute(
            "UPDATE tracks SET play_count = play_count + 1, last_played_at = ?2 WHERE id = ?1",
            params![track_id, ts],
        )?;
        Ok(())
    }

    pub fn list_playlists(&self) -> AppResult<Vec<Playlist>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT p.id, p.name, COUNT(pt.track_id) as track_count, p.created_at, p.updated_at
             FROM playlists p
             LEFT JOIN playlist_tracks pt ON p.id = pt.playlist_id
             GROUP BY p.id
             ORDER BY p.created_at DESC",
        )?;
        let rows = stmt
            .query_map([], |row| {
                Ok(Playlist {
                    id: row.get(0)?,
                    name: row.get(1)?,
                    track_count: row.get(2)?,
                    created_at: row.get(3)?,
                    updated_at: row.get(4)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    pub fn create_playlist(&self, name: &str) -> AppResult<Playlist> {
        let trimmed = name.trim();
        if trimmed.is_empty() {
            return Err(AppError::InvalidInput("歌单名称不能为空".into()));
        }
        let conn = self.lock_conn()?;
        let ts = now_ms();
        conn.execute(
            "INSERT INTO playlists (name, created_at, updated_at) VALUES (?1, ?2, ?2)",
            params![trimmed, ts],
        )?;
        let id = conn.last_insert_rowid();
        Ok(Playlist {
            id,
            name: trimmed.to_string(),
            track_count: 0,
            created_at: ts,
            updated_at: ts,
        })
    }

    pub fn rename_playlist(&self, playlist_id: i64, new_name: &str) -> AppResult<()> {
        let trimmed = new_name.trim();
        if trimmed.is_empty() {
            return Err(AppError::InvalidInput("歌单名称不能为空".into()));
        }
        let conn = self.lock_conn()?;
        let ts = now_ms();
        let affected = conn.execute(
            "UPDATE playlists SET name = ?2, updated_at = ?3 WHERE id = ?1",
            params![playlist_id, trimmed, ts],
        )?;
        if affected == 0 {
            return Err(AppError::NotFound(format!("Playlist {playlist_id} not found")));
        }
        Ok(())
    }

    pub fn delete_playlist(&self, playlist_id: i64) -> AppResult<()> {
        let conn = self.lock_conn()?;
        conn.execute("DELETE FROM playlists WHERE id = ?1", params![playlist_id])?;
        Ok(())
    }

    pub fn get_playlist_tracks(&self, playlist_id: i64) -> AppResult<Vec<Track>> {
        let conn = self.lock_conn()?;
        let mut stmt = conn.prepare(
            "SELECT t.id, t.path, t.title, t.artist, t.album, t.album_artist, t.track_number, t.year,
                    t.duration_ms, t.bitrate_kbps, t.sample_rate, t.format, t.file_size, t.modified_ms,
                    t.cover_path, t.is_favorite, t.play_count, t.last_played_at, t.added_at
             FROM tracks t
             INNER JOIN playlist_tracks pt ON pt.track_id = t.id
             WHERE pt.playlist_id = ?1
             ORDER BY pt.position ASC, pt.added_at ASC",
        )?;
        let rows = stmt
            .query_map(params![playlist_id], map_track_row)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    pub fn add_track_to_playlist(&self, playlist_id: i64, track_id: i64) -> AppResult<()> {
        let conn = self.lock_conn()?;
        let ts = now_ms();
        let next_pos: i64 = conn.query_row(
            "SELECT COALESCE(MAX(position), -1) + 1 FROM playlist_tracks WHERE playlist_id = ?1",
            params![playlist_id],
            |row| row.get(0),
        )?;
        conn.execute(
            "INSERT OR IGNORE INTO playlist_tracks (playlist_id, track_id, position, added_at)
             VALUES (?1, ?2, ?3, ?4)",
            params![playlist_id, track_id, next_pos, ts],
        )?;
        conn.execute(
            "UPDATE playlists SET updated_at = ?2 WHERE id = ?1",
            params![playlist_id, ts],
        )?;
        Ok(())
    }

    pub fn remove_track_from_playlist(&self, playlist_id: i64, track_id: i64) -> AppResult<()> {
        let conn = self.lock_conn()?;
        let ts = now_ms();
        conn.execute(
            "DELETE FROM playlist_tracks WHERE playlist_id = ?1 AND track_id = ?2",
            params![playlist_id, track_id],
        )?;
        conn.execute(
            "UPDATE playlists SET updated_at = ?2 WHERE id = ?1",
            params![playlist_id, ts],
        )?;
        Ok(())
    }
}

fn map_track_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<Track> {
    Ok(Track {
        id: row.get(0)?,
        path: row.get(1)?,
        title: row.get(2)?,
        artist: row.get(3)?,
        album: row.get(4)?,
        album_artist: row.get(5)?,
        track_number: row.get(6)?,
        year: row.get(7)?,
        duration_ms: row.get(8)?,
        bitrate_kbps: row.get(9)?,
        sample_rate: row.get(10)?,
        format: row.get(11)?,
        file_size: row.get(12)?,
        modified_ms: row.get(13)?,
        cover_path: row.get(14)?,
        is_favorite: row.get::<_, i64>(15)? != 0,
        play_count: row.get(16)?,
        last_played_at: row.get(17)?,
        added_at: row.get(18)?,
    })
}

fn migrate(conn: &Connection) -> AppResult<()> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS schema_migrations (
            version INTEGER PRIMARY KEY,
            applied_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS folders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            path TEXT NOT NULL UNIQUE,
            added_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS tracks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            path TEXT NOT NULL UNIQUE,
            title TEXT NOT NULL,
            artist TEXT NOT NULL,
            album TEXT NOT NULL,
            album_artist TEXT NOT NULL DEFAULT '',
            track_number INTEGER,
            year INTEGER,
            duration_ms INTEGER NOT NULL DEFAULT 0,
            bitrate_kbps INTEGER,
            sample_rate INTEGER,
            format TEXT NOT NULL DEFAULT '',
            file_size INTEGER NOT NULL DEFAULT 0,
            modified_ms INTEGER NOT NULL DEFAULT 0,
            cover_path TEXT,
            is_favorite INTEGER NOT NULL DEFAULT 0,
            play_count INTEGER NOT NULL DEFAULT 0,
            last_played_at INTEGER,
            added_at INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist);
        CREATE INDEX IF NOT EXISTS idx_tracks_album ON tracks(album);
        CREATE INDEX IF NOT EXISTS idx_tracks_favorite ON tracks(is_favorite);
        CREATE INDEX IF NOT EXISTS idx_tracks_last_played ON tracks(last_played_at);

        CREATE TABLE IF NOT EXISTS playlists (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS playlist_tracks (
            playlist_id INTEGER NOT NULL,
            track_id INTEGER NOT NULL,
            position INTEGER NOT NULL DEFAULT 0,
            added_at INTEGER NOT NULL,
            PRIMARY KEY (playlist_id, track_id),
            FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
            FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
        );",
    )?;
    conn.execute(
        "INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (1, ?1)",
        params![now_ms()],
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_track(path: &str, title: &str) -> NewTrackInput {
        NewTrackInput {
            path: path.to_string(),
            title: title.to_string(),
            artist: "Test Artist".to_string(),
            album: "Test Album".to_string(),
            album_artist: "Test Artist".to_string(),
            track_number: Some(1),
            year: Some(2025),
            duration_ms: 210_000,
            bitrate_kbps: Some(320),
            sample_rate: Some(44_100),
            format: "FLAC".to_string(),
            file_size: 10_000_000,
            modified_ms: 1_700_000_000,
            cover_path: None,
        }
    }

    #[test]
    fn test_db_track_and_playlist_lifecycle() {
        let db = DbState::open_in_memory().expect("open memory db");
        let folder = db.add_folder("/music/test").expect("add folder");
        assert_eq!(folder.path, "/music/test");

        let inserted = db
            .upsert_track(&sample_track("/music/test/a.flac", "Song A"))
            .expect("insert track");
        assert!(inserted);

        let updated = db
            .upsert_track(&sample_track("/music/test/a.flac", "Song A Remastered"))
            .expect("update track");
        assert!(!updated);

        let tracks = db.list_tracks().expect("list tracks");
        assert_eq!(tracks.len(), 1);
        assert_eq!(tracks[0].title, "Song A Remastered");

        let fav = db.toggle_favorite(tracks[0].id).expect("toggle fav");
        assert!(fav);
        db.record_play(tracks[0].id).expect("record play");

        let pl = db.create_playlist("Night Drive").expect("create playlist");
        db.add_track_to_playlist(pl.id, tracks[0].id)
            .expect("add track to playlist");
        let pl_tracks = db.get_playlist_tracks(pl.id).expect("playlist tracks");
        assert_eq!(pl_tracks.len(), 1);
        assert_eq!(pl_tracks[0].play_count, 1);

        db.rename_playlist(pl.id, "Late Night").expect("rename");
        let playlists = db.list_playlists().expect("list playlists");
        assert_eq!(playlists[0].name, "Late Night");
        assert_eq!(playlists[0].track_count, 1);
    }
}
