//! Ícone ao lado do relógio. Fechar a janela só a esconde, para o celular continuar sincronizando e os lembretes chegarem.

use crate::conexao::Conexao;
use std::sync::Arc;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    App, AppHandle, Manager, Window, WindowEvent,
};

/// Mostra a janela, esteja ela escondida ou minimizada.
///
/// # Parâmetros
/// - `app`: aplicativo dono da janela.
pub fn mostrar(app: &AppHandle) {
    if let Some(janela) = app.get_webview_window("main") {
        // Se um passo falhar, os outros ainda ajudam a trazer a janela.
        let _ = janela.show();
        let _ = janela.unminimize();
        let _ = janela.set_focus();
    }
}

/// Decide o que acontece ao fechar a janela.
///
/// # Parâmetros
/// - `janela`: janela que recebeu o evento.
/// - `evento`: o que aconteceu com ela.
pub fn ao_fechar(janela: &Window, evento: &WindowEvent) {
    if let WindowEvent::CloseRequested { api, .. } = evento {
        if janela.state::<Arc<Conexao>>().na_bandeja() && janela.hide().is_ok() {
            api.prevent_close();
        }
    }
}

/// Cria o ícone e o menu dele.
///
/// # Parâmetros
/// - `app`: aplicativo que está abrindo.
pub fn criar(app: &App) -> tauri::Result<()> {
    let abrir = MenuItem::with_id(app, "abrir", "Abrir o Planner", true, None::<&str>)?;
    let sair = MenuItem::with_id(app, "sair", "Sair", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&abrir, &sair])?;
    let mut icone = TrayIconBuilder::with_id("planner")
        .menu(&menu)
        .tooltip("Tokibi Planner")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, evento| match evento.id.as_ref() {
            "abrir" => mostrar(app),
            "sair" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|icone, evento| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = evento {
                mostrar(icone.app_handle());
            }
        });
    if let Some(imagem) = app.default_window_icon().cloned() {
        icone = icone.icon(imagem);
    }
    icone.build(app)?;
    Ok(())
}
