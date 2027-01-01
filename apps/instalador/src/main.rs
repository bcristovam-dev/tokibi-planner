//! Instalador, atualizador e desinstalador do Tokibi Planner, em um programa só.
//!
//! - Com o pacote no fim do arquivo, ele instala ou atualiza.
//! - Sem o pacote e dentro da pasta do Planner, ele remove.
//! - Com `--montar` e `--conferir`, usados por `montar.mjs`, ele cola o Planner em uma cópia de si mesmo e confere o resultado.
#![windows_subsystem = "windows"]

#[cfg(windows)]
mod ajudante;
mod aperto;
#[cfg(windows)]
mod janela;
mod motor;
mod pacote;
#[cfg(windows)]
mod sistema;
#[cfg(windows)]
mod webview;

#[cfg(all(not(windows), not(test)))]
compile_error!("O instalador do Tokibi Planner só existe para Windows. Fora dele, rode só os testes.");

#[cfg(windows)]
fn main() {
    let argumentos: Vec<std::ffi::OsString> = std::env::args_os().skip(1).collect();
    std::process::exit(match entrada::comecar(&argumentos) {
        Ok(()) => 0,
        Err(erro) => {
            // Na montagem, a saída é lida pelo script. Com janela, a pessoa já viu o aviso.
            eprintln!("Instalador do Planner: {erro}");
            1
        }
    });
}

#[cfg(windows)]
mod entrada {
    use crate::{ajudante, janela, motor, pacote, sistema, webview};
    use std::{
        ffi::OsString,
        io,
        path::{Path, PathBuf},
        time::Duration,
    };
    use windows::{
        core::{w, PCWSTR},
        Win32::{
            Foundation::{GetLastError, ERROR_ALREADY_EXISTS},
            System::Threading::CreateMutexW,
            UI::WindowsAndMessaging::{FindWindowW, SetForegroundWindow, ShowWindow, SW_RESTORE},
        },
    };

    /// Começo do nome das pastas temporárias do desinstalador.
    const TEMPORARIA: &str = "tokibi-planner-remover-";

    /// Escolhe o que fazer a partir da linha de comando.
    ///
    /// # Parâmetros
    /// - `argumentos`: argumentos sem o nome do programa.
    pub fn comecar(argumentos: &[OsString]) -> io::Result<()> {
        let programa = std::env::current_exe()?;
        let palavra = |posicao: usize| argumentos.get(posicao).and_then(|argumento| argumento.to_str()).unwrap_or_default();
        match (palavra(0), argumentos.len()) {
            ("--montar", 4) => {
                let pacote = pacote::montar(&programa, Path::new(&argumentos[1]), palavra(2), Path::new(&argumentos[3]))?;
                println!("Planner {} dentro da lata: ocupa {} MB instalado.", pacote.versao, pacote.ocupa() / 1_000_000);
                Ok(())
            }
            ("--conferir", 2) => {
                let pacote = pacote::Pacote::abrir(Path::new(&argumentos[1]))?.ok_or(io::ErrorKind::NotFound)?;
                println!("Pacote {} conferido: {} bytes iguais aos da compilação.", pacote.versao, pacote.programa()?.len());
                Ok(())
            }
            (ajudante::ARGUMENTO, 3) => ajudante::servir(palavra(1), palavra(2)),
            ("--limpar", 2) => {
                // Se o Planner voltou para a pasta, ela não é mais uma sobra.
                if let Some(pasta) = motor::conferir_pasta(Path::new(&argumentos[1])).ok().filter(|_| sistema::anterior().is_none()) {
                    motor::apagar(&pasta, None);
                }
                Ok(())
            }
            ("--remover", 3) => {
                // A cópia dentro da pasta precisa sair antes, senão ela segura o próprio arquivo.
                sistema::esperar_processo(palavra(2).parse().unwrap_or(0), Duration::from_secs(10));
                remover(programa, Path::new(&argumentos[1]))
            }
            _ => abrir(programa),
        }
    }

