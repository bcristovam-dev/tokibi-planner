//! O ajudante com permissão de administrador, usado só quando a pessoa escolhe uma pasta protegida. Veio do instalador do Tokibi
//! Desktop.
//!
//! A janela continua sem privilégio. Quem copia é uma segunda cópia deste programa, que o Windows só abre depois da confirmação
//! da pessoa. As duas conversam por um canal de mão única, com nome sorteado, e a janela confere se quem conectou é mesmo o
//! ajudante que ela abriu.

use crate::{
    motor::{self, Falha, Parte},
    pacote::Pacote,
    sistema::{largo, Alca, SoArquivos},
};
use serde::{Deserialize, Serialize};
use std::{
    fs::{File, OpenOptions},
    hash::{BuildHasher, Hasher},
    io::{self, BufRead, BufReader, Read, Write},
    os::windows::io::FromRawHandle,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc,
    },
    time::Duration,
};
use windows::{
    core::{w, PCWSTR},
    Win32::{
        Foundation::{ERROR_CANCELLED, HANDLE, HWND, INVALID_HANDLE_VALUE, WAIT_OBJECT_0},
        Storage::FileSystem::{MoveFileExW, FILE_FLAG_FIRST_PIPE_INSTANCE, MOVEFILE_DELAY_UNTIL_REBOOT, PIPE_ACCESS_INBOUND},
        System::{
            Pipes::{ConnectNamedPipe, CreateNamedPipeW, GetNamedPipeClientProcessId, PIPE_READMODE_BYTE, PIPE_REJECT_REMOTE_CLIENTS, PIPE_TYPE_BYTE, PIPE_WAIT},
            Threading::{CreateEventW, GetProcessId, OpenEventW, SetEvent, WaitForSingleObject, INFINITE, PROCESS_SYNCHRONIZE, SYNCHRONIZATION_ACCESS_RIGHTS},
        },
        UI::Shell::{ShellExecuteExW, SEE_MASK_NOASYNC, SEE_MASK_NOCLOSEPROCESS, SHELLEXECUTEINFOW},
    },
};

/// Argumento que liga este modo.
pub const ARGUMENTO: &str = "--ajudante";
/// Começo do nome do canal.
const CANAL: &str = "tokibi-planner-lata-";

/// O que o ajudante deve fazer.
#[derive(Deserialize, Serialize)]
#[serde(tag = "tipo", rename_all = "lowercase")]
pub enum Ordem {
    /// Copia o Planner. `anterior` é a pasta antiga a esvaziar, se ela mudou.
    Instalar { pasta: PathBuf, anterior: Option<PathBuf> },
    Remover { pasta: PathBuf },
}

/// O que o ajudante conta de volta, uma linha por vez.
#[derive(Deserialize, Serialize)]
#[serde(tag = "tipo", rename_all = "lowercase")]
enum Recado {
    Andamento { parte: Parte, valor: f64 },
    Pronto { presos: usize },
    Falhou { falha: Falha },
}

/// Escreve um texto só com letras e números, para passar inteiro pela linha de comando.
fn em_hexa(dados: &[u8]) -> String {
    dados.iter().map(|byte| format!("{byte:02x}")).collect()
}

/// Desfaz [`em_hexa`]. `None` se o texto não for hexadecimal.
fn de_hexa(texto: &str) -> Option<Vec<u8>> {
    if texto.len() % 2 != 0 || !texto.is_ascii() {
        return None;
    }
    (0..texto.len()).step_by(2).map(|em| u8::from_str_radix(&texto[em..em + 2], 16).ok()).collect()
}

/// Um número que outro programa não adivinha, para o nome do canal.
fn sorte() -> u64 {
    // `RandomState` começa com chaves sorteadas pelo sistema.
    let mut mistura = std::hash::RandomState::new().build_hasher();
    mistura.write_u32(std::process::id());
    mistura.finish()
}

