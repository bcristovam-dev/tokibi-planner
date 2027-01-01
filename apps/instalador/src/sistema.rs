//! A parte da instalação que fala com o Windows: processos, registro, atalhos, discos e pastas da conta.

use crate::motor::{dentro, Falha, Sistema, PROGRAMA, REMOVEDOR};
use serde::Serialize;
use std::{
    ffi::OsString,
    fs, io,
    os::windows::ffi::{OsStrExt, OsStringExt},
    path::{Path, PathBuf},
    time::{Duration, Instant},
};
use windows::{
    core::{w, Interface, GUID, PCWSTR, PWSTR},
    Win32::{
        Foundation::{CloseHandle, ERROR_SUCCESS, HANDLE, HWND, WAIT_OBJECT_0},
        Security::Credentials::{CredDeleteW, CRED_TYPE_GENERIC},
        Storage::{
            EnhancedStorage::PKEY_AppUserModel_ID,
            FileSystem::{GetDiskFreeSpaceExW, GetDriveTypeW, GetLogicalDrives, GetVolumeInformationW},
        },
        System::{
            Com::{
                CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, IPersistFile,
                StructuredStorage::{PROPVARIANT, PROPVARIANT_0, PROPVARIANT_0_0, PROPVARIANT_0_0_0},
                CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED,
            },
            Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS},
            Registry::{RegCloseKey, RegCreateKeyExW, RegDeleteKeyValueW, RegDeleteTreeW, RegGetValueW, RegSetValueExW, HKEY, HKEY_CURRENT_USER, KEY_WRITE, REG_DWORD, REG_OPTION_NON_VOLATILE, REG_SZ, REG_VALUE_TYPE, RRF_RT_REG_SZ},
            Threading::{OpenEventW, OpenProcess, QueryFullProcessImageNameW, SetEvent, TerminateProcess, WaitForSingleObject, EVENT_MODIFY_STATE, PROCESS_NAME_FORMAT, PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SYNCHRONIZE, PROCESS_TERMINATE},
            Variant::VT_LPWSTR,
        },
        UI::Shell::{
            FileOpenDialog, FOLDERID_Desktop, FOLDERID_LocalAppData, FOLDERID_Programs, FOLDERID_RoamingAppData, IFileOpenDialog, IShellLinkW, PropertiesSystem::IPropertyStore, SHGetKnownFolderPath, SHStrDupW, ShellLink, FOS_FORCEFILESYSTEM, FOS_NOCHANGEDIR, FOS_PICKFOLDERS,
            KF_FLAG_DEFAULT, SIGDN_FILESYSPATH,
        },
    },
};

/// Nome mostrado no Windows, nos atalhos, na lista de aplicativos e na pasta sugerida.
pub const NOME: &str = "Tokibi Planner";
/// Identidade do app. Os avisos do Windows só aparecem se o atalho tiver a mesma.
const IDENTIDADE: PCWSTR = w!("com.tokibi.planner");
/// Pasta de dados do app, dentro de `AppData`.
const DADOS: &str = "com.tokibi.planner";
/// Chave da conexão com o celular, no Cofre do Windows.
const COFRE: PCWSTR = w!("TokibiPlanner/conexao");
/// Lugar do Planner na lista de aplicativos. É o mesmo do instalador antigo, para um substituir o outro.
const LISTA: &str = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Tokibi Planner";
/// Chave em que o instalador antigo guardava a pasta.
const CHAVE_ANTIGA: &str = r"Software\tokibi\Tokibi Planner";
/// O que o Windows abre ao entrar na conta.
const INICIO: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
/// O que o Windows abre uma vez, no próximo início.
const INICIO_UMA_VEZ: &str = r"Software\Microsoft\Windows\CurrentVersion\RunOnce";
/// Aviso de que o app foi aberto pelo Windows. Ele fica ao lado do relógio, sem mostrar a janela.
const COM_O_WINDOWS: &str = "--com-o-windows";

