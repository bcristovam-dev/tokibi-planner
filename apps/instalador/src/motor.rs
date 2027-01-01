//! O motor da instalação: copia, troca, desfaz e remove. Não conhece a tela nem fala direto com o Windows.
//!
//! Tudo é copiado e conferido em uma pasta provisória antes de encostar no que já existe. A troca move os arquivos, e qualquer
//! falha devolve cada um ao lugar.

use crate::pacote::Pacote;
use serde::{Deserialize, Serialize};
use std::{
    fs, io,
    io::Write,
    path::{Component, Path, PathBuf},
    sync::atomic::{AtomicBool, Ordering},
    time::Duration,
};

/// Programa principal.
pub const PROGRAMA: &str = "tokibi-planner.exe";
/// Desinstalador. O nome é o do instalador antigo, que é substituído.
pub const REMOVEDOR: &str = "uninstall.exe";
/// Tudo que o instalador põe na pasta. Só estes arquivos são trocados ou apagados.
const ARQUIVOS: [&str; 2] = [PROGRAMA, REMOVEDOR];
/// Cópia nova, ainda fora do lugar.
const NOVO: &str = ".tokibi-novo";
/// O que saiu do lugar na troca.
const ANTIGO: &str = ".tokibi-antigo";
/// Folga para o que o disco gasta por conta própria.
const FOLGA: u64 = 16 * 1024 * 1024;

/// Motivo de uma parada, já com nome que a tela entende.
#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Falha {
    /// `cancelado`, `negado`, `preso`, `espaco`, `pacote`, `pasta`, `aberto`, `permissao`, `conta` ou `windows`.
    pub codigo: String,
    pub caminho: String,
    pub detalhe: String,
}

impl Falha {
    /// Monta uma falha com nome próprio.
    ///
    /// # Parâmetros
    /// - `codigo`: nome da falha.
    /// - `caminho`: arquivo ou pasta envolvidos.
    /// - `detalhe`: texto técnico, para quem for copiar o erro.
    pub fn nova(codigo: &str, caminho: &Path, detalhe: impl ToString) -> Self {
        Self { codigo: codigo.into(), caminho: caminho.display().to_string(), detalhe: detalhe.to_string() }
    }

    /// Traduz um erro do sistema.
    ///
    /// # Parâmetros
    /// - `caminho`: arquivo envolvido.
    /// - `erro`: erro devolvido pelo Windows.
    pub fn sistema(caminho: &Path, erro: &io::Error) -> Self {
        // As chamadas COM embrulham o código do Windows em 0x8007xxxx.
        let numero = erro.raw_os_error().map(|numero| if numero as u32 >> 16 == 0x8007 { numero & 0xffff } else { numero });
        let tipo = numero.map_or(erro.kind(), |numero| io::Error::from_raw_os_error(numero).kind());
        let codigo = match (numero, tipo) {
            // Outro programa está com o arquivo.
            (Some(32 | 33), _) => "preso",
            (Some(112 | 39), _) => "espaco",
            (_, io::ErrorKind::PermissionDenied) => "negado",
            (_, io::ErrorKind::InvalidData | io::ErrorKind::UnexpectedEof) => "pacote",
            _ => "windows",
        };
        Self::nova(codigo, caminho, erro)
    }
}

/// Em que parte a instalação está.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Parte {
    /// Copiando para a pasta provisória.
    Copiar,
    /// Trocando os arquivos antigos pelos novos. Daqui em diante, cancelar não adianta.
    Trocar,
    /// Lista de aplicativos do Windows e atalhos.
    Atalhos,
}

/// O que depende do Windows. Nos testes, é trocado por uma versão de mentira.
pub trait Sistema {
    /// Espaço livre no disco da pasta, em bytes. `None` se não der para saber.
    fn espaco_livre(&self, pasta: &Path) -> Option<u64>;
    /// Fecha o Planner que roda dessa pasta.
    fn fechar(&self, pasta: &Path) -> Result<(), Falha>;
    /// Anota o Planner na lista de aplicativos do Windows.
    fn registrar(&self, pasta: &Path, versao: &str, bytes: u64) -> Result<(), Falha>;
    /// Cria os atalhos. `area` liga ou desliga o da área de trabalho.
    fn criar_atalhos(&self, pasta: &Path, area: bool) -> Result<(), Falha>;
    /// Tira os atalhos e o registro.
    fn esquecer(&self);
}

