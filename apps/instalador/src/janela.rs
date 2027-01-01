//! A janela do instalador: o que as telas perguntam e pedem ao programa.
//!
//! A página não toca em arquivo, registro ou processo. Ela chama os comandos abaixo, e cada um confere o que recebeu.

use crate::{
    ajudante::{self, Ordem},
    motor::{self, Falha, Parte, Sistema, PROGRAMA, REMOVEDOR},
    pacote::Pacote,
    sistema::{self, Anterior, Disco, Windows, NOME},
};
use serde::{Deserialize, Serialize};
use std::{
    path::{Path, PathBuf},
    process::Command,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    time::Duration,
};
use tauri::{ipc::Channel, LogicalSize, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};

/// Rótulo da única janela, citado também na permissão.
const JANELA: &str = "lata";
/// Títulos possíveis. Um segundo clique no instalador procura a janela por eles.
pub const TITULOS: [&str; 2] = ["Instalar o Tokibi Planner", "Remover o Tokibi Planner"];
/// Tamanho das telas, em pixels lógicos. A lata tem 640 e sobra espaço para a tampa aberta ao lado.
const TAMANHO: (f64, f64) = (1000.0, 700.0);

/// O que vale enquanto a janela está aberta.
pub struct Lata {
    /// Este executável.
    pub programa: PathBuf,
    /// `None` no desinstalador.
    pub pacote: Option<Pacote>,
    pub anterior: Option<Anterior>,
    /// Pasta da instalação a remover, no desinstalador.
    pub remocao: Option<PathBuf>,
    /// Pasta recém-instalada, para os botões de abrir.
    instalada: Mutex<Option<PathBuf>>,
    parar: Arc<AtomicBool>,
    /// `true` enquanto copia ou remove: a janela não fecha.
    ocupada: Arc<AtomicBool>,
    /// Quanto a janela encolheu para caber na tela.
    escala: Mutex<f64>,
}

impl Lata {
    /// Prepara o estado da janela.
    pub fn nova(programa: PathBuf, pacote: Option<Pacote>, anterior: Option<Anterior>, remocao: Option<PathBuf>) -> Self {
        Self { programa, pacote, anterior, remocao, instalada: Mutex::default(), parar: Arc::default(), ocupada: Arc::default(), escala: Mutex::new(1.0) }
    }
}

/// O que a primeira tela precisa saber.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Inicio {
    /// `instalar`, `atualizar` ou `remover`.
    modo: &'static str,
    versao: String,
    versao_anterior: Option<String>,
    /// Pasta da instalação que já existe ou a sugerida.
    pasta: PathBuf,
    /// Pasta sugerida dentro da conta, para quem volta ao disco principal.
    sugerida: PathBuf,
    /// Espaço que a instalação ocupa, em bytes.
    ocupa: u64,
    discos: Vec<Disco>,
    /// Posição inicial das chaves: a de hoje, se o Planner já está instalado.
    atalho: bool,
    com_o_windows: bool,
}

/// Compara versões como `0.3.0`, número por número.
///
/// # Parâmetros
/// - `nova`: versão deste instalador.
/// - `velha`: versão instalada.
fn mais_nova(nova: &str, velha: &str) -> bool {
    let partes = |texto: &str| texto.split('.').map(|parte| parte.parse::<u32>().unwrap_or(0)).collect::<Vec<_>>();
    partes(nova) > partes(velha)
}

/// Conta à tela em que situação ela abriu.
#[tauri::command(async)]
fn janela_inicio(lata: State<'_, Lata>) -> Inicio {
    let anterior = lata.anterior.as_ref();
    let versao = lata.pacote.as_ref().map(|pacote| pacote.versao.clone()).unwrap_or_default();
    let modo = match (&lata.remocao, anterior) {
        (Some(_), _) => "remover",
        (None, Some(anterior)) if mais_nova(&versao, &anterior.versao) => "atualizar",
        _ => "instalar",
    };
    let (atalho, com_o_windows) = if anterior.is_some() { sistema::chaves_atuais() } else { (true, false) };
    Inicio {
        modo,
        atalho,
        com_o_windows,
        versao_anterior: anterior.map(|anterior| anterior.versao.clone()),
        pasta: lata.remocao.clone().or(anterior.map(|anterior| anterior.pasta.clone())).unwrap_or_else(sistema::pasta_sugerida),
        sugerida: sistema::pasta_sugerida(),
        ocupa: lata.pacote.as_ref().map_or(0, Pacote::ocupa),
        discos: if lata.pacote.is_some() { sistema::discos() } else { Vec::new() },
        versao,
    }
}

/// Mostra a janela, já desenhada.
#[tauri::command]
fn janela_pronta(janela: WebviewWindow) {
    let _ = janela.show();
    let _ = janela.set_focus();
}