/// Texto no formato que o Windows espera, com o zero no fim.
///
/// # Parâmetros
/// - `texto`: texto ou caminho.
pub fn largo(texto: impl AsRef<std::ffi::OsStr>) -> Vec<u16> {
    texto.as_ref().encode_wide().chain([0]).collect()
}

/// Um handle que se fecha sozinho.
pub struct Alca(pub HANDLE);

// SAFETY: um handle do Windows vale em qualquer thread do processo, e este tem um dono só.
unsafe impl Send for Alca {}

impl Drop for Alca {
    fn drop(&mut self) {
        // SAFETY: o handle pertence a este valor e só é fechado aqui.
        unsafe {
            let _ = CloseHandle(self.0);
        }
    }
}

/// COM ligado nesta thread enquanto o valor existir.
struct Com(bool);

impl Com {
    /// Liga o COM no modo exigido pelos atalhos e pela janela de pastas.
    fn ligar() -> Self {
        // SAFETY: a chamada é desfeita no `Drop`, na mesma thread.
        Self(unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) }.is_ok())
    }
}

impl Drop for Com {
    fn drop(&mut self) {
        if self.0 {
            // SAFETY: só desfaz uma inicialização que deu certo.
            unsafe { CoUninitialize() };
        }
    }
}

/// Uma pasta conhecida da conta.
///
/// # Parâmetros
/// - `id`: identificador da pasta no Windows.
fn pasta_conhecida(id: &GUID) -> Option<PathBuf> {
    // SAFETY: o texto devolvido é copiado e liberado em seguida.
    unsafe {
        let cru = SHGetKnownFolderPath(id, KF_FLAG_DEFAULT, None).ok()?;
        let caminho = OsString::from_wide(cru.as_wide());
        CoTaskMemFree(Some(cru.0.cast()));
        Some(caminho.into())
    }
}

