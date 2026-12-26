use super::build_http_client;
use crate::error::{AppError, AppResult};
use crate::models::{CatalogPage, CatalogSong};
use serde::Deserialize;

#[derive(Deserialize)]
struct Response {
    code: i32,
    result: Option<ResultData>,
}

#[derive(Deserialize)]
struct ResultData {
    #[serde(alias = "tracks")]
    songs: Option<Vec<Song>>,
    #[serde(rename = "songCount")]
    count: Option<usize>,
}

#[derive(Deserialize)]
struct Song {
    id: u64,
    name: String,
    #[serde(alias = "ar")]
    artists: Vec<Artist>,
    #[serde(alias = "al")]
    album: Album,
    #[serde(alias = "dt")]
    duration: i64,
}

#[derive(Deserialize)]
struct Artist {
    name: Option<String>,
}

#[derive(Deserialize)]
struct Album {
    name: Option<String>,
    #[serde(rename = "picUrl")]
    cover: Option<String>,
}

fn cover_url(raw: String) -> Option<String> {
    let mut url = reqwest::Url::parse(&raw).ok()?;
    if !matches!(url.scheme(), "http" | "https") || !url.host_str()?.ends_with(".music.126.net") {
        return None;
    }
    url.set_scheme("https").ok()?;
    url.set_query(Some("param=160y160"));
    Some(url.into())
}

impl From<Song> for CatalogSong {
    fn from(song: Song) -> Self {
        Self {
            id: song.id.to_string(),
            title: song.name,
            artist: song
                .artists
                .into_iter()
                .filter_map(|a| a.name)
                .collect::<Vec<_>>()
                .join(" / "),
            album: song.album.name.unwrap_or_default(),
            duration_ms: song.duration,
            cover_url: song.album.cover.and_then(cover_url),
        }
    }
}

fn page(body: Response, chart: bool, limit: u32, offset: u32) -> AppResult<CatalogPage> {
    if body.code != 200 {
        return Err(AppError::Internal(format!(
            "网易云曲库暂不可用（{}）",
            body.code
        )));
    }
    let result = body
        .result
        .ok_or_else(|| AppError::Internal("网易云未返回曲库数据".into()))?;
    let songs = result.songs.unwrap_or_default();
    // 榜单一次返回整榜，关键词搜索已在服务端分页。
    let start = if chart { offset as usize } else { 0 };
    let total = if chart {
        songs.len()
    } else {
        result.count.unwrap_or(offset as usize + songs.len())
    };
    let items: Vec<_> = songs
        .into_iter()
        .skip(start)
        .take(limit as usize)
        .map(Into::into)
        .collect();
    let next_offset = offset.saturating_add(items.len() as u32);
    Ok(CatalogPage {
        has_more: next_offset > offset && (next_offset as usize) < total,
        items,
        next_offset,
    })
}

pub async fn search(query: &str, limit: u32, offset: u32) -> AppResult<CatalogPage> {
    let client = build_http_client()?;
    let limit = limit.clamp(1, 50);
    let query = query.trim();
    let chart = matches!(query, "" | "热歌榜" | "新歌榜" | "飙升榜");
    let request = if chart {
        let id = match query {
            "新歌榜" => "3779629",
            "飙升榜" => "19723756",
            _ => "3778678",
        };
        client
            .get("https://music.163.com/api/playlist/detail")
            .query(&[("id", id)])
    } else {
        client
            .get("https://music.163.com/api/cloudsearch/pc")
            .query(&[
                ("s", query),
                ("type", "1"),
                ("limit", &limit.to_string()),
                ("offset", &offset.to_string()),
            ])
    };
    let body = request
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|e| AppError::Internal(format!("网易云请求失败：{}", e.without_url())))?
        .json::<Response>()
        .await
        .map_err(|_| AppError::Internal("无法解析网易云曲库数据".into()))?;
    page(body, chart, limit, offset)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn search_page_uses_server_offset() {
        let body = serde_json::from_str(r#"{"code":200,"result":{"songCount":22,"songs":[{"id":1,"name":"歌","ar":[{"name":"甲"},{"name":"乙"}],"al":{"picUrl":"http://p1.music.126.net/a.jpg"},"dt":123}]}}"#).unwrap();
        let p = page(body, false, 1, 20).unwrap();
        assert_eq!(p.items[0].artist, "甲 / 乙");
        assert_eq!(
            p.items[0].cover_url.as_deref(),
            Some("https://p1.music.126.net/a.jpg?param=160y160")
        );
        assert!(p.has_more);
        assert_eq!(p.next_offset, 21);
    }

    #[test]
    fn chart_slices_locally() {
        let body = serde_json::from_str(r#"{"code":200,"result":{"tracks":[{"id":1,"name":"A","artists":[],"album":{},"duration":1},{"id":2,"name":"B","artists":[],"album":{},"duration":2}]}}"#).unwrap();
        let p = page(body, true, 1, 1).unwrap();
        assert_eq!(p.items[0].id, "2");
        assert!(!p.has_more);
    }

    #[test]
    #[ignore = "需要连接网易云曲库"]
    fn live_catalog() {
        tauri::async_runtime::block_on(async {
            for query in ["热歌榜", "新歌榜", "飙升榜", "陈奕迅"] {
                let p = search(query, 20, 0).await.unwrap();
                assert_eq!(p.items.len(), 20, "{query}");
                assert!(p.has_more);
                assert!(p.items[0].cover_url.is_some());
                let next = search(query, 20, p.next_offset).await.unwrap();
                assert_ne!(next.items[0].id, p.items[0].id);
            }
        });
    }
}