/// Arrasta a janela pela lata.
#[tauri::command]
fn janela_arrastar(janela: WebviewWindow) {
    let _ = janela.start_dragging();
}

/// Minimiza a janela.
#[tauri::command]
fn janela_minimizar(janela: WebviewWindow) {
    let _ = janela.minimize();
}

/// Fecha o instalador, se nada estiver em andamento.
#[tauri::command]
fn janela_fechar(janela: WebviewWindow) {
    let _ = janela.close();
}

/// Recorta a janela no formato da tela atual.
///
/// # Parâmetros
/// - `circulos`: centro e raio de cada um, nas medidas da tela de 1000 × 700.
#[tauri::command]
fn janela_recortar(janela: WebviewWindow, lata: State<'_, Lata>, circulos: Vec<(f64, f64, f64)>) {
    let escala = lata.escala.lock().map_or(1.0, |escala| *escala) * janela.scale_factor().unwrap_or(1.0);
    let em_pixels = |valor: f64| (valor * escala).round() as i32;
    let circulos: Vec<_> = circulos.into_iter().take(4).map(|(x, y, raio)| (em_pixels(x), em_pixels(y), em_pixels(raio))).collect();
    sistema::recortar(dona(&janela), &circulos);
}

/// Resposta sobre a pasta escolhida.
#[derive(Serialize)]
struct Conferencia {
    /// Caminho que será usado. Pode ganhar `Tokibi Planner` no fim.
    pasta: PathBuf,
    /// `pasta`, `espaco` ou nada.
    problema: Option<&'static str>,
    /// Bytes que faltam no disco.
    faltam: u64,
    /// O Windows vai pedir permissão de administrador.
    permissao: bool,
}

/// `true` se instalar nessa pasta exige permissão de administrador, por causa dela ou da antiga, que será esvaziada.
///
/// # Parâmetros
/// - `lata`: estado com a instalação anterior.
/// - `pasta`: pasta escolhida, já conferida.
fn exige_permissao(lata: &Lata, pasta: &Path) -> bool {
    !sistema::pode_gravar(pasta) || lata.anterior.as_ref().is_some_and(|anterior| !sistema::pode_gravar(&anterior.pasta))
}

/// Confere a pasta: lugar permitido, gravação e espaço.
///
/// # Parâmetros
/// - `pasta`: caminho digitado ou escolhido.
#[tauri::command(async)]
fn pasta_conferir(lata: State<'_, Lata>, pasta: PathBuf) -> Conferencia {
    let recusada = |pasta| Conferencia { pasta, problema: Some("pasta"), faltam: 0, permissao: false };
    // A raiz de um disco, como `D:\`, vira uma pasta dentro dele.
    let pasta = if pasta.is_absolute() && pasta.parent().is_none() { pasta.join(NOME) } else { pasta };
    let Ok(pasta) = motor::conferir_pasta(&pasta) else { return recusada(pasta) };
    // Uma pasta com outras coisas ganha uma subpasta, para os arquivos do Planner não se misturarem.
    let nossa = pasta.file_name().is_some_and(|nome| nome.eq_ignore_ascii_case(NOME)) || pasta.join(PROGRAMA).is_file();
    let misturada = !nossa && std::fs::read_dir(&pasta).is_ok_and(|mut itens| itens.next().is_some());
    let pasta = if misturada { pasta.join(NOME) } else { pasta };
    // Um disco que não existe não tem nenhuma pasta acima.
    let Some(base) = pasta.ancestors().find(|caminho| caminho.is_dir()) else { return recusada(pasta) };
    let preciso = lata.pacote.as_ref().map_or(0, Pacote::ocupa) + (16 << 20);
    let faltam = preciso.saturating_sub(Windows.espaco_livre(base).unwrap_or(u64::MAX));
    let permissao = exige_permissao(&lata, &pasta);
    Conferencia { problema: (faltam > 0).then_some("espaco"), pasta, faltam, permissao }
}

/// Abre a janela do Windows para escolher a pasta.
#[tauri::command(async)]
fn pasta_escolher(janela: WebviewWindow) -> Option<PathBuf> {
    sistema::escolher_pasta(dona(&janela))
}

/// Número da janela, para os pedidos do Windows aparecerem na frente dela.
fn dona(janela: &WebviewWindow) -> isize {
    janela.hwnd().map_or(0, |alca| alca.0 as isize)
}

/// `true` se o Planner que será trocado está aberto.
#[tauri::command(async)]
fn planner_aberto(lata: State<'_, Lata>) -> bool {
    lata.anterior.as_ref().is_some_and(|anterior| sistema::aberto(&anterior.pasta))
}