/// Pasta sugerida, dentro da conta. Não pede permissão.
pub fn pasta_sugerida() -> PathBuf {
    pasta_conhecida(&FOLDERID_LocalAppData).unwrap_or_else(|| PathBuf::from(r"C:\")).join(NOME)
}

/// Um disco em que dá para instalar.
#[derive(Clone, Debug, Serialize)]
pub struct Disco {
    pub letra: String,
    /// Nome dado pela pessoa, ou "Disco".
    pub nome: String,
    /// Bytes livres e tamanho total.
    pub livre: u64,
    pub total: u64,
}

/// Lista os discos fixos, na ordem das letras.
pub fn discos() -> Vec<Disco> {
    // `DRIVE_FIXED`: ficam de fora pen drives, discos de rede e leitores.
    const FIXO: u32 = 3;
    // SAFETY: só leitura do estado dos discos.
    let mascara = unsafe { GetLogicalDrives() };
    let mut achados = Vec::new();
    // Cada bit ligado é uma letra, de A a Z.
    for posicao in 0..26_u8 {
        if mascara & (1 << posicao) == 0 {
            continue;
        }
        let letra = char::from(b'A' + posicao);
        let raiz = largo(format!("{letra}:\\"));
        let (mut livre, mut total, mut nome) = (0, 0, [0_u16; 64]);
        // SAFETY: os ponteiros valem durante as chamadas, e o Windows respeita o tamanho de `nome`.
        unsafe {
            let raiz = PCWSTR(raiz.as_ptr());
            if GetDriveTypeW(raiz) != FIXO || GetDiskFreeSpaceExW(raiz, Some(&mut livre), Some(&mut total), None).is_err() {
                continue;
            }
            let _ = GetVolumeInformationW(raiz, Some(&mut nome), None, None, None, None);
        }
        let fim = nome.iter().position(|letra| *letra == 0).unwrap_or(nome.len());
        let nome = String::from_utf16_lossy(&nome[..fim]).trim().to_owned();
        let padrao = if letra == 'C' { "Windows" } else { "Disco" };
        achados.push(Disco { letra: letra.to_string(), nome: if nome.is_empty() { padrao.into() } else { nome }, livre, total });
    }
    achados
}

/// Abre a janela do Windows para escolher uma pasta. `None` se a pessoa cancelou.
///
/// # Parâmetros
/// - `dona`: janela do instalador, que fica bloqueada enquanto isso.
pub fn escolher_pasta(dona: isize) -> Option<PathBuf> {
    let mostrar = move || {
        let _com = Com::ligar();
        // SAFETY: tudo na mesma thread, e o texto devolvido é copiado antes de ser liberado.
        unsafe {
            let janela: IFileOpenDialog = CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER).ok()?;
            janela.SetOptions(janela.GetOptions().ok()? | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM | FOS_NOCHANGEDIR).ok()?;
            janela.Show(Some(HWND(dona as *mut core::ffi::c_void))).ok()?;
            let cru = janela.GetResult().ok()?.GetDisplayName(SIGDN_FILESYSPATH).ok()?;
            let caminho = OsString::from_wide(cru.as_wide());
            CoTaskMemFree(Some(cru.0.cast()));
            Some(PathBuf::from(caminho))
        }
    };
    std::thread::spawn(mostrar).join().ok().flatten()
}

/// Testa se esta conta consegue gravar em uma pasta, criando e apagando uma subpasta.
///
/// # Parâmetros
/// - `pasta`: pasta que talvez ainda não exista; nesse caso, vale a de cima.
pub fn pode_gravar(pasta: &Path) -> bool {
    let Some(base) = pasta.ancestors().find(|caminho| caminho.is_dir()) else { return false };
    let teste = base.join(format!(".tokibi-teste-{}", std::process::id()));
    let pode = fs::create_dir(&teste).is_ok();
    let _ = fs::remove_dir(teste);
    pode
}

/// Lê um texto do registro, na conta atual.
///
/// # Parâmetros
/// - `chave`: caminho da chave.
/// - `valor`: nome do valor.
fn ler_texto(chave: &str, valor: &str) -> Option<String> {
    let (chave, valor) = (largo(chave), largo(valor));
    let mut texto = [0_u16; 1024];
    let mut tamanho = size_of_val(&texto) as u32;
    // SAFETY: `tamanho` informa o espaço em bytes, e o Windows devolve quanto usou, com o zero final.
    let feito = unsafe { RegGetValueW(HKEY_CURRENT_USER, PCWSTR(chave.as_ptr()), PCWSTR(valor.as_ptr()), RRF_RT_REG_SZ, None, Some(texto.as_mut_ptr().cast()), Some(&mut tamanho)) };
    let usado = (tamanho as usize / 2).saturating_sub(1);
    (feito == ERROR_SUCCESS && usado <= texto.len()).then(|| String::from_utf16_lossy(&texto[..usado]))
}

/// Grava valores em uma chave da conta atual, criando a chave se preciso.
///
/// # Parâmetros
/// - `chave`: caminho da chave.
/// - `valores`: nome, tipo e bytes de cada valor.
fn gravar_valores(chave: &str, valores: &[(&str, REG_VALUE_TYPE, Vec<u8>)]) -> io::Result<()> {
    let caminho = largo(chave);
    let mut aberta = HKEY::default();
    // SAFETY: a chave aberta é fechada no fim, em qualquer caso.
    unsafe {
        RegCreateKeyExW(HKEY_CURRENT_USER, PCWSTR(caminho.as_ptr()), None, PCWSTR::null(), REG_OPTION_NON_VOLATILE, KEY_WRITE, None, &mut aberta, None).ok()?;
        // Grava um por um e para no primeiro que o Windows recusar.
        let feito = valores.iter().try_for_each(|(nome, tipo, dados)| {
            let nome = largo(nome);
            RegSetValueExW(aberta, PCWSTR(nome.as_ptr()), None, *tipo, Some(dados)).ok()
        });
        let _ = RegCloseKey(aberta);
        feito?;
    }
    Ok(())
}

/// Valor de texto para [`gravar_valores`].
fn texto(nome: &str, valor: impl AsRef<std::ffi::OsStr>) -> (&str, REG_VALUE_TYPE, Vec<u8>) {
    (nome, REG_SZ, largo(valor).iter().flat_map(|letra| letra.to_le_bytes()).collect())
}

/// Valor numérico para [`gravar_valores`].
fn numero(nome: &str, valor: u32) -> (&str, REG_VALUE_TYPE, Vec<u8>) {
    (nome, REG_DWORD, valor.to_le_bytes().to_vec())
}

/// Uma instalação já existente.
#[derive(Clone, Debug)]
pub struct Anterior {
    pub versao: String,
    pub pasta: PathBuf,
}

/// Procura o Planner já instalado nesta conta, pelo instalador novo ou pelo antigo.
pub fn anterior() -> Option<Anterior> {
    let pasta = PathBuf::from(ler_texto(LISTA, "InstallLocation")?.trim_matches('"'));
    pasta.join(PROGRAMA).is_file().then(|| Anterior { versao: ler_texto(LISTA, "DisplayVersion").unwrap_or_default(), pasta })
}

/// Caminho do executável de um processo.
///
/// # Parâmetros
/// - `id`: número do processo.
fn imagem(id: u32) -> Option<PathBuf> {
    let mut caminho = [0_u16; 1024];
    let mut tamanho = caminho.len() as u32;
    // SAFETY: o handle é fechado no fim do bloco, e o Windows respeita `tamanho`.
    unsafe {
        let processo = Alca(OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, id).ok()?);
        QueryFullProcessImageNameW(processo.0, PROCESS_NAME_FORMAT(0), PWSTR(caminho.as_mut_ptr()), &mut tamanho).ok()?;
    }
    Some(OsString::from_wide(&caminho[..tamanho as usize]).into())
}