/// Abre o ajudante, espera ele terminar e repassa o andamento.
///
/// # Parâmetros
/// - `programa`: executável a abrir: o instalador ou, na remoção, o desinstalador instalado.
/// - `dona`: janela que pede a permissão.
/// - `ordem`: o que fazer.
/// - `parar`: vira `true` quando a pessoa desiste.
/// - `avisar`: recebe a parte atual e o avanço, de 0 a 1.
///
/// # Retorno
/// Quantos arquivos ficaram presos, na remoção. A falha `permissao` significa que a pessoa não confirmou.
pub fn chamar(programa: &Path, dona: isize, ordem: &Ordem, parar: &Arc<AtomicBool>, avisar: &mut dyn FnMut(Parte, f64)) -> Result<usize, Falha> {
    let falhou = |erro: io::Error| Falha::sistema(programa, &erro);
    let nome = format!("{CANAL}{:016x}{:016x}", sorte(), sorte());
    let caminho = format!(r"\\.\pipe\{nome}");
    let caminho_largo = largo(&caminho);
    // SAFETY: o canal pertence a esta função. `File`, mais abaixo, passa a ser o dono e fecha.
    let canal = unsafe { CreateNamedPipeW(PCWSTR(caminho_largo.as_ptr()), PIPE_ACCESS_INBOUND | FILE_FLAG_FIRST_PIPE_INSTANCE, PIPE_TYPE_BYTE | PIPE_READMODE_BYTE | PIPE_WAIT | PIPE_REJECT_REMOTE_CLIENTS, 1, 0, 64 * 1024, 0, None) };
    if canal == INVALID_HANDLE_VALUE {
        return Err(falhou(io::Error::last_os_error()));
    }
    // SAFETY: handle válido e sem outro dono.
    let leitura = unsafe { File::from_raw_handle(canal.0) };
    let nome_do_evento = largo(format!("Local\\{nome}"));
    // SAFETY: evento manual, começando apagado. A `Alca` fecha no fim.
    let desistir = Alca(unsafe { CreateEventW(None, true, false, PCWSTR(nome_do_evento.as_ptr())) }.map_err(|erro| falhou(erro.into()))?);
    let crua = serde_json::to_vec(ordem).map_err(|erro| Falha::nova("windows", programa, erro))?;
    let processo = pedir_permissao(programa, dona, &format!("{ARGUMENTO} {nome} {}", em_hexa(&crua)))?;

    // Se o ajudante fechar antes de conectar, a espera abaixo nunca acabaria. Esta thread conecta no lugar dele.
    let conectou = Arc::new(AtomicBool::new(false));
    let vigia = {
        let (conectou, parar) = (conectou.clone(), parar.clone());
        let (processo, desistir) = (processo.0 .0 as isize, desistir.0 .0 as isize);
        std::thread::spawn(move || {
            // Olha a cada 100 ms se a pessoa cancelou, até o ajudante sair.
            // SAFETY: os dois handles vivem até o `join` no fim da função.
            while unsafe { WaitForSingleObject(HANDLE(processo as _), 100) } != WAIT_OBJECT_0 {
                if parar.load(Ordering::Acquire) {
                    let _ = unsafe { SetEvent(HANDLE(desistir as _)) };
                }
            }
            if !conectou.load(Ordering::Acquire) {
                drop(OpenOptions::new().write(true).open(caminho));
            }
        })
    };
    let mut cliente = 0;
    // SAFETY: `canal` continua aberto dentro de `leitura`. Um cliente que já conectou também devolve erro, e está certo.
    unsafe {
        let _ = ConnectNamedPipe(canal, None);
        let _ = GetNamedPipeClientProcessId(canal, &mut cliente);
    }
    // SAFETY: o processo continua aberto em `processo`.
    let esperado = unsafe { GetProcessId(processo.0) };
    let mut fim = Err(Falha::nova("windows", programa, "ajudante_fechou"));
    if cliente != 0 && cliente == esperado {
        conectou.store(true, Ordering::Release);
        // Lê até a resposta final ou até o ajudante fechar o canal. Uma linha estranha é ignorada.
        for linha in BufReader::new(leitura.take(16 << 20)).lines().map_while(Result::ok) {
            match serde_json::from_str(&linha) {
                Ok(Recado::Andamento { parte, valor }) => avisar(parte, valor.clamp(0.0, 1.0)),
                Ok(Recado::Pronto { presos }) => fim = Ok(presos),
                Ok(Recado::Falhou { falha }) => fim = Err(falha),
                Err(_) => {}
            }
        }
    } else {
        // Quem conectou não é o ajudante: fecha o canal, e ele desiste sozinho.
        drop(leitura);
    }
    let _ = vigia.join();
    fim
}

/// Pede a permissão de administrador e abre o programa sem janela.
///
/// # Parâmetros
/// - `programa`: executável.
/// - `dona`: janela que fica por trás do pedido.
/// - `argumentos`: linha de comando.
fn pedir_permissao(programa: &Path, dona: isize, argumentos: &str) -> Result<Alca, Falha> {
    let (arquivo, argumentos) = (largo(programa), largo(argumentos));
    let mut pedido = SHELLEXECUTEINFOW {
        cbSize: size_of::<SHELLEXECUTEINFOW>() as u32,
        fMask: SEE_MASK_NOCLOSEPROCESS | SEE_MASK_NOASYNC,
        hwnd: HWND(dona as _),
        lpVerb: w!("runas"),
        lpFile: PCWSTR(arquivo.as_ptr()),
        lpParameters: PCWSTR(argumentos.as_ptr()),
        // 0 é `SW_HIDE`.
        nShow: 0,
        ..Default::default()
    };
    // SAFETY: os textos valem durante a chamada, e o handle devolvido passa a ser nosso.
    unsafe { ShellExecuteExW(&mut pedido) }.map_err(|erro| if erro.code() == ERROR_CANCELLED.to_hresult() { Falha::nova("permissao", programa, "") } else { Falha::sistema(programa, &erro.into()) })?;
    if pedido.hProcess.is_invalid() {
        return Err(Falha::nova("windows", programa, "ajudante_sem_processo"));
    }
    Ok(Alca(pedido.hProcess))
}