/// Escolhas feitas nas telas.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Escolha {
    pasta: PathBuf,
    atalho: bool,
    com_o_windows: bool,
}

/// Andamento contado à tela.
#[derive(Clone, Serialize)]
#[serde(tag = "tipo", rename_all = "lowercase")]
enum Evento {
    Andamento { parte: Parte, valor: f64 },
    Pronto,
    Falhou { falha: Falha },
}

/// Começa a instalação em outra thread. O andamento e o resultado chegam pelo canal.
///
/// # Parâmetros
/// - `escolha`: escolhas da pessoa.
/// - `canal`: canal da tela que pediu.
#[tauri::command]
fn instalar(janela: WebviewWindow, lata: State<'_, Lata>, escolha: Escolha, canal: Channel<Evento>) -> Result<(), &'static str> {
    if lata.pacote.is_none() {
        return Err("sem_pacote");
    }
    if lata.ocupada.swap(true, Ordering::AcqRel) {
        return Err("em_andamento");
    }
    lata.parar.store(false, Ordering::Release);
    std::thread::spawn(move || {
        let lata = janela.state::<Lata>();
        let evento = match copiar(&janela, &lata, &escolha, &canal) {
            Ok(()) => Evento::Pronto,
            Err(falha) => Evento::Falhou { falha },
        };
        lata.ocupada.store(false, Ordering::Release);
        let _ = canal.send(evento);
    });
    Ok(())
}

/// Instala, com ou sem o ajudante, e faz o que é da conta da pessoa.
fn copiar(janela: &WebviewWindow, lata: &Lata, escolha: &Escolha, canal: &Channel<Evento>) -> Result<(), Falha> {
    let pacote = lata.pacote.as_ref().ok_or_else(|| Falha::nova("pacote", &lata.programa, "sem_pacote"))?;
    let pasta = motor::conferir_pasta(&escolha.pasta)?;
    let mesma = |outra: &Path| motor::dentro(outra, &pasta) && motor::dentro(&pasta, outra);
    let antiga = lata.anterior.as_ref().map(|anterior| anterior.pasta.clone()).filter(|antiga| !mesma(antiga));
    let mut avisar = |parte, valor| drop(canal.send(Evento::Andamento { parte, valor }));
    // O Planner é desta conta. O ajudante pode rodar como outro administrador e não conseguir fechá-lo.
    if let Some(anterior) = &lata.anterior {
        Windows.fechar(&anterior.pasta)?;
    }
    if exige_permissao(lata, &pasta) {
        ajudante::chamar(&lata.programa, dona(janela), &Ordem::Instalar { pasta: pasta.clone(), anterior: antiga }, &lata.parar, &mut avisar)?;
        // Os arquivos já entraram. Uma falha daqui em diante tem nome próprio, para a tela não dizer que nada mudou.
        let da_conta = |falha: Falha| Falha { codigo: "conta".into(), ..falha };
        avisar(Parte::Atalhos, 0.5);
        Windows.registrar(&pasta, &pacote.versao, pacote.ocupa()).map_err(da_conta)?;
        Windows.criar_atalhos(&pasta, escolha.atalho).map_err(da_conta)?;
    } else {
        motor::instalar(&Windows, pacote, &pasta, escolha.atalho, &lata.parar, &mut avisar)?;
        if let Some(antiga) = antiga {
            motor::apagar(&antiga, None);
        }
    }
    // Sem esta parte, o Planner ainda abre: uma falha aqui não desfaz a instalação.
    let _ = sistema::abrir_com_o_windows(&pasta, escolha.com_o_windows);
    if let Ok(mut instalada) = lata.instalada.lock() {
        *instalada = Some(pasta);
    }
    Ok(())
}

/// Desiste da instalação. Depois que a troca começa, ela termina.
#[tauri::command]
fn cancelar(lata: State<'_, Lata>) {
    lata.parar.store(true, Ordering::Release);
}

/// Remove o Planner em outra thread.
///
/// # Parâmetros
/// - `guardar`: mantém o caderno e os ajustes.
/// - `canal`: canal da tela que pediu.
#[tauri::command]
fn remover(janela: WebviewWindow, lata: State<'_, Lata>, guardar: bool, canal: Channel<Evento>) -> Result<(), &'static str> {
    let pasta = lata.remocao.clone().ok_or("nada_para_remover")?;
    if lata.ocupada.swap(true, Ordering::AcqRel) {
        return Err("em_andamento");
    }
    std::thread::spawn(move || {
        let lata = janela.state::<Lata>();
        let evento = match tirar(&lata.programa, &pasta, guardar, dona(&janela)) {
            Ok(()) => Evento::Pronto,
            Err(falha) => Evento::Falhou { falha },
        };
        lata.ocupada.store(false, Ordering::Release);
        let _ = canal.send(evento);
    });
    Ok(())
}

/// Remove os arquivos e depois o que é da conta.
///
/// # Parâmetros
/// - `programa`: esta cópia do desinstalador, fora da pasta.
/// - `pasta`: pasta da instalação.
/// - `guardar`: mantém o caderno e os ajustes.
/// - `dona`: janela por trás do pedido de permissão; 0 sem janela.
pub fn tirar(programa: &Path, pasta: &Path, guardar: bool, dona: isize) -> Result<(), Falha> {
    let presos = if sistema::pode_gravar(pasta) {
        motor::remover(&Windows, pasta, None)?
    } else {
        Windows.fechar(pasta)?;
        let presos = ajudante::chamar(&pasta.join(REMOVEDOR), dona, &Ordem::Remover { pasta: pasta.to_owned() }, &Arc::default(), &mut |_, _| {})?;
        Windows.esquecer();
        presos
    };
    if presos > 0 {
        sistema::limpar_depois(programa, pasta);
    }
    sistema::limpar_conta(guardar);
    Ok(())
}

/// Pasta recém-instalada, ou erro se ainda não houve instalação.
fn instalada(lata: &Lata) -> Result<PathBuf, &'static str> {
    lata.instalada.lock().ok().and_then(|pasta| pasta.clone()).ok_or("nada_instalado")
}

/// Abre o Planner instalado e fecha o instalador.
#[tauri::command]
fn abrir_planner(janela: WebviewWindow, lata: State<'_, Lata>) -> Result<(), &'static str> {
    let pasta = instalada(&lata)?;
    Command::new(pasta.join(PROGRAMA)).current_dir(&pasta).spawn().map_err(|_| "nao_abriu")?;
    let _ = janela.close();
    Ok(())
}

/// Mostra a pasta da instalação no Explorador de Arquivos.
#[tauri::command]
fn abrir_pasta(lata: State<'_, Lata>) -> Result<(), &'static str> {
    Command::new("explorer.exe").arg(instalada(&lata)?).spawn().map(drop).map_err(|_| "nao_abriu")
}

/// Abre a janela e fica nela até fechar.
///
/// # Parâmetros
/// - `lata`: estado montado na entrada do programa.
pub fn mostrar(lata: Lata) -> tauri::Result<()> {
    let titulo = TITULOS[usize::from(lata.remocao.is_some())];
    tauri::Builder::default()
        .manage(lata)
        .invoke_handler(tauri::generate_handler![
            janela_inicio,
            janela_pronta,
            janela_arrastar,
            janela_minimizar,
            janela_fechar,
            janela_recortar,
            pasta_conferir,
            pasta_escolher,
            planner_aberto,
            instalar,
            cancelar,
            remover,
            abrir_planner,
            abrir_pasta
        ])
        .on_window_event(|janela, evento| {
            if let WindowEvent::CloseRequested { api, .. } = evento {
                if janela.state::<Lata>().ocupada.load(Ordering::Acquire) {
                    api.prevent_close();
                }
            }
        })
        .setup(move |app| {
            let janela = WebviewWindowBuilder::new(app, JANELA, WebviewUrl::App("index.html".into()))
                .title(titulo)
                .inner_size(TAMANHO.0, TAMANHO.1)
                .resizable(false)
                .maximizable(false)
                .decorations(false)
                .transparent(true)
                .shadow(false)
                .center()
                .visible(false)
                // O perfil do navegador fica na pasta temporária, para o instalador não deixar nada na conta.
                .data_directory(std::env::temp_dir().join("tokibi-planner-lata"))
                .build()?;
            caber(&janela)?;
            // Se a página falhar antes de avisar, a janela aparece mesmo assim.
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_secs(4));
                let _ = janela.show();
            });
            Ok(())
        })
        .run(tauri::generate_context!())
}

/// Encolhe a janela em telas baixas, para nenhum botão ficar fora.
///
/// # Parâmetros
/// - `janela`: janela recém-criada, ainda escondida.
fn caber(janela: &WebviewWindow) -> tauri::Result<()> {
    let Some(monitor) = janela.current_monitor()?.or(janela.primary_monitor()?) else { return Ok(()) };
    let area = monitor.work_area().size.to_logical::<f64>(monitor.scale_factor());
    let escala = (area.width / TAMANHO.0).min(area.height / TAMANHO.1).min(1.0);
    if escala < 1.0 && escala > 0.3 {
        janela.set_size(LogicalSize::new(TAMANHO.0 * escala, TAMANHO.1 * escala))?;
        janela.set_zoom(escala)?;
        janela.center()?;
        if let Ok(mut guardada) = janela.state::<Lata>().escala.lock() {
            *guardada = escala;
        }
    }
    Ok(())
}
