pub mod netease;
pub mod netease_view;
pub mod qq;
use std::path::{Path, PathBuf};

use serde::Deserialize;
use sha2::{Digest, Sha256};

use crate::error::{AppError, AppResult};
use crate::models::{LyricsPayload, OnlineSearchPage, OnlineTrack};

const AUDIUS_BASE: &str = "https://api.audius.co/v1";
const AUDIUS_APP_NAME: &str = "LuohenMusicPlayer";
const RADIO_BROWSER_BASE: &str = "https://de1.api.radio-browser.info/json";
const ITUNES_SEARCH_URL: &str = "https://itunes.apple.com/search";
const LRCLIB_BASE: &str = "https://lrclib.net/api";

#[derive(Debug, Deserialize)]
struct AudiusListResponse {
    data: Option<Vec<AudiusTrackDto>>,
}

#[derive(Debug, Deserialize)]
struct AudiusTrackDto {
    id: String,
    title: String,
    genre: Option<String>,
    duration: Option<f64>,
    play_count: Option<i64>,
    artwork: Option<AudiusArtwork>,
    user: Option<AudiusUser>,
}

#[derive(Debug, Deserialize)]
struct AudiusArtwork {
    #[serde(rename = "480x480")]
    medium: Option<String>,
    #[serde(rename = "150x150")]
    small: Option<String>,
    #[serde(rename = "1000x1000")]
    large: Option<String>,
}

#[derive(Debug, Deserialize)]
struct AudiusUser {
    name: Option<String>,
    handle: Option<String>,
}

#[derive(Debug, Deserialize)]
struct RadioStationDto {
    stationuuid: String,
    name: String,
    url_resolved: Option<String>,
    url: Option<String>,
    favicon: Option<String>,
    country: Option<String>,
    tags: Option<String>,
    bitrate: Option<u32>,
    codec: Option<String>,
    votes: Option<i64>,
    lastcheckok: Option<u8>,
}

fn build_http_client() -> AppResult<reqwest::Client> {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(12))
        .user_agent("LuohenMusicPlayer/0.1.0")
        .build()
        .map_err(|e| AppError::Internal(format!("HTTP client error: {e}")))
}

fn map_audius_track(dto: AudiusTrackDto) -> OnlineTrack {
    let artist = dto
        .user
        .as_ref()
        .and_then(|u| u.name.clone().or_else(|| u.handle.clone()))
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "Independent Artist".to_string());

    let cover_url = dto.artwork.and_then(|a| {
        a.medium
            .or(a.large)
            .or(a.small)
            .filter(|s| !s.trim().is_empty())
    });

    let genre = dto.genre.unwrap_or_else(|| "Audius".to_string());
    let duration_ms = ((dto.duration.unwrap_or(0.0)) * 1000.0).round() as i64;
    let stream_url = format!(
        "{AUDIUS_BASE}/tracks/{}/stream?app_name={AUDIUS_APP_NAME}",
        dto.id
    );

    OnlineTrack {
        id: dto.id,
        title: dto.title,
        artist,
        album: genre.clone(),
        duration_ms,
        cover_url,
        stream_url,
        genre,
        play_count: dto.play_count.unwrap_or(0),
        format: "STREAM".to_string(),
        source: "audius".to_string(),
        is_live: false,
    }
}

pub async fn search_audius_tracks(
    query: &str,
    limit: u32,
    offset: u32,
) -> AppResult<OnlineSearchPage> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return get_audius_trending(limit, offset).await;
    }

    let client = build_http_client()?;
    let limit_clamped = limit.clamp(1, 50);
    let limit_str = limit_clamped.to_string();
    let offset_str = offset.to_string();
    let resp = client
        .get(format!("{AUDIUS_BASE}/tracks/search"))
        .query(&[
            ("query", trimmed),
            ("limit", limit_str.as_str()),
            ("offset", offset_str.as_str()),
            ("app_name", AUDIUS_APP_NAME),
        ])
        .send()
        .await
        .map_err(|e| AppError::Internal(format!("搜索在线音乐失败: {e}")))?;

    if !resp.status().is_success() {
        return Err(AppError::Internal(format!(
            "Audius API 返回异常状态: {}",
            resp.status()
        )));
    }

    let body: AudiusListResponse = resp
        .json()
        .await
        .map_err(|e| AppError::Internal(format!("解析在线音乐响应失败: {e}")))?;

    let raw = body.data.unwrap_or_default();
    let raw_len = raw.len() as u32;
    let items: Vec<OnlineTrack> = raw
        .into_iter()
        .take(limit_clamped as usize)
        .map(map_audius_track)
        .collect();

    Ok(OnlineSearchPage {
        has_more: raw_len >= limit_clamped,
        next_offset: offset + items.len() as u32,
        items,
    })
}