/// Confere se um nome de pasta é aceito pelo Windows.
fn nome_valido(nome: &str) -> bool {
    !nome.is_empty() && !nome.contains(['\\', '/', ':', '*', '?', '"', '<', '>', '|', '\0']) && !nome.ends_with(['.', ' '])
}

/// Compara caminhos como o Windows: sem diferenciar maiúsculas.
///
/// # Parâmetros
/// - `caminho`: caminho a testar.
/// - `raiz`: pasta que pode conter `caminho`.
pub fn dentro(caminho: &Path, raiz: &Path) -> bool {
    let minusculo = |caminho: &Path| PathBuf::from(caminho.to_string_lossy().to_lowercase());
    minusculo(caminho).starts_with(minusculo(raiz))
}

/// Confere a pasta escolhida e devolve o caminho limpo.
///
/// # Parâmetros
/// - `pasta`: caminho digitado ou escolhido.
///
/// # Retorno
/// Falha `pasta` quando o lugar não serve: relativo, de rede, raiz de um disco ou dentro da pasta do Windows.
pub fn conferir_pasta(pasta: &Path) -> Result<PathBuf, Falha> {
    let recusar = |motivo: &str| Err(Falha::nova("pasta", pasta, motivo));
    let texto = pasta.to_string_lossy();
    let letras = texto.as_bytes();
    let local = cfg!(not(windows)) || (letras.len() > 3 && letras[0].is_ascii_alphabetic() && letras[1] == b':' && letras[2] == b'\\');
    if !pasta.is_absolute() || !local || texto.chars().count() > 200 {
        return recusar("caminho_invalido");
    }
    let mut limpa = PathBuf::new();
    let mut nomes = 0;
    // Reescreve o caminho parte por parte. Uma subida (`..`) ou um nome que o Windows não aceita interrompe.
    for parte in pasta.components() {
        match parte {
            Component::Normal(nome) if nome_valido(&nome.to_string_lossy()) => nomes += 1,
            Component::Prefix(_) | Component::RootDir => {}
            _ => return recusar("nome_invalido"),
        }
        limpa.push(parte);
    }
    if nomes == 0 {
        return recusar("raiz_do_disco");
    }
    if std::env::var_os("SystemRoot").is_some_and(|windows| dentro(&limpa, Path::new(&windows))) {
        return recusar("pasta_do_windows");
    }
    Ok(limpa)
}

/// Repete uma operação por até dois segundos quando o arquivo está preso, porque o antivírus costuma soltar logo.
///
/// # Parâmetros
/// - `fazer`: operação a tentar.
fn insistir(mut fazer: impl FnMut() -> io::Result<()>) -> io::Result<()> {
    let mut vezes = 0;
    // Termina no primeiro sucesso, em um erro que não é de arquivo preso ou na vigésima tentativa.
    loop {
        match fazer() {
            Err(erro) if vezes < 20 && matches!(erro.raw_os_error(), Some(5 | 32 | 33)) => {
                vezes += 1;
                std::thread::sleep(Duration::from_millis(100));
            }
            feito => return feito,
        }
    }
}

/// Apaga as pastas provisórias que uma instalação interrompida deixou.
///
/// # Parâmetros
/// - `pasta`: pasta da instalação.
pub fn varrer(pasta: &Path) {
    // O nome delas tem um número no fim. O que ainda estiver preso fica para a próxima vez.
    for item in fs::read_dir(pasta).into_iter().flatten().flatten() {
        let nome = item.file_name();
        let nome = nome.to_string_lossy();
        if nome.starts_with(NOVO) || nome.starts_with(ANTIGO) {
            let _ = fs::remove_dir_all(item.path());
        }
    }
}