/// Números dos processos do Planner que rodam de uma pasta.
///
/// # Parâmetros
/// - `pasta`: pasta da instalação.
fn rodando(pasta: &Path) -> Vec<u32> {
    let programa = pasta.join(PROGRAMA);
    let mut achados = Vec::new();
    // SAFETY: `item` leva o próprio tamanho, exigido pela API, e a foto dos processos é fechada no fim.
    unsafe {
        let Ok(foto) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else { return achados };
        let foto = Alca(foto);
        let mut item = PROCESSENTRY32W { dwSize: size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
        let mut mais = Process32FirstW(foto.0, &mut item).is_ok();
        // Percorre a foto até o fim. Processos de outra conta não deixam ler o caminho e ficam de fora.
        while mais {
            if imagem(item.th32ProcessID).is_some_and(|caminho| dentro(&caminho, &programa)) {
                achados.push(item.th32ProcessID);
            }
            mais = Process32NextW(foto.0, &mut item).is_ok();
        }
    }
    achados
}

/// `true` se o Planner dessa pasta está aberto, mesmo que só ao lado do relógio.
///
/// # Parâmetros
/// - `pasta`: pasta da instalação.
pub fn aberto(pasta: &Path) -> bool {
    !rodando(pasta).is_empty()
}

/// Espera o Planner sair. `false` se o tempo acabou.
///
/// # Parâmetros
/// - `pasta`: pasta da instalação.
/// - `limite`: tempo máximo de espera.
fn esperar_sair(pasta: &Path, limite: Duration) -> bool {
    let comeco = Instant::now();
    // Confere a cada 150 ms e desiste no limite.
    while aberto(pasta) {
        if comeco.elapsed() > limite {
            return false;
        }
        std::thread::sleep(Duration::from_millis(150));
    }
    true
}

/// O Windows de verdade.
pub struct Windows;

impl Sistema for Windows {
    fn espaco_livre(&self, pasta: &Path) -> Option<u64> {
        let pasta = largo(pasta);
        let mut livre = 0;
        // SAFETY: `livre` recebe o valor durante a chamada.
        unsafe { GetDiskFreeSpaceExW(PCWSTR(pasta.as_ptr()), Some(&mut livre), None, None) }.ok()?;
        Some(livre)
    }

    /// Pede para o Planner sair. A 0.2 não ouve o pedido, e então é encerrada; o caderno já está gravado, porque cada mudança vai
    /// para o disco na hora.
    fn fechar(&self, pasta: &Path) -> Result<(), Falha> {
        if !aberto(pasta) {
            return Ok(());
        }
        // SAFETY: o evento é aberto só para avisar e fechado em seguida.
        let pediu = unsafe {
            OpenEventW(EVENT_MODIFY_STATE, false, w!("Local\\TokibiPlanner.Sair")).is_ok_and(|evento| {
                let evento = Alca(evento);
                SetEvent(evento.0).is_ok()
            })
        };
        if pediu && esperar_sair(pasta, Duration::from_secs(5)) {
            return Ok(());
        }
        for id in rodando(pasta) {
            // SAFETY: o handle é fechado no fim do bloco. Um processo que já saiu é ignorado.
            unsafe {
                if let Ok(processo) = OpenProcess(PROCESS_TERMINATE | PROCESS_SYNCHRONIZE, false, id) {
                    let processo = Alca(processo);
                    let _ = TerminateProcess(processo.0, 0);
                    let _ = WaitForSingleObject(processo.0, 2000);
                }
            }
        }
        if esperar_sair(pasta, Duration::from_secs(3)) { Ok(()) } else { Err(Falha::nova("aberto", pasta, "processo_aberto")) }
    }

    fn registrar(&self, pasta: &Path, versao: &str, bytes: u64) -> Result<(), Falha> {
        let aspas = |caminho: &Path| format!("\"{}\"", caminho.display());
        gravar_valores(
            LISTA,
            &[
                texto("DisplayName", NOME),
                texto("DisplayIcon", aspas(&pasta.join(PROGRAMA))),
                texto("DisplayVersion", versao),
                texto("Publisher", "Tokibi"),
                texto("InstallLocation", aspas(pasta)),
                texto("UninstallString", aspas(&pasta.join(REMOVEDOR))),
                numero("NoModify", 1),
                numero("NoRepair", 1),
                // O Windows mostra o tamanho a partir daqui, em KB.
                numero("EstimatedSize", u32::try_from(bytes / 1024).unwrap_or(u32::MAX)),
            ],
        )
        .map_err(|erro| Falha::sistema(Path::new(LISTA), &erro))
    }

    fn criar_atalhos(&self, pasta: &Path, area: bool) -> Result<(), Falha> {
        let _com = Com::ligar();
        let (menu, mesa) = lugares_dos_atalhos();
        if let Some(menu) = menu {
            criar_atalho(&menu, pasta).map_err(|erro| Falha::sistema(&menu, &erro))?;
        }
        if let Some(mesa) = mesa {
            match area {
                true => criar_atalho(&mesa, pasta).map_err(|erro| Falha::sistema(&mesa, &erro))?,
                false => drop(fs::remove_file(mesa)),
            }
        }
        Ok(())
    }

    fn esquecer(&self) {
        let (menu, mesa) = lugares_dos_atalhos();
        // Os atalhos e as duas chaves. O que já não existir não é problema.
        for caminho in [menu, mesa].into_iter().flatten() {
            let _ = fs::remove_file(caminho);
        }
        for chave in [LISTA, CHAVE_ANTIGA] {
            let chave = largo(chave);
            // SAFETY: o texto vale durante a chamada.
            unsafe {
                let _ = RegDeleteTreeW(HKEY_CURRENT_USER, PCWSTR(chave.as_ptr()));
            }
        }
    }
}

/// O Windows visto pelo ajudante com permissão de administrador: ele só mexe em arquivos. Registro e atalhos são da conta da
/// pessoa, e o administrador pode ser outra conta.
pub struct SoArquivos;

impl Sistema for SoArquivos {
    fn espaco_livre(&self, pasta: &Path) -> Option<u64> {
        Windows.espaco_livre(pasta)
    }
    fn fechar(&self, pasta: &Path) -> Result<(), Falha> {
        Windows.fechar(pasta)
    }
    fn registrar(&self, _: &Path, _: &str, _: u64) -> Result<(), Falha> {
        Ok(())
    }
    fn criar_atalhos(&self, _: &Path, _: bool) -> Result<(), Falha> {
        Ok(())
    }
    fn esquecer(&self) {}
}

/// Lugares dos atalhos: menu Iniciar e área de trabalho.
fn lugares_dos_atalhos() -> (Option<PathBuf>, Option<PathBuf>) {
    let lugar = |id: &GUID| pasta_conhecida(id).map(|pasta| pasta.join(format!("{NOME}.lnk")));
    (lugar(&FOLDERID_Programs), lugar(&FOLDERID_Desktop))
}

/// Cria um atalho para o Planner. O COM precisa estar ligado na thread.
///
/// # Parâmetros
/// - `caminho`: arquivo `.lnk` a criar ou trocar.
/// - `pasta`: pasta da instalação.
fn criar_atalho(caminho: &Path, pasta: &Path) -> io::Result<()> {
    let programa = largo(pasta.join(PROGRAMA));
    let (pasta, caminho) = (largo(pasta), largo(caminho));
    // SAFETY: objetos COM usados na thread que os criou. O texto da identidade é liberado pelo `PROPVARIANT`.
    unsafe {
        let atalho: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)?;
        atalho.SetPath(PCWSTR(programa.as_ptr()))?;
        atalho.SetWorkingDirectory(PCWSTR(pasta.as_ptr()))?;
        atalho.SetIconLocation(PCWSTR(programa.as_ptr()), 0)?;
        let fichas: IPropertyStore = atalho.cast()?;
        let identidade = PROPVARIANT { Anonymous: PROPVARIANT_0 { Anonymous: std::mem::ManuallyDrop::new(PROPVARIANT_0_0 { vt: VT_LPWSTR, Anonymous: PROPVARIANT_0_0_0 { pwszVal: SHStrDupW(IDENTIDADE)? }, ..Default::default() }) } };
        fichas.SetValue(&PKEY_AppUserModel_ID, &identidade)?;
        fichas.Commit()?;
        atalho.cast::<IPersistFile>()?.Save(PCWSTR(caminho.as_ptr()), true)?;
    }
    Ok(())
}

