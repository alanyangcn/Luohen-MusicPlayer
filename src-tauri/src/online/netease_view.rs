use crate::error::{AppError, AppResult};
use serde::Deserialize;
use tauri::{
    webview::NewWindowResponse, AppHandle, LogicalPosition, LogicalSize, Manager, Rect, Url,
    WebviewBuilder, WebviewUrl,
};

const LABEL: &str = "netease-official";
const HEADER: f64 = 56.;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", tag = "action")]
pub enum Action {
    Library,
    Song { id: String },
    Reload,
    Resize,
    Close,
}

fn allowed(url: &Url) -> bool {
    url.scheme() == "https" && url.host_str() == Some("music.163.com") && url.port().is_none()
}

fn target(action: Action) -> AppResult<Url> {
    let route = match action {
        Action::Library => "my/".to_owned(),
        Action::Song { id } => {
            let id = id
                .parse::<u64>()
                .map_err(|_| AppError::InvalidInput("歌曲 ID 无效".into()))?;
            format!("song?id={id}")
        }
        _ => return Err(AppError::InvalidInput("无效的网易云页面".into())),
    };
    Url::parse(&format!("https://music.163.com/#/{route}"))
        .map_err(|_| AppError::Internal("网易云地址无效".into()))
}

fn view_error(e: tauri::Error) -> AppError {
    AppError::Internal(format!("网易云内嵌页面操作失败：{e}"))
}

pub fn update(app: AppHandle, action: Action) -> AppResult<()> {
    let view = app.get_webview(LABEL);
    match action {
        Action::Close => {
            if let Some(view) = view {
                view.close().map_err(view_error)?;
            }
            return Ok(());
        }
        Action::Reload => {
            if let Some(view) = view {
                view.reload().map_err(view_error)?;
            }
            return Ok(());
        }
        _ => {}
    }
    let window = app
        .get_window("main")
        .ok_or_else(|| AppError::NotFound("主窗口".into()))?;
    let scale = window.scale_factor().map_err(view_error)?;
    let bounds = window
        .inner_size()
        .map_err(view_error)?
        .to_logical::<f64>(scale);
    let position = LogicalPosition::new(0., HEADER);
    let size = LogicalSize::new(bounds.width.max(1.), (bounds.height - HEADER).max(1.));
    if matches!(action, Action::Resize) {
        if let Some(view) = view {
            view.set_bounds(Rect {
                position: position.into(),
                size: size.into(),
            })
            .map_err(view_error)?;
        }
        return Ok(());
    }
    let url = target(action)?;
    if let Some(view) = view {
        return view.navigate(url).map_err(view_error);
    }
    let builder = WebviewBuilder::new(LABEL, WebviewUrl::External(url))
        .on_navigation(allowed)
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .on_download(|_, _| false);
    window
        .add_child(builder, position, size)
        .map_err(view_error)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_official_https_pages() {
        assert!(allowed(&target(Action::Library).unwrap()));
        assert!(target(Action::Song {
            id: "12&x=3".into()
        })
        .is_err());
        for raw in [
            "http://music.163.com/",
            "https://music.163.com.example.org/",
            "https://music.163.com:8443/",
            "tauri://localhost/",
        ] {
            assert!(!allowed(&Url::parse(raw).unwrap()));
        }
    }
}
