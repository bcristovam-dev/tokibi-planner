//! Casca do Tokibi Planner no Windows: abre a janela e guarda o caderno em disco. As regras ficam em `apps/planner`.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod bandeja;
mod cofre;
mod conexao;
mod instalador;
mod lembretes;
mod protocolo;

use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
};
use tauri::{AppHandle, Manager, State};

/// Nome do arquivo principal. O anterior fica ao lado, com `.anterior`.
const ARQUIVO: &str = "caderno.json";
/// Maior caderno aceito. Um ano cheio ocupa menos de 2 MB.
const LIMITE: usize = 20 * 1024 * 1024;

/// Impede que duas gravações mexam no arquivo ao mesmo tempo.
struct Trava(Mutex<()>);

/// Pasta privada do app, criada se faltar.
///
/// # Parâmetros
/// - `app`: aplicativo em execução, usado só para descobrir a pasta do usuário.
fn pasta(app: &AppHandle) -> Result<PathBuf, String> {
    let pasta = app.path().app_data_dir().map_err(|erro| erro.to_string())?;
    fs::create_dir_all(&pasta).map_err(|erro| erro.to_string())?;
    Ok(pasta)
}

/// Confere se o texto parece um caderno, antes de ele encostar no disco.
///
/// # Parâmetros
/// - `texto`: conteúdo recebido da tela.
fn conferir(texto: &str) -> Result<(), String> {
    if texto.len() > LIMITE {
        return Err("caderno grande demais".into());
    }
    let valor: serde_json::Value = serde_json::from_str(texto).map_err(|_| "caderno inválido".to_string())?;
    if valor.get("versao").and_then(serde_json::Value::as_u64) == Some(1) {
        Ok(())
    } else {
        Err("versão desconhecida".into())
    }
}

/// Escreve em um arquivo ao lado e só então troca, para uma queda de energia nunca deixar o caderno pela metade.
///
/// # Parâmetros
/// - `destino`: arquivo final.
/// - `texto`: conteúdo já conferido.
fn escrever(destino: &Path, texto: &str) -> std::io::Result<()> {
    let novo = destino.with_extension("novo");
    let mut arquivo = fs::File::create(&novo)?;
    arquivo.write_all(texto.as_bytes())?;
    arquivo.sync_all()?;
    drop(arquivo);
    if destino.exists() {
        fs::copy(destino, destino.with_extension("anterior"))?;
    }
    fs::rename(novo, destino)
}

/// Lê o caderno. Se o principal não abrir, tenta o anterior. `None` quer dizer primeira vez.
#[tauri::command]
fn ler_caderno(app: AppHandle, trava: State<'_, Trava>) -> Result<Option<String>, String> {
    let _guarda = trava.0.lock().map_err(|_| "caderno ocupado".to_string())?;
    let principal = pasta(&app)?.join(ARQUIVO);
    let anterior = principal.with_extension("anterior");
    // Tenta os dois na ordem e devolve o primeiro que ainda é um caderno.
    for caminho in [&principal, &anterior] {
        if let Ok(texto) = fs::read_to_string(caminho) {
            if conferir(&texto).is_ok() {
                return Ok(Some(texto));
            }
        }
    }
    // Existe, mas não abre: a tela guarda o conteúdo à parte antes de começar outro.
    Ok(fs::read(&principal).ok().map(|bytes| String::from_utf8_lossy(&bytes).into_owned()))
}

/// Grava o caderno inteiro.
///
/// # Parâmetros
/// - `texto`: caderno em JSON.
#[tauri::command]
fn gravar_caderno(app: AppHandle, trava: State<'_, Trava>, texto: String) -> Result<(), String> {
    conferir(&texto)?;
    let _guarda = trava.0.lock().map_err(|_| "caderno ocupado".to_string())?;
    escrever(&pasta(&app)?.join(ARQUIVO), &texto).map_err(|erro| erro.to_string())
}

/// Salva uma cópia em `Documentos\Tokibi Planner` e devolve onde ficou.
///
/// # Parâmetros
/// - `nome`: nome do arquivo, só com letras, números, ponto e hífen.
/// - `texto`: conteúdo da cópia.
#[tauri::command]
fn exportar_copia(app: AppHandle, nome: String, texto: String) -> Result<String, String> {
    let nome_seguro = nome.ends_with(".json") && nome.len() < 80 && nome.chars().all(|letra| letra.is_ascii_alphanumeric() || letra == '.' || letra == '-');
    if !nome_seguro || texto.len() > LIMITE {
        return Err("cópia recusada".into());
    }
    let destino = app.path().document_dir().map_err(|erro| erro.to_string())?.join("Tokibi Planner");
    fs::create_dir_all(&destino).map_err(|erro| erro.to_string())?;
    fs::write(destino.join(&nome), texto).map_err(|erro| erro.to_string())?;
    Ok(format!("Documentos\\Tokibi Planner\\{nome}"))
}

/// Abre o app. Um segundo clique no atalho só traz de volta a janela que já existe, para nunca haver dois gravando.
fn main() {
    let agenda = Arc::new(lembretes::Agenda::default());
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argumentos, _| {
            if !instalador::veio_com_o_windows(&argumentos) {
                bandeja::mostrar(app);
            }
        }))
        .plugin(tauri_plugin_notification::init())
        .manage(Trava(Mutex::new(())))
        .manage(Arc::clone(&agenda))
        .setup(move |app| {
            conexao::preparar(app.handle())?;
            bandeja::criar(app)?;
            lembretes::vigiar(app.handle().clone(), agenda);
            instalador::esperar_pedido_de_saida(app.handle().clone());
            // A janela nasce escondida. Aberto pelo Windows, o Planner fica só ao lado do relógio.
            if !instalador::veio_com_o_windows(&std::env::args().collect::<Vec<_>>()) {
                bandeja::mostrar(app.handle());
            }
            Ok(())
        })
        .on_window_event(bandeja::ao_fechar)
        .invoke_handler(tauri::generate_handler![ler_caderno, gravar_caderno, exportar_copia, lembretes::agendar_lembretes, conexao::ajustar_bandeja, conexao::conexao_estado, conexao::conexao_convidar, conexao::conexao_cancelar, conexao::conexao_esquecer, conexao::conexao_pedido, conexao::conexao_responder])
        .run(tauri::generate_context!())
        .expect("falha ao abrir o Tokibi Planner");
}