/// Roda como ajudante. Chamado no começo do programa, quando o primeiro argumento é [`ARGUMENTO`].
///
/// # Parâmetros
/// - `nome`: nome do canal.
/// - `ordem`: ordem em hexadecimal.
pub fn servir(nome: &str, ordem: &str) -> io::Result<()> {
    let ruim = || io::Error::from(io::ErrorKind::InvalidInput);
    let ordem: Ordem = de_hexa(ordem).and_then(|crua| serde_json::from_slice(&crua).ok()).ok_or_else(ruim)?;
    if !nome.starts_with(CANAL) || !nome.bytes().all(|letra| letra.is_ascii_alphanumeric() || letra == b'-') {
        return Err(ruim());
    }
    let mut canal = OpenOptions::new().write(true).open(format!(r"\\.\pipe\{nome}"))?;
    let nome_do_evento = largo(format!("Local\\{nome}"));
    // SAFETY: o evento é da janela que abriu este processo; aqui ele só é observado.
    let desistir = Alca(unsafe { OpenEventW(SYNCHRONIZATION_ACCESS_RIGHTS(PROCESS_SYNCHRONIZE.0), false, PCWSTR(nome_do_evento.as_ptr())) }?);
    let parar = Arc::new(AtomicBool::new(false));
    {
        let parar = parar.clone();
        std::thread::spawn(move || {
            let desistir = desistir;
            // SAFETY: o handle foi movido para esta thread, que vive até o processo acabar.
            if unsafe { WaitForSingleObject(desistir.0, INFINITE) } == WAIT_OBJECT_0 {
                parar.store(true, Ordering::Release);
            }
        });
    }
    let programa = std::env::current_exe()?;
    let contar = |canal: &mut File, recado: &Recado| -> io::Result<()> {
        let mut linha = serde_json::to_vec(recado)?;
        linha.push(b'\n');
        canal.write_all(&linha)
    };
    let feito = match ordem {
        Ordem::Instalar { pasta, anterior } => instalar(&programa, &pasta, anterior.as_deref(), &parar, &mut |parte, valor| {
            // A janela sumiu: melhor parar do que instalar sem ninguém ver.
            if contar(&mut canal, &Recado::Andamento { parte, valor }).is_err() {
                parar.store(true, Ordering::Release);
            }
        })
        .map(|()| 0),
        // Este é o desinstalador da pasta: ele não consegue apagar a si mesmo e sai por último.
        Ordem::Remover { pasta } => motor::remover(&SoArquivos, &pasta, Some(&programa)).map(|presos| {
            sair_da_pasta(&programa, &pasta);
            presos
        }),
    };
    contar(&mut canal, &feito.map_or_else(|falha| Recado::Falhou { falha }, |presos| Recado::Pronto { presos }))
}

/// Instala com permissão de administrador e, se a pasta mudou, esvazia a antiga.
fn instalar(programa: &Path, pasta: &Path, anterior: Option<&Path>, parar: &AtomicBool, avisar: &mut dyn FnMut(Parte, f64)) -> Result<(), Falha> {
    let pacote = Pacote::abrir(programa).map_err(|erro| Falha::sistema(programa, &erro))?.ok_or_else(|| Falha::nova("pacote", programa, "sem_pacote"))?;
    motor::instalar(&SoArquivos, &pacote, pasta, false, parar, avisar)?;
    if let Some(anterior) = anterior.and_then(|anterior| motor::conferir_pasta(anterior).ok()) {
        motor::apagar(&anterior, None);
    }
    Ok(())
}

/// Tira o próprio desinstalador da pasta, que assim pode ser apagada, e marca o arquivo para sumir no próximo início.
///
/// # Parâmetros
/// - `programa`: este executável, dentro da pasta.
/// - `pasta`: pasta da instalação.
fn sair_da_pasta(programa: &Path, pasta: &Path) {
    let windows = std::env::var_os("SystemRoot").map(PathBuf::from).unwrap_or_else(|| r"C:\Windows".into());
    let fora = windows.join("Temp").join(format!("tokibi-planner-remover-{}.exe", std::process::id()));
    // O Windows deixa mover um programa aberto dentro do mesmo disco. Em outro disco, ele espera o reinício no lugar.
    let lugar = largo(if std::fs::rename(programa, &fora).is_ok() { fora } else { programa.to_owned() });
    // SAFETY: o texto vale durante a chamada. Só um administrador pode marcar arquivos, e este processo é um.
    unsafe {
        let _ = MoveFileExW(PCWSTR(lugar.as_ptr()), PCWSTR::null(), MOVEFILE_DELAY_UNTIL_REBOOT);
    }
    std::thread::sleep(Duration::from_millis(100));
    let _ = std::fs::remove_dir(pasta);
}
