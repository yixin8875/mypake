//! Windows history state for the injected floating navigation bar.
//!
//! `nav_bar.js` draws the back / forward / home buttons, but a page cannot ask
//! WebView2 whether either direction is available. This module answers that:
//! it subscribes to `HistoryChanged` and forwards `CanGoBack` / `CanGoForward`
//! to `window.__pakeNavState`, which shows or greys the buttons. The bar stays
//! hidden while the app is at its first page.

use tauri::WebviewWindow;
use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2;

/// Subscribes the window's webview to history changes and publishes the first
/// state immediately. The handler lives as long as the webview does.
pub fn install(window: &WebviewWindow) {
    let window = window.clone();
    let scheduled = window.clone().with_webview(move |webview| {
        let controller = webview.controller();
        let core = unsafe { controller.CoreWebView2() };
        let Ok(core) = core else {
            eprintln!("[Pake] Failed to read WebView2 for the navigation bar");
            return;
        };

        publish(&window, &core);

        // HistoryChanged covers in-page history API calls. It can fire before
        // the new document's initialization scripts run, so a navigation also
        // publishes again once its document has finished loading.
        let history_window = window.clone();
        let history_handler = webview2_com::HistoryChangedEventHandler::create(Box::new(
            move |sender, _args| {
                if let Some(core) = sender {
                    publish(&history_window, &core);
                }
                Ok(())
            },
        ));
        let loaded_window = window.clone();
        let loaded_handler = webview2_com::NavigationCompletedEventHandler::create(Box::new(
            move |sender, _args| {
                if let Some(core) = sender {
                    publish(&loaded_window, &core);
                }
                Ok(())
            },
        ));
        let mut history_token = 0;
        let mut loaded_token = 0;
        unsafe {
            let _ = core.add_HistoryChanged(&history_handler, &mut history_token);
            let _ = core.add_NavigationCompleted(&loaded_handler, &mut loaded_token);
        }
    });

    if let Err(error) = scheduled {
        eprintln!("[Pake] Failed to install the navigation bar state: {error}");
    }
}

fn publish(window: &WebviewWindow, core: &ICoreWebView2) {
    let mut can_back = windows_core::BOOL(0);
    let mut can_forward = windows_core::BOOL(0);
    unsafe {
        let _ = core.CanGoBack(&mut can_back);
        let _ = core.CanGoForward(&mut can_forward);
    }
    let _ = window.eval(format!(
        "window.__pakeNavState&&window.__pakeNavState({{back:{},forward:{}}})",
        can_back.as_bool(),
        can_forward.as_bool()
    ));
}