/// Liga ou desliga a abertura junto com o Windows, nesta conta.
///
/// # Parâmetros
/// - `pasta`: pasta da instalação.
/// - `ligada`: escolha da pessoa.
pub fn abrir_com_o_windows(pasta: &Path, ligada: bool) -> io::Result<()> {
    if ligada {
        return gravar_valores(INICIO, &[texto(NOME, format!("\"{}\" {COM_O_WINDOWS}", pasta.join(PROGRAMA).display()))]);
    }
    let (chave, valor) = (largo(INICIO), largo(NOME));
    // SAFETY: os textos valem durante a chamada. Não ter o valor também serve.
    unsafe {
        let _ = RegDeleteKeyValueW(HKEY_CURRENT_USER, PCWSTR(chave.as_ptr()), PCWSTR(valor.as_ptr()));
    }
    Ok(())
}

/// Como estão hoje o atalho da área de trabalho e a abertura com o Windows, nesta ordem.
pub fn chaves_atuais() -> (bool, bool) {
    (lugares_dos_atalhos().1.is_some_and(|mesa| mesa.exists()), ler_texto(INICIO, NOME).is_some())
}

/// Apaga o que é da conta: a abertura com o Windows e, se a pessoa pediu, o caderno, os ajustes e a chave da conexão.
///
/// # Parâmetros
/// - `guardar`: `true` mantém o caderno.
pub fn limpar_conta(guardar: bool) {
    let _ = abrir_com_o_windows(Path::new(""), false);
    if guardar {
        return;
    }
    // O navegador embutido solta os arquivos um pouco depois de o app fechar, então cada pasta tem até 3 segundos.
    for pasta in [pasta_conhecida(&FOLDERID_RoamingAppData), pasta_conhecida(&FOLDERID_LocalAppData)].into_iter().flatten() {
        let pasta = pasta.join(DADOS);
        let comeco = Instant::now();
        while pasta.exists() && fs::remove_dir_all(&pasta).is_err() && comeco.elapsed() < Duration::from_secs(3) {
            std::thread::sleep(Duration::from_millis(200));
        }
    }
    // SAFETY: o nome é fixo.
    unsafe {
        let _ = CredDeleteW(COFRE, CRED_TYPE_GENERIC, None);
    }
}

