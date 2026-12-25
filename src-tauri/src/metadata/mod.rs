use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use lofty::file::{AudioFile, TaggedFileExt};
use lofty::picture::MimeType;
use lofty::prelude::{Accessor, ItemKey};
use sha2::{Digest, Sha256};

use crate::db::NewTrackInput;
use crate::models::LyricsPayload;

const AUDIO_EXTENSIONS: &[&str] = &[
    "mp3", "flac", "wav", "m4a", "aac", "ogg", "opus", "alac", "aiff", "aif", "wma",
];

pub fn is_supported_audio(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|ext| AUDIO_EXTENSIONS.contains(&ext.to_ascii_lowercase().as_str()))
        .unwrap_or(false)
}

pub fn file_mtime_and_size(path: &Path) -> (i64, i64) {
    match fs::metadata(path) {
        Ok(meta) => {
            let mtime = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_millis() as i64)
                .unwrap_or(0);
            (mtime, meta.len() as i64)
        }
        Err(_) => (0, 0),
    }
}

pub fn extract_track_metadata(path: &Path, cover_cache_dir: &Path) -> NewTrackInput {
    let (modified_ms, file_size) = file_mtime_and_size(path);
    let fallback_title = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("Unknown Track")
        .to_string();
    let format = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_uppercase())
        .unwrap_or_default();

    let mut title = fallback_title;
    let mut artist = "未知歌手".to_string();
    let mut album = "未知专辑".to_string();
    let mut album_artist = String::new();
    let mut track_number = None;
    let mut year = None;
    let mut duration_ms = 0i64;
    let mut bitrate_kbps = None;
    let mut sample_rate = None;
    let mut cover_path = None;

    if let Ok(tagged_file) = lofty::read_from_path(path) {
        let props = tagged_file.properties();
        duration_ms = props.duration().as_millis() as i64;
        bitrate_kbps = props.audio_bitrate();
        sample_rate = props.sample_rate();

        if let Some(tag) = tagged_file
            .primary_tag()
            .or_else(|| tagged_file.first_tag())
        {
            if let Some(t) = tag.title() {
                let s = t.trim();
                if !s.is_empty() {
                    title = s.to_string();
                }
            }
            if let Some(a) = tag.artist() {
                let s = a.trim();
                if !s.is_empty() {
                    artist = s.to_string();
                }
            }
            if let Some(al) = tag.album() {
                let s = al.trim();
                if !s.is_empty() {
                    album = s.to_string();
                }
            }
            if let Some(aa) = tag.get_string(&ItemKey::AlbumArtist) {
                album_artist = aa.trim().to_string();
            }
            track_number = tag.track();
            year = tag.year();

            if let Some(pic) = tag.pictures().first() {
                cover_path = cache_cover_image(pic.data(), pic.mime_type(), cover_cache_dir);
            }
        }
    }

    if album_artist.is_empty() {
        album_artist = artist.clone();
    }

    NewTrackInput {
        path: path.to_string_lossy().to_string(),
        title,
        artist,
        album,
        album_artist,
        track_number,
        year,
        duration_ms,
        bitrate_kbps,
        sample_rate,
        format,
        file_size,
        modified_ms,
        cover_path,
    }
}

fn cache_cover_image(
    bytes: &[u8],
    mime: Option<&MimeType>,
    cover_cache_dir: &Path,
) -> Option<String> {
    if bytes.is_empty() {
        return None;
    }
    fs::create_dir_all(cover_cache_dir).ok()?;
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    let hash_hex = hex::encode(hasher.finalize());
    let ext = match mime {
        Some(MimeType::Png) => "png",
        Some(MimeType::Gif) => "gif",
        Some(MimeType::Bmp) => "bmp",
        Some(MimeType::Unknown(s)) if s.eq_ignore_ascii_case("image/webp") => "webp",
        _ => "jpg",
    };
    let dest: PathBuf = cover_cache_dir.join(format!("{hash_hex}.{ext}"));
    if !dest.exists() {
        fs::write(&dest, bytes).ok()?;
    }
    Some(dest.to_string_lossy().to_string())
}

pub fn read_lyrics_for_track(audio_path: &Path) -> Option<LyricsPayload> {
    // 1. Check sidecar .lrc file first
    let lrc_path = audio_path.with_extension("lrc");
    if lrc_path.is_file() {
        if let Ok(raw_text) = fs::read_to_string(&lrc_path) {
            if !raw_text.trim().is_empty() {
                return Some(LyricsPayload {
                    source: "lrc".to_string(),
                    raw_text,
                });
            }
        }
    }

    // 2. Fallback to embedded lyrics tag (USLT / LYRICS)
    if let Ok(tagged_file) = lofty::read_from_path(audio_path) {
        if let Some(tag) = tagged_file
            .primary_tag()
            .or_else(|| tagged_file.first_tag())
        {
            if let Some(lyrics) = tag.get_string(&ItemKey::Lyrics) {
                if !lyrics.trim().is_empty() {
                    return Some(LyricsPayload {
                        source: "embedded".to_string(),
                        raw_text: lyrics.to_string(),
                    });
                }
            }
        }
    }

    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_supported_audio_extensions() {
        assert!(is_supported_audio(Path::new("/music/song.FLAC")));
        assert!(is_supported_audio(Path::new("/music/song.mp3")));
        assert!(is_supported_audio(Path::new("/music/song.m4a")));
        assert!(!is_supported_audio(Path::new("/music/cover.jpg")));
        assert!(!is_supported_audio(Path::new("/music/lyrics.lrc")));
    }
}