/// Uma pasta provisória com nome livre, porque uma antiga pode ter ficado presa.
fn livre(pasta: &Path, base: &str) -> PathBuf {
    (0..).map(|numero| pasta.join(format!("{base}-{numero}"))).find(|caminho| !caminho.exists()).unwrap_or_else(|| pasta.join(base))
}

/// Instala ou atualiza. Em caso de falha, a pasta volta a ficar como estava.
///
/// # Parâmetros
/// - `sistema`: ponte com o Windows.
/// - `pacote`: pacote aberto.
/// - `pasta`: lugar escolhido.
/// - `area`: atalho na área de trabalho.
/// - `parar`: vira `true` quando a pessoa desiste. Vale até começar a troca.
/// - `avisar`: recebe a parte atual e o avanço, de 0 a 1.
pub fn instalar(sistema: &dyn Sistema, pacote: &Pacote, pasta: &Path, area: bool, parar: &AtomicBool, avisar: &mut dyn FnMut(Parte, f64)) -> Result<(), Falha> {
    let pasta = conferir_pasta(pasta)?;
    let criada = !pasta.exists();
    fs::create_dir_all(&pasta).map_err(|erro| Falha::sistema(&pasta, &erro))?;
    varrer(&pasta);
    let nova = livre(&pasta, NOVO);
    let feito = preparar(sistema, pacote, &pasta, &nova, parar, avisar).and_then(|()| trocar(sistema, pacote, &pasta, &nova, area, avisar));
    let _ = fs::remove_dir_all(&nova);
    if feito.is_err() && criada {
        // Só sai se estiver vazia.
        let _ = fs::remove_dir(&pasta);
    }
    feito
}

/// Copia tudo para a pasta provisória, sem mexer no que já existe.
fn preparar(sistema: &dyn Sistema, pacote: &Pacote, pasta: &Path, nova: &Path, parar: &AtomicBool, avisar: &mut dyn FnMut(Parte, f64)) -> Result<(), Falha> {
    let desistiu = || if parar.load(Ordering::Acquire) { Err(Falha::nova("cancelado", pasta, "")) } else { Ok(()) };
    if sistema.espaco_livre(pasta).is_some_and(|livre| livre < pacote.ocupa() + FOLGA) {
        return Err(Falha::nova("espaco", pasta, pacote.ocupa()));
    }
    desistiu()?;
    avisar(Parte::Copiar, 0.05);
    let conteudo = pacote.programa().map_err(|erro| Falha::sistema(pasta, &erro))?;
    desistiu()?;
    fs::create_dir_all(nova).map_err(|erro| Falha::sistema(nova, &erro))?;
    let destino = nova.join(PROGRAMA);
    let falha = |erro: io::Error| Falha::sistema(&destino, &erro);
    let mut arquivo = fs::File::create(&destino).map_err(falha)?;
    let pedacos = conteudo.len().div_ceil(1 << 20).max(1);
    // Pedaços de 1 MB: o progresso anda e o cancelamento responde logo.
    for (numero, pedaco) in conteudo.chunks(1 << 20).enumerate() {
        desistiu()?;
        arquivo.write_all(pedaco).map_err(falha)?;
        avisar(Parte::Copiar, 0.2 + 0.55 * (numero + 1) as f64 / pedacos as f64);
    }
    arquivo.sync_all().map_err(falha)?;
    drop(arquivo);
    let removedor = nova.join(REMOVEDOR);
    pacote.gravar_removedor(&removedor).map_err(|erro| Falha::sistema(&removedor, &erro))?;
    desistiu()
}

