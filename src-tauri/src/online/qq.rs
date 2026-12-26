use std::sync::{Arc, Mutex};
use std::time::Duration;

use base64::{engine::general_purpose::STANDARD, Engine};
use qqmusic_api::{
    models::login::QRCodeLoginEvents, modules::login::MobileLoginEvent, Client, Platform,
};
use serde::Serialize;
use tokio::time::timeout;

use crate::error::{AppError, AppResult};
use crate::models::{CatalogPage, CatalogSong};

#[derive(Clone, Default, Serialize, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
pub enum Phase {
    #[default]
    Idle,
    Connecting,
    Waiting,
    Scanned,
    Expired,
    Refused,
    Failed,
    SignedIn,
}

#[derive(Default)]
struct Session {
    phase: Phase,
    image: Option<String>,
    client: Option<Client>,
}

#[derive(Default)]
pub struct QqAccount {
    session: Arc<Mutex<Session>>,
    task: Option<tokio::task::JoinHandle<()>>,
}

#[derive(Serialize)]
pub struct Status {
    phase: Phase,
    image: Option<String>,
}

#[derive(Serialize)]
pub struct Playlist {
    id: String,
    title: String,
    count: i64,
}

fn failure(msg: &str) -> AppError {
    AppError::Internal(msg.into())
}

impl QqAccount {
    pub fn status(&self) -> AppResult<Status> {
        let state = self
            .session
            .lock()
            .map_err(|_| failure("无法读取 QQ 音乐会话"))?;
        Ok(Status {
            phase: state.phase.clone(),
            image: state.image.clone(),
        })
    }

    pub fn clear(&mut self) {
        if let Some(task) = self.task.take() {
            task.abort();
        }
        // 每次扫码独立持有会话，取消后的旧任务不能覆盖新账号。
        self.session = Arc::default();
    }

    pub fn start(&mut self) -> AppResult<Status> {
        if self.status()?.phase == Phase::SignedIn {
            return Err(failure("请先退出当前 QQ 音乐账号"));
        }
        self.clear();
        let session = Arc::new(Mutex::new(Session {
            phase: Phase::Connecting,
            ..Session::default()
        }));
        self.session = session.clone();
        self.task = Some(tokio::spawn(async move {
            let outcome = timeout(Duration::from_secs(150), login(session.clone())).await;
            let (phase, client) = match outcome {
                Ok(Ok(result)) => result,
                Ok(Err(_)) => (Phase::Failed, None),
                Err(_) => (Phase::Expired, None),
            };
            if let Ok(mut state) = session.lock() {
                *state = Session {
                    phase,
                    image: None,
                    client,
                };
            }
        }));
        self.status()
    }

    pub fn client(&self) -> AppResult<Client> {
        self.session
            .lock()
            .ok()
            .and_then(|state| state.client.clone())
            .ok_or_else(|| failure("请先登录 QQ 音乐"))
    }
}

async fn login(session: Arc<Mutex<Session>>) -> AppResult<(Phase, Option<Client>)> {
    use MobileLoginEvent::*;
    let client = Client::new(None, Some(Platform::Desktop)).map_err(|_| failure("初始化失败"))?;
    let qr = timeout(Duration::from_secs(15), client.login.get_pc_qr())
        .await
        .map_err(|_| failure("请求超时"))?
        .map_err(|_| failure("二维码获取失败"))?;
    if !qr.data.starts_with(b"\x89PNG") || qr.data.len() > 512 * 1024 {
        return Err(failure("二维码格式错误"));
    }
    let image = format!("data:image/png;base64,{}", STANDARD.encode(&qr.data));
    let observe = Arc::new(move |event| {
        if let Ok(mut state) = session.lock() {
            match event {
                Subscribed => {
                    state.phase = Phase::Waiting;
                    state.image = Some(image.clone());
                }
                Scanned | CredentialsParsed | Exchanging => {
                    state.phase = Phase::Scanned;
                    state.image = None;
                }
                _ => {}
            }
        }
    });
    let events = client
        .login
        .checking_mobile_qrcode_observed(&qr, Duration::from_secs(120), observe)
        .await
        .map_err(|_| failure("登录连接中断"))?;
    let result = events
        .into_iter()
        .last()
        .ok_or_else(|| failure("未收到登录结果"))?;
    match result.event {
        QRCodeLoginEvents::Done => {
            let credential = result
                .credential
                .filter(|c| c.musicid > 0 && !c.musickey.is_empty())
                .ok_or_else(|| failure("账号凭据无效"))?;
            client.set_credential(credential);
            Ok((Phase::SignedIn, Some(client)))
        }
        QRCodeLoginEvents::Refuse => Ok((Phase::Refused, None)),
        _ => Ok((Phase::Expired, None)),
    }
}

pub async fn playlists(client: Client) -> AppResult<Vec<Playlist>> {
    let cred = client.credential();
    let response = timeout(
        Duration::from_secs(15),
        client.user.get_created_songlist(cred.musicid, Some(&cred)),
    )
    .await
    .map_err(|_| failure("歌单请求超时"))?
    .map_err(|_| failure("获取 QQ 音乐歌单失败，请重试或重新登录"))?;
    Ok(response
        .playlists
        .into_iter()
        .filter(|p| !p.invalid && p.base.id > 0)
        .map(|p| Playlist {
            id: p.base.id.to_string(),
            title: p.base.title,
            count: p.base.songnum,
        })
        .collect())
}

pub async fn songs(client: Client, id: String, page: u32) -> AppResult<CatalogPage> {
    let id = id
        .parse::<i64>()
        .ok()
        .filter(|id| *id > 0)
        .ok_or_else(|| AppError::InvalidInput("无效歌单".into()))?;
    let page = page.max(1);
    let result = timeout(
        Duration::from_secs(15),
        client
            .songlist
            .get_detail(id, 0, 30, page.into(), true, false, false),
    )
    .await
    .map_err(|_| failure("歌曲请求超时"))?
    .map_err(|_| failure("读取 QQ 音乐歌单失败"))?;
    let items: Vec<_> = result
        .songs
        .into_iter()
        .map(|song| CatalogSong {
            id: song.id.to_string(),
            title: if song.title.is_empty() {
                song.name
            } else {
                song.title
            },
            artist: song
                .singer
                .into_iter()
                .map(|s| s.name)
                .collect::<Vec<_>>()
                .join(" / "),
            album: song.album.name,
            duration_ms: song.interval.saturating_mul(1000),
            cover_url: None,
        })
        .collect();
    let next_offset = page.saturating_mul(30);
    Ok(CatalogPage {
        has_more: !items.is_empty()
            && (result.hasmore > 0 || result.total > i64::from(next_offset)),
        items,
        next_offset,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clear_detaches_old_login() {
        let mut account = QqAccount::default();
        let old = account.session.clone();
        account.clear();
        old.lock().unwrap().phase = Phase::SignedIn;
        assert_eq!(account.status().unwrap().phase, Phase::Idle);
        assert!(account.client().is_err());
    }

    #[test]
    #[ignore = "仅测试二维码与扫码通道，不确认登录"]
    fn live_challenge() {
        tauri::async_runtime::block_on(async {
            let mut account = QqAccount::default();
            account.start().unwrap();
            for _ in 0..100 {
                tokio::time::sleep(Duration::from_millis(250)).await;
                let status = account.status().unwrap();
                if status.phase != Phase::Connecting {
                    assert_eq!(status.phase, Phase::Waiting);
                    assert!(status.image.is_some());
                    account.clear();
                    return;
                }
            }
            panic!("未连接到扫码通道");
        });
    }
}