pub async fn get_audius_trending(limit: u32, offset: u32) -> AppResult<OnlineSearchPage> {
    let client = build_http_client()?;
    let limit_clamped = limit.clamp(1, 50);
    let limit_str = limit_clamped.to_string();
    let offset_str = offset.to_string();
    let resp = client
        .get(format!("{AUDIUS_BASE}/tracks/trending"))
        .query(&[
            ("limit", limit_str.as_str()),
            ("offset", offset_str.as_str()),
            ("app_name", AUDIUS_APP_NAME),
        ])
        .send()
        .await
        .map_err(|e| AppError::Internal(format!("获取热门免费音乐失败: {e}")))?;

    if !resp.status().is_success() {
        return Err(AppError::Internal(format!(
            "Audius 热门接口返回异常: {}",
            resp.status()
        )));
    }

    let body: AudiusListResponse = resp
        .json()
        .await
        .map_err(|e| AppError::Internal(format!("解析热门音乐响应失败: {e}")))?;

    let raw = body.data.unwrap_or_default();
    let raw_len = raw.len() as u32;
    let items: Vec<OnlineTrack> = raw
        .into_iter()
        .take(limit_clamped as usize)
        .map(map_audius_track)
        .collect();

    Ok(OnlineSearchPage {
        has_more: raw_len >= limit_clamped,
        next_offset: offset + items.len() as u32,
        items,
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ItunesSearchResponse {
    results: Option<Vec<ItunesTrackDto>>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ItunesTrackDto {
    track_id: Option<i64>,
    track_name: Option<String>,
    artist_name: Option<String>,
    collection_name: Option<String>,
    primary_genre_name: Option<String>,
    artwork_url100: Option<String>,
    preview_url: Option<String>,
}

pub async fn search_itunes_tracks(
    query: &str,
    limit: u32,
    offset: u32,
) -> AppResult<OnlineSearchPage> {
    let term = if query.trim().is_empty() {
        "周杰伦"
    } else {
        query.trim()
    };
    let limit_clamped = limit.clamp(1, 50);
    let limit_str = limit_clamped.to_string();
    let offset_str = offset.to_string();

    let client = build_http_client()?;
    let resp = client
        .get(ITUNES_SEARCH_URL)
        .query(&[
            ("term", term),
            ("media", "music"),
            ("entity", "song"),
            ("country", "hk"),
            ("lang", "zh_cn"),
            ("limit", limit_str.as_str()),
            ("offset", offset_str.as_str()),
        ])
        .send()
        .await
        .map_err(|e| AppError::Internal(format!("请求 Apple iTunes 接口失败: {e}")))?;

    if !resp.status().is_success() {
        return Err(AppError::Internal(format!(
            "Apple iTunes 接口返回异常: {}",
            resp.status()
        )));
    }

    let body: ItunesSearchResponse = resp
        .json()
        .await
        .map_err(|e| AppError::Internal(format!("解析 Apple iTunes 响应失败: {e}")))?;

    let raw = body.results.unwrap_or_default();
    let raw_len = raw.len() as u32;

    let items: Vec<OnlineTrack> = raw
        .into_iter()
        .filter_map(|dto| {
            let preview_url = dto.preview_url.filter(|u| u.starts_with("https://"))?;
            let title = dto.track_name?.trim().to_string();
            if title.is_empty() {
                return None;
            }
            let artist = dto
                .artist_name
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| "未知歌手".to_string());
            let album = dto
                .collection_name
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| "单曲".to_string());
            let genre = dto
                .primary_genre_name
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| "华语流行".to_string());
            let cover_url = dto
                .artwork_url100
                .map(|u| u.replace("100x100bb", "600x600bb"));

            Some(OnlineTrack {
                id: dto
                    .track_id
                    .map(|v| v.to_string())
                    .unwrap_or_else(|| format!("{artist}-{title}")),
                title,
                artist,
                album,
                duration_ms: 30_000,
                cover_url,
                stream_url: preview_url,
                genre,
                play_count: 0,
                format: "30s 试听".to_string(),
                source: "itunes".to_string(),
                is_live: false,
            })
        })
        .collect();

    Ok(OnlineSearchPage {
        has_more: raw_len >= limit_clamped,
        next_offset: offset + raw_len,
        items,
    })
}

pub async fn search_radio_stations(
    query: Option<&str>,
    category: Option<&str>,
    limit: u32,
    offset: u32,
) -> AppResult<OnlineSearchPage> {
    let client = build_http_client()?;
    let limit_clamped = limit.clamp(1, 40);
    let fetch_limit = (limit_clamped * 3).min(120);
    let limit_str = fetch_limit.to_string();
    let offset_str = offset.to_string();
    let trimmed = query.unwrap_or("").trim();
    let cat = category.unwrap_or("chinese").trim();

    let resp = if !trimmed.is_empty() {
        client
            .get(format!("{RADIO_BROWSER_BASE}/stations/search"))
            .query(&[
                ("name", trimmed),
                ("limit", limit_str.as_str()),
                ("offset", offset_str.as_str()),
                ("hidebroken", "true"),
                ("order", "votes"),
                ("reverse", "true"),
            ])
            .send()
            .await
    } else {
        match cat {
            "tw" => {
                client
                    .get(format!(
                        "{RADIO_BROWSER_BASE}/stations/bycountrycodeexact/TW"
                    ))
                    .query(&[
                        ("limit", limit_str.as_str()),
                        ("offset", offset_str.as_str()),
                        ("hidebroken", "true"),
                        ("order", "votes"),
                        ("reverse", "true"),
                    ])
                    .send()
                    .await
            }
            "hk" => {
                client
                    .get(format!(
                        "{RADIO_BROWSER_BASE}/stations/bycountrycodeexact/HK"
                    ))
                    .query(&[
                        ("limit", limit_str.as_str()),
                        ("offset", offset_str.as_str()),
                        ("hidebroken", "true"),
                        ("order", "votes"),
                        ("reverse", "true"),
                    ])
                    .send()
                    .await
            }
            "cantopop" => {
                client
                    .get(format!("{RADIO_BROWSER_BASE}/stations/search"))
                    .query(&[
                        ("tag", "cantopop"),
                        ("limit", limit_str.as_str()),
                        ("offset", offset_str.as_str()),
                        ("hidebroken", "true"),
                        ("order", "votes"),
                        ("reverse", "true"),
                    ])
                    .send()
                    .await
            }
            "mandopop" => {
                client
                    .get(format!("{RADIO_BROWSER_BASE}/stations/search"))
                    .query(&[
                        ("tag", "mandopop"),
                        ("limit", limit_str.as_str()),
                        ("offset", offset_str.as_str()),
                        ("hidebroken", "true"),
                        ("order", "votes"),
                        ("reverse", "true"),
                    ])
                    .send()
                    .await
            }
            "global" => {
                client
                    .get(format!("{RADIO_BROWSER_BASE}/stations/topvote"))
                    .query(&[
                        ("limit", limit_str.as_str()),
                        ("offset", offset_str.as_str()),
                        ("hidebroken", "true"),
                    ])
                    .send()
                    .await
            }
            _ => {
                // Default: Chinese music radio stations
                client
                    .get(format!("{RADIO_BROWSER_BASE}/stations/search"))
                    .query(&[
                        ("tag", "chinese"),
                        ("limit", limit_str.as_str()),
                        ("offset", offset_str.as_str()),
                        ("hidebroken", "true"),
                        ("order", "votes"),
                        ("reverse", "true"),
                    ])
                    .send()
                    .await
            }
        }
    }
    .map_err(|e| AppError::Internal(format!("请求在线电台失败: {e}")))?;

    if !resp.status().is_success() {
        return Err(AppError::Internal(format!(
            "Radio Browser 返回异常: {}",
            resp.status()
        )));
    }

    let stations: Vec<RadioStationDto> = resp
        .json()
        .await
        .map_err(|e| AppError::Internal(format!("解析电台列表失败: {e}")))?;

    let raw_count = stations.len() as u32;
    let mut consumed = 0u32;
    let mut items: Vec<OnlineTrack> = Vec::with_capacity(limit_clamped as usize);

    for st in stations {
        consumed += 1;
        if st.lastcheckok == Some(0) {
            continue;
        }
        let Some(stream_url) = st
            .url_resolved
            .or(st.url)
            .filter(|u| u.starts_with("https://"))
        else {
            continue;
        };
        let lower_url = stream_url.to_ascii_lowercase();
        if lower_url.ends_with(".pls") || lower_url.ends_with(".m3u") {
            continue;
        }
        let codec_raw = st.codec.unwrap_or_default().trim().to_ascii_uppercase();
        if !codec_raw.is_empty()
            && !matches!(codec_raw.as_str(), "MP3" | "AAC" | "AAC+" | "M4A" | "MP4")
        {
            continue;
        }
        let title = st.name.trim().to_string();
        if title.is_empty() {
            continue;
        }
        let country = st
            .country
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| "Global Radio".to_string());
        let first_tag = st
            .tags
            .as_deref()
            .and_then(|t| t.split(',').next())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("LIVE")
            .to_string();
        let codec = if codec_raw.is_empty() {
            "LIVE".to_string()
        } else {
            codec_raw
        };
        let format = match st.bitrate {
            Some(b) if b > 0 => format!("{codec} {b}k"),
            _ => codec,
        };
        let cover_url = st.favicon.filter(|u| u.starts_with("https://"));

        items.push(OnlineTrack {
            id: st.stationuuid,
            title,
            artist: country,
            album: first_tag.clone(),
            duration_ms: 0,
            cover_url,
            stream_url,
            genre: first_tag,
            play_count: st.votes.unwrap_or(0),
            format,
            source: "radio-browser".to_string(),
            is_live: true,
        });

        if items.len() >= limit_clamped as usize {
            break;
        }
    }

    let has_more = consumed < raw_count || raw_count >= fetch_limit;
    Ok(OnlineSearchPage {
        items,
        has_more,
        next_offset: offset + consumed,
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LrcLibRecord {
    synced_lyrics: Option<String>,
    plain_lyrics: Option<String>,
}

fn lyrics_cache_path(cache_dir: &Path, title: &str, artist: &str) -> PathBuf {
    let mut hasher = Sha256::new();
    hasher.update(title.trim().to_ascii_lowercase().as_bytes());
    hasher.update(b"|");
    hasher.update(artist.trim().to_ascii_lowercase().as_bytes());
    let key = hex::encode(hasher.finalize());
    cache_dir.join(format!("{key}.lrc"))
}

pub async fn fetch_lrclib_lyrics(
    title: &str,
    artist: &str,
    album: &str,
    duration_ms: i64,
    lyrics_cache_dir: &Path,
) -> AppResult<Option<LyricsPayload>> {
    let clean_title = title.trim();
    if clean_title.is_empty() {
        return Ok(None);
    }

    let clean_artist = if artist.trim() == "未知歌手" {
        ""
    } else {
        artist.trim()
    };

    let cache_file = lyrics_cache_path(lyrics_cache_dir, clean_title, clean_artist);
    if cache_file.is_file() {
        if let Ok(cached) = std::fs::read_to_string(&cache_file) {
            if !cached.trim().is_empty() {
                return Ok(Some(LyricsPayload {
                    source: "lrclib-cache".to_string(),
                    raw_text: cached,
                }));
            }
        }
    }

    let client = build_http_client()?;

    // 1. Try exact match first when artist & full track duration (> 45s) are available
    let mut chosen: Option<String> = None;
    if !clean_artist.is_empty() && duration_ms > 45_000 {
        let dur_sec = (duration_ms / 1000).to_string();
        let clean_album = if album.trim() == "未知专辑" {
            ""
        } else {
            album.trim()
        };
        if let Ok(resp) = client
            .get(format!("{LRCLIB_BASE}/get"))
            .query(&[
                ("track_name", clean_title),
                ("artist_name", clean_artist),
                ("album_name", clean_album),
                ("duration", dur_sec.as_str()),
            ])
            .send()
            .await
        {
            if resp.status().is_success() {
                if let Ok(rec) = resp.json::<LrcLibRecord>().await {
                    chosen = rec
                        .synced_lyrics
                        .filter(|s| !s.trim().is_empty())
                        .or_else(|| rec.plain_lyrics.filter(|s| !s.trim().is_empty()));
                }
            }
        }
    }

    // 2. Fallback to structured search (prioritize synced lyrics)
    if chosen.is_none() {
        let mut req = client
            .get(format!("{LRCLIB_BASE}/search"))
            .query(&[("track_name", clean_title)]);
        if !clean_artist.is_empty() {
            req = req.query(&[("artist_name", clean_artist)]);
        }
        if let Ok(resp) = req.send().await {
            if resp.status().is_success() {
                if let Ok(records) = resp.json::<Vec<LrcLibRecord>>().await {
                    chosen = records
                        .iter()
                        .find_map(|r| r.synced_lyrics.clone().filter(|s| !s.trim().is_empty()))
                        .or_else(|| {
                            records
                                .into_iter()
                                .find_map(|r| r.plain_lyrics.filter(|s| !s.trim().is_empty()))
                        });
                }
            }
        }
    }

    // 3. Broad query fallback when structured search returns nothing
    if chosen.is_none() {
        let query = if clean_artist.is_empty() {
            clean_title.to_string()
        } else {
            format!("{clean_title} {clean_artist}")
        };
        if let Ok(resp) = client
            .get(format!("{LRCLIB_BASE}/search"))
            .query(&[("q", query.as_str())])
            .send()
            .await
        {
            if resp.status().is_success() {
                if let Ok(records) = resp.json::<Vec<LrcLibRecord>>().await {
                    chosen = records
                        .iter()
                        .find_map(|r| r.synced_lyrics.clone().filter(|s| !s.trim().is_empty()))
                        .or_else(|| {
                            records
                                .into_iter()
                                .find_map(|r| r.plain_lyrics.filter(|s| !s.trim().is_empty()))
                        });
                }
            }
        }
    }

    if let Some(raw_text) = chosen {
        let _ = std::fs::create_dir_all(lyrics_cache_dir);
        let _ = std::fs::write(&cache_file, &raw_text);
        return Ok(Some(LyricsPayload {
            source: "lrclib".to_string(),
            raw_text,
        }));
    }

    Ok(None)
}

fn sanitize_filename(input: &str) -> String {
    let cleaned: String = input
        .chars()
        .map(|c| match c {
            '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' => '_',
            _ => c,
        })
        .collect();
    let trimmed = cleaned.trim().trim_matches('.');
    if trimmed.is_empty() {
        "track".to_string()
    } else {
        trimmed.chars().take(80).collect()
    }
}

pub async fn download_remote_audio_to_dir(
    stream_url: &str,
    title: &str,
    artist: &str,
    cover_url: Option<&str>,
    download_dir: &Path,
    cover_cache_dir: &Path,
) -> AppResult<(PathBuf, Option<String>)> {
    if !stream_url.starts_with("https://") {
        return Err(AppError::InvalidInput("仅支持下载 HTTPS 音频流".into()));
    }

    std::fs::create_dir_all(download_dir)?;
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(90))
        .user_agent("LuohenMusicPlayer/0.1.0")
        .build()
        .map_err(|e| AppError::Internal(format!("HTTP client error: {e}")))?;

    let resp = client
        .get(stream_url)
        .send()
        .await
        .map_err(|e| AppError::Internal(format!("下载请求失败: {e}")))?;

    if !resp.status().is_success() {
        return Err(AppError::Internal(format!(
            "远端拒绝下载 (HTTP {})",
            resp.status().as_u16()
        )));
    }

    let ext = resp
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .map(|ct| {
            let lower = ct.to_ascii_lowercase();
            if lower.contains("flac") {
                "flac"
            } else if lower.contains("aac") || lower.contains("mp4") || lower.contains("m4a") {
                "m4a"
            } else if lower.contains("ogg") {
                "ogg"
            } else if lower.contains("wav") {
                "wav"
            } else {
                "mp3"
            }
        })
        .unwrap_or("mp3");

    let bytes = resp
        .bytes()
        .await
        .map_err(|e| AppError::Internal(format!("读取音频数据失败: {e}")))?;

    if bytes.is_empty() {
        return Err(AppError::Internal("下载的音频内容为空".into()));
    }

    let safe_artist = sanitize_filename(artist);
    let safe_title = sanitize_filename(title);
    let dest = download_dir.join(format!("{safe_artist} - {safe_title}.{ext}"));
    std::fs::write(&dest, &bytes)?;

    // Optionally cache cover image
    let mut cached_cover: Option<String> = None;
    if let Some(curl) = cover_url.filter(|u| u.starts_with("https://")) {
        if let Ok(cresp) = client.get(curl).send().await {
            if cresp.status().is_success() {
                if let Ok(cbytes) = cresp.bytes().await {
                    if !cbytes.is_empty() {
                        let _ = std::fs::create_dir_all(cover_cache_dir);
                        let mut hasher = Sha256::new();
                        hasher.update(&cbytes);
                        let hash = hex::encode(hasher.finalize());
                        let cpath = cover_cache_dir.join(format!("{hash}.jpg"));
                        if !cpath.exists() {
                            let _ = std::fs::write(&cpath, &cbytes);
                        }
                        cached_cover = Some(cpath.to_string_lossy().to_string());
                    }
                }
            }
        }
    }

    Ok((dest, cached_cover))
}