/// Tira os arquivos antigos do lugar, põe os novos e avisa o Windows. Uma falha desfaz tudo na ordem inversa.
fn trocar(sistema: &dyn Sistema, pacote: &Pacote, pasta: &Path, nova: &Path, area: bool, avisar: &mut dyn FnMut(Parte, f64)) -> Result<(), Falha> {
    avisar(Parte::Trocar, 0.8);
    sistema.fechar(pasta)?;
    let antiga = livre(pasta, ANTIGO);
    let mut movidos: Vec<(PathBuf, PathBuf)> = Vec::new();
    let mut mover = |de: PathBuf, para: PathBuf| {
        insistir(|| fs::rename(&de, &para)).map_err(|erro| Falha::sistema(&de, &erro))?;
        movidos.push((de, para));
        Ok::<(), Falha>(())
    };
    let feito = (|| {
        fs::create_dir_all(&antiga).map_err(|erro| Falha::sistema(&antiga, &erro))?;
        // Primeiro saem os antigos, depois entram os novos, já conferidos.
        for nome in ARQUIVOS.iter().filter(|nome| pasta.join(nome).is_file()) {
            mover(pasta.join(nome), antiga.join(nome))?;
        }
        for nome in ARQUIVOS {
            mover(nova.join(nome), pasta.join(nome))?;
        }
        avisar(Parte::Atalhos, 0.92);
        // O registro vem por último: uma falha nos atalhos ainda deixa a lista do Windows como estava.
        sistema.criar_atalhos(pasta, area)?;
        sistema.registrar(pasta, &pacote.versao, pacote.ocupa())
    })();
    if feito.is_err() {
        // Devolve cada arquivo, do último movido para o primeiro.
        for (de, para) in movidos.iter().rev() {
            let _ = insistir(|| fs::rename(para, de));
        }
    } else {
        avisar(Parte::Atalhos, 1.0);
    }
    let _ = fs::remove_dir_all(&antiga);
    feito
}

/// Apaga os arquivos do Planner de uma pasta, e a pasta, se sobrar vazia.
///
/// # Parâmetros
/// - `pasta`: pasta da instalação.
/// - `manter`: arquivo que não pode sair agora, como o desinstalador em uso.
///
/// # Retorno
/// Quantos arquivos continuaram presos.
pub fn apagar(pasta: &Path, manter: Option<&Path>) -> usize {
    let mut presos = 0;
    // O programa sai primeiro: enquanto o desinstalador existir, ainda dá para tentar de novo.
    for nome in ARQUIVOS {
        let arquivo = pasta.join(nome);
        if !arquivo.exists() || manter.is_some_and(|manter| dentro(&arquivo, manter)) {
            continue;
        }
        presos += usize::from(insistir(|| fs::remove_file(&arquivo)).is_err());
    }
    varrer(pasta);
    let _ = fs::remove_dir(pasta);
    presos
}

/// Remove o Planner. Os dados da pessoa ficam em outra pasta e não são tocados aqui.
///
/// # Parâmetros
/// - `sistema`: ponte com o Windows.
/// - `pasta`: pasta da instalação.
/// - `manter`: veja [`apagar`].
pub fn remover(sistema: &dyn Sistema, pasta: &Path, manter: Option<&Path>) -> Result<usize, Falha> {
    let pasta = conferir_pasta(pasta)?;
    if !pasta.join(PROGRAMA).is_file() && !pasta.join(REMOVEDOR).is_file() {
        return Err(Falha::nova("pasta", &pasta, "sem_o_planner"));
    }
    sistema.fechar(&pasta)?;
    let presos = apagar(&pasta, manter);
    sistema.esquecer();
    Ok(presos)
}

#[cfg(test)]
mod testes {
    use super::*;
    use crate::pacote::montar;
    use std::cell::RefCell;

    /// Um Windows de mentira, que pode falhar na hora de registrar.
    #[derive(Default)]
    struct Falso {
        livre: Option<u64>,
        falhar: bool,
        chamadas: RefCell<Vec<&'static str>>,
    }