/// Marca uma limpeza para o próximo início do Windows, quando um arquivo ainda está em uso.
///
/// # Parâmetros
/// - `programa`: cópia do desinstalador que fará a limpeza.
/// - `pasta`: pasta que sobrou.
pub fn limpar_depois(programa: &Path, pasta: &Path) {
    let linha = format!("\"{}\" --limpar \"{}\"", programa.display(), pasta.display());
    let _ = gravar_valores(INICIO_UMA_VEZ, &[texto(NOME, linha)]);
}

/// Espera um processo terminar.
///
/// # Parâmetros
/// - `id`: número do processo.
/// - `limite`: tempo máximo.
pub fn esperar_processo(id: u32, limite: Duration) {
    // SAFETY: o handle é fechado no fim do bloco.
    unsafe {
        if let Ok(processo) = OpenProcess(PROCESS_SYNCHRONIZE, false, id) {
            let processo = Alca(processo);
            let _ = WaitForSingleObject(processo.0, limite.as_millis() as u32) == WAIT_OBJECT_0;
        }
    }
}

/// Recorta a janela em círculos, para os cliques fora da lata chegarem ao que está atrás dela.
///
/// As funções são chamadas direto, com os tipos da documentação do Windows.
///
/// # Parâmetros
/// - `janela`: janela do instalador.
/// - `circulos`: centro e raio de cada um, em pixels da tela.
pub fn recortar(janela: isize, circulos: &[(i32, i32, i32)]) {
    use core::ffi::c_void;
    #[link(name = "gdi32")]
    extern "system" {
        fn CreateEllipticRgn(esquerda: i32, topo: i32, direita: i32, base: i32) -> *mut c_void;
        fn CombineRgn(destino: *mut c_void, um: *mut c_void, outro: *mut c_void, modo: i32) -> i32;
        fn DeleteObject(objeto: *mut c_void) -> i32;
    }
    #[link(name = "user32")]
    extern "system" {
        fn SetWindowRgn(janela: *mut c_void, regiao: *mut c_void, redesenhar: i32) -> i32;
    }
    /// `RGN_OR`: soma as duas regiões.
    const SOMAR: i32 = 2;
    // SAFETY: cada região é liberada aqui, menos a final, que passa a ser do Windows quando `SetWindowRgn` dá certo.
    unsafe {
        let total = CreateEllipticRgn(0, 0, 0, 0);
        if total.is_null() {
            return;
        }
        // Soma os círculos em uma região só.
        for &(x, y, raio) in circulos {
            let parte = CreateEllipticRgn(x - raio, y - raio, x + raio, y + raio);
            CombineRgn(total, total, parte, SOMAR);
            DeleteObject(parte);
        }
        // Sem o recorte, a janela funciona igual; só os cliques nos cantos ficam nela.
        if SetWindowRgn(janela as *mut c_void, total, 1) == 0 {
            DeleteObject(total);
        }
    }
}
