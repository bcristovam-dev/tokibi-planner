//! O WebView2, componente da Microsoft que desenha as telas do instalador e do Planner. Veio do instalador do Tokibi Desktop.
//!
//! O Windows 11 já vem com ele. Em um Windows 10 sem ele, o instalador pede licença, baixa da Microsoft, confere a assinatura e
//! instala antes de abrir a primeira tela.

use crate::sistema::largo;
use std::{io, path::Path, process::Command};
use windows::{
    core::{w, PCWSTR},
    Win32::{
        Foundation::HWND,
        Security::WinTrust::{WinVerifyTrust, WINTRUST_ACTION_GENERIC_VERIFY_V2, WINTRUST_DATA, WINTRUST_DATA_0, WINTRUST_FILE_INFO, WTD_CHOICE_FILE, WTD_REVOKE_NONE, WTD_SAFER_FLAG, WTD_STATEACTION_IGNORE, WTD_UI_NONE},
        System::Com::Urlmon::URLDownloadToFileW,
        UI::WindowsAndMessaging::{MessageBoxW, IDOK, IDYES, MB_ICONERROR, MB_ICONQUESTION, MB_OK, MB_OKCANCEL, MB_SETFOREGROUND, MB_YESNO, MESSAGEBOX_RESULT, MESSAGEBOX_STYLE},
    },
};

/// Endereço fixo da Microsoft para o instalador do WebView2.
const ENDERECO: PCWSTR = w!("https://go.microsoft.com/fwlink/p/?LinkId=2124703");

/// `true` se o WebView2 está instalado.
pub fn pronto() -> bool {
    tauri::webview_version().is_ok()
}

/// Mostra uma caixa simples do Windows, para quando as telas ainda não podem abrir.
///
/// # Parâmetros
/// - `texto`: mensagem.
/// - `estilo`: botões e ícone.
fn dizer(texto: &str, estilo: MESSAGEBOX_STYLE) -> MESSAGEBOX_RESULT {
    let texto = largo(texto);
    // SAFETY: os textos valem durante a chamada, que só volta quando a pessoa responde.
    unsafe { MessageBoxW(None, PCWSTR(texto.as_ptr()), w!("Tokibi Planner"), estilo | MB_SETFOREGROUND) }
}

/// Mostra um erro. Parâmetro `texto`: mensagem.
pub fn avisar(texto: &str) {
    dizer(texto, MB_OK | MB_ICONERROR);
}

/// Faz uma pergunta de sim ou não. Parâmetro `texto`: pergunta.
pub fn perguntar(texto: &str) -> bool {
    dizer(texto, MB_YESNO | MB_ICONQUESTION) == IDYES
}

/// Instala o WebView2, se a pessoa aceitar. Devolve `true` quando ele está pronto.
pub fn instalar() -> bool {
    let pergunta = "O Planner precisa do WebView2, um componente da Microsoft que falta neste Windows.\n\nPosso baixar e instalar agora? São cerca de 2 MB para começar.";
    if dizer(pergunta, MB_OKCANCEL | MB_ICONQUESTION) != IDOK {
        return false;
    }
    let arquivo = std::env::temp_dir().join(format!("tokibi-webview2-{}.exe", std::process::id()));
    let feito = baixar(&arquivo).and_then(|()| {
        if !assinado(&arquivo) {
            return Err(io::Error::new(io::ErrorKind::InvalidData, "assinatura_recusada"));
        }
        Command::new(&arquivo).args(["/silent", "/install"]).status().map(drop)
    });
    let _ = std::fs::remove_file(&arquivo);
    if feito.is_ok() && pronto() {
        return true;
    }
    avisar("Não deu para instalar o WebView2. Confira a internet e abra o instalador de novo.");
    false
}

/// Baixa o instalador do WebView2. Parâmetro `arquivo`: onde gravar.
fn baixar(arquivo: &Path) -> io::Result<()> {
    let arquivo = largo(arquivo);
    // SAFETY: os textos valem durante a chamada, que espera o fim do download.
    unsafe { URLDownloadToFileW(None, ENDERECO, PCWSTR(arquivo.as_ptr()), 0, None) }?;
    Ok(())
}

/// Confere se um programa tem uma assinatura reconhecida pelo Windows. Parâmetro `arquivo`: programa baixado.
fn assinado(arquivo: &Path) -> bool {
    let caminho = largo(arquivo);
    let mut alvo = WINTRUST_FILE_INFO { cbStruct: size_of::<WINTRUST_FILE_INFO>() as u32, pcwszFilePath: PCWSTR(caminho.as_ptr()), ..Default::default() };
    let mut dados = WINTRUST_DATA {
        cbStruct: size_of::<WINTRUST_DATA>() as u32,
        dwUIChoice: WTD_UI_NONE,
        fdwRevocationChecks: WTD_REVOKE_NONE,
        dwUnionChoice: WTD_CHOICE_FILE,
        Anonymous: WINTRUST_DATA_0 { pFile: &mut alvo },
        dwStateAction: WTD_STATEACTION_IGNORE,
        dwProvFlags: WTD_SAFER_FLAG,
        ..Default::default()
    };
    let mut acao = WINTRUST_ACTION_GENERIC_VERIFY_V2;
    // SAFETY: as estruturas levam o próprio tamanho e vivem durante a chamada. Zero é assinatura aceita.
    unsafe { WinVerifyTrust(HWND::default(), &mut acao, (&raw mut dados).cast()) == 0 }
}