    impl Sistema for Falso {
        fn espaco_livre(&self, _: &Path) -> Option<u64> {
            self.livre
        }
        fn fechar(&self, _: &Path) -> Result<(), Falha> {
            self.chamadas.borrow_mut().push("fechar");
            Ok(())
        }
        fn registrar(&self, pasta: &Path, versao: &str, bytes: u64) -> Result<(), Falha> {
            assert_eq!((versao, bytes > 0), ("0.3.0", true));
            self.chamadas.borrow_mut().push("registrar");
            if self.falhar { Err(Falha::nova("negado", pasta, "teste")) } else { Ok(()) }
        }
        fn criar_atalhos(&self, _: &Path, _: bool) -> Result<(), Falha> {
            self.chamadas.borrow_mut().push("atalhos");
            Ok(())
        }
        fn esquecer(&self) {
            self.chamadas.borrow_mut().push("esquecer");
        }
    }

    /// Cria uma pasta de teste vazia.
    fn lugar(nome: &str) -> PathBuf {
        let caminho = std::env::temp_dir().join(format!("planner-lata-{nome}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&caminho);
        fs::create_dir_all(&caminho).unwrap();
        caminho
    }

    /// Monta um instalador pequeno, com um programa de pouco mais de 3 MB.
    fn amostra(raiz: &Path) -> (Pacote, Vec<u8>) {
        let grande: Vec<u8> = (0..3_200_000_u32).map(|em| (em % 251) as u8).collect();
        fs::write(raiz.join("lata.exe"), b"instalador").unwrap();
        fs::write(raiz.join("planner.exe"), &grande).unwrap();
        let pacote = montar(&raiz.join("lata.exe"), &raiz.join("planner.exe"), "0.3.0", &raiz.join("setup.exe")).unwrap();
        (pacote, grande)
    }

    const SEGUIR: AtomicBool = AtomicBool::new(false);

    #[test]
    fn instala_atualiza_e_remove() {
        let raiz = lugar("ciclo");
        let (pacote, grande) = amostra(&raiz);
        assert_eq!((pacote.versao.as_str(), pacote.ocupa()), ("0.3.0", 3_200_010));
        let pasta = raiz.join("Meus apps").join("Tokibi Planner");
        let falso = Falso::default();
        let mut ultimo = 0.0;
        instalar(&falso, &pacote, &pasta, true, &SEGUIR, &mut |_, valor| {
            assert!(valor >= ultimo && valor <= 1.0);
            ultimo = valor;
        })
        .unwrap();
        assert_eq!(ultimo, 1.0);
        assert_eq!(fs::read(pasta.join(PROGRAMA)).unwrap(), grande);
        assert_eq!(fs::read(pasta.join(REMOVEDOR)).unwrap(), b"instalador");
        // Por cima de uma versão antiga, com um arquivo que é da pessoa.
        fs::write(pasta.join(PROGRAMA), b"velho").unwrap();
        fs::write(pasta.join("meu.txt"), b"meu").unwrap();
        fs::create_dir(pasta.join(".tokibi-novo-7")).unwrap();
        instalar(&falso, &pacote, &pasta, true, &SEGUIR, &mut |_, _| {}).unwrap();
        assert_eq!(fs::read(pasta.join(PROGRAMA)).unwrap(), grande);
        assert_eq!(fs::read_dir(&pasta).unwrap().count(), 3);
        assert_eq!(remover(&falso, &pasta, None).unwrap(), 0);
        // O arquivo da pessoa fica, e a pasta também, por causa dele.
        assert_eq!(fs::read_dir(&pasta).unwrap().count(), 1);
        assert!(remover(&falso, &pasta, None).is_err());
        assert_eq!(*falso.chamadas.borrow(), ["fechar", "atalhos", "registrar", "fechar", "atalhos", "registrar", "fechar", "esquecer"]);
        fs::remove_dir_all(raiz).unwrap();
    }

    #[test]
    fn desfaz_tudo_na_falha() {
        let raiz = lugar("desfaz");
        let (pacote, _) = amostra(&raiz);
        let pasta = raiz.join("Tokibi Planner");
        fs::create_dir(&pasta).unwrap();
        fs::write(pasta.join(PROGRAMA), b"velho").unwrap();
        fs::write(pasta.join(REMOVEDOR), b"velho removedor").unwrap();
        let falso = Falso { falhar: true, ..Falso::default() };
        assert_eq!(instalar(&falso, &pacote, &pasta, true, &SEGUIR, &mut |_, _| {}).unwrap_err().codigo, "negado");
        assert_eq!(fs::read(pasta.join(PROGRAMA)).unwrap(), b"velho");
        assert_eq!(fs::read(pasta.join(REMOVEDOR)).unwrap(), b"velho removedor");
        assert_eq!(fs::read_dir(&pasta).unwrap().count(), 2);
        // Cancelar durante a cópia não encosta na pasta nem fecha o programa.
        falso.chamadas.borrow_mut().clear();
        let parar = AtomicBool::new(false);
        let falha = instalar(&falso, &pacote, &pasta, true, &parar, &mut |_, valor| if valor > 0.3 { parar.store(true, Ordering::Release) }).unwrap_err();
        assert_eq!(falha.codigo, "cancelado");
        assert!(falso.chamadas.borrow().is_empty());
        assert_eq!(fs::read_dir(&pasta).unwrap().count(), 2);
        // Sem espaço, a pasta nova nem fica criada.
        let cheio = Falso { livre: Some(1), ..Falso::default() };
        let outra = raiz.join("Outra");
        assert_eq!(instalar(&cheio, &pacote, &outra, true, &SEGUIR, &mut |_, _| {}).unwrap_err().codigo, "espaco");
        assert!(!outra.exists());
        fs::remove_dir_all(raiz).unwrap();
    }

    #[test]
    fn recusa_pacote_estragado() {
        let raiz = lugar("estragado");
        amostra(&raiz);
        let arquivo = raiz.join("setup.exe");
        let inteiro = fs::read(&arquivo).unwrap();
        assert!(Pacote::abrir(&raiz.join("lata.exe")).unwrap().is_none());
        // Baixado pela metade: sem rodapé, não há pacote.
        fs::write(&arquivo, &inteiro[..inteiro.len() / 2]).unwrap();
        assert!(Pacote::abrir(&arquivo).unwrap().is_none());
        // Um byte trocado no meio aparece na soma do conteúdo.
        let mut torto = inteiro.clone();
        torto[inteiro.len() / 2] ^= 1;
        fs::write(&arquivo, &torto).unwrap();
        let pacote = Pacote::abrir(&arquivo).unwrap().unwrap();
        let pasta = raiz.join("Tokibi Planner");
        assert_eq!(instalar(&Falso::default(), &pacote, &pasta, true, &SEGUIR, &mut |_, _| {}).unwrap_err().codigo, "pacote");
        assert!(!pasta.exists());
        // E um byte trocado no rodapé, na soma dele.
        let mut torto = inteiro.clone();
        torto[inteiro.len() - 90] ^= 1;
        fs::write(&arquivo, &torto).unwrap();
        assert!(Pacote::abrir(&arquivo).is_err());
        // Montar em cima de um instalador que já tem pacote dobraria o conteúdo.
        fs::write(&arquivo, &inteiro).unwrap();
        assert!(montar(&arquivo, &raiz.join("planner.exe"), "0.3.0", &raiz.join("x.exe")).is_err());
        fs::remove_dir_all(raiz).unwrap();
    }

    #[test]
    fn confere_pastas() {
        let raiz = Path::new(if cfg!(windows) { "C:\\" } else { "/" });
        for caminho in ["", "../a", "a/../b", "a\u{0}b", "nome.", "a|b"] {
            assert!(conferir_pasta(&raiz.join(caminho)).is_err(), "{caminho}");
        }
        assert!(conferir_pasta(Path::new("Tokibi")).is_err());
        assert!(conferir_pasta(&raiz.join("Meus apps").join("Tokibi Planner")).is_ok());
        #[cfg(windows)]
        for caminho in [r"\\servidor\pasta\Tokibi", r"C:Tokibi", r"C:\Windows\Tokibi", r"C:\WINDOWS\System32\Tokibi", "/a/b"] {
            assert!(conferir_pasta(Path::new(caminho)).is_err(), "{caminho}");
        }
    }
}