    /// Abre as telas de instalação ou, sem pacote, passa para a remoção. Parâmetro `programa`: este executável.
    fn abrir(programa: PathBuf) -> io::Result<()> {
        match pacote::Pacote::abrir(&programa) {
            Ok(Some(pacote)) => {
                let Some(_unica) = primeira_janela() else { return Ok(()) };
                if !webview::pronto() && !webview::instalar() {
                    return Ok(());
                }
                mostrar(janela::Lata::nova(programa, Some(pacote), sistema::anterior(), None))
            }
            Ok(None) if programa.parent().is_some_and(|pasta| pasta.join(motor::PROGRAMA).is_file()) => sair_da_pasta(&programa),
            _ => {
                webview::avisar("O arquivo do instalador está incompleto. Baixe de novo e tente outra vez.");
                Ok(())
            }
        }
    }

    /// Abre a janela e avisa se ela não puder abrir, porque sem ela nada mais aparece. Parâmetro `lata`: situação da instalação.
    fn mostrar(lata: janela::Lata) -> io::Result<()> {
        janela::mostrar(lata).map_err(|erro| {
            webview::avisar(&format!("A janela do instalador não abriu.\n\n{erro}"));
            io::Error::other(erro)
        })
    }

    /// Garante uma janela por vez. Se já houver uma, ela vem para a frente.
    fn primeira_janela() -> Option<sistema::Alca> {
        // SAFETY: os textos valem durante cada chamada, e o handle fica com quem chamou até o fim do programa.
        unsafe {
            let unica = sistema::Alca(CreateMutexW(None, false, w!("Local\\TokibiPlanner.Lata")).ok()?);
            if GetLastError() != ERROR_ALREADY_EXISTS {
                return Some(unica);
            }
            for titulo in janela::TITULOS {
                let titulo = sistema::largo(titulo);
                if let Ok(janela) = FindWindowW(PCWSTR::null(), PCWSTR(titulo.as_ptr())) {
                    let _ = ShowWindow(janela, SW_RESTORE);
                    let _ = SetForegroundWindow(janela);
                }
            }
            None
        }
    }

    /// Abre uma cópia do desinstalador fora da pasta, que assim pode ser apagada inteira.
    ///
    /// # Parâmetros
    /// - `programa`: o desinstalador dentro da pasta.
    fn sair_da_pasta(programa: &Path) -> io::Result<()> {
        let temporaria = std::env::temp_dir();
        // As cópias de remoções anteriores já não têm uso.
        for item in std::fs::read_dir(&temporaria).into_iter().flatten().flatten() {
            if item.file_name().to_string_lossy().starts_with(TEMPORARIA) {
                let _ = std::fs::remove_dir_all(item.path());
            }
        }
        let lugar = temporaria.join(format!("{TEMPORARIA}{}", std::process::id()));
        std::fs::create_dir_all(&lugar)?;
        let copia = lugar.join("Remover o Planner.exe");
        std::fs::copy(programa, &copia)?;
        let pasta = programa.parent().unwrap_or(programa);
        std::process::Command::new(copia).arg("--remover").arg(pasta).arg(std::process::id().to_string()).current_dir(&lugar).spawn()?;
        Ok(())
    }

    /// Mostra a tela de remoção. Sem o WebView2, pergunta em uma caixa simples do Windows.
    ///
    /// # Parâmetros
    /// - `programa`: esta cópia, fora da pasta.
    /// - `pasta`: pasta da instalação.
    fn remover(programa: PathBuf, pasta: &Path) -> io::Result<()> {
        let Some(pasta) = motor::conferir_pasta(pasta).ok().filter(|pasta| pasta.join(motor::PROGRAMA).is_file()) else {
            webview::avisar("O Planner não está mais nesta pasta.");
            return Ok(());
        };
        let Some(_unica) = primeira_janela() else { return Ok(()) };
        if webview::pronto() {
            return mostrar(janela::Lata::nova(programa, None, None, Some(pasta)));
        }
        if webview::perguntar("Remover o Tokibi Planner? Seu caderno fica guardado.") {
            if let Err(falha) = janela::tirar(&programa, &pasta, true, 0) {
                webview::avisar(&format!("A remoção parou em:\n{}\n\n{}", falha.caminho, falha.detalhe));
            }
        }
        Ok(())
    }
}
