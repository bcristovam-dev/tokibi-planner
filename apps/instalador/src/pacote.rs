//! O Planner colado no fim do instalador.
//!
//! O arquivo final é `[instalador][Planner comprimido][rodapé]`. O rodapé tem tamanho fixo, então o instalador acha o pacote
//! abrindo a si mesmo. Sem rodapé, o mesmo programa é o desinstalador.

use sha2::{Digest, Sha256};
use std::{
    fs::File,
    io::{self, Read, Seek, SeekFrom, Write},
    path::{Path, PathBuf},
};

/// Marca do começo do rodapé. O número muda se o formato mudar.
const MARCA: &[u8; 16] = b"PLANNER-LATA-01\n";
/// Espaço reservado para a versão.
const LETRAS: usize = 16;
/// Marca, três tamanhos, versão, soma do conteúdo e soma do próprio rodapé.
const RODAPE: usize = 16 + 24 + LETRAS + 32 + 32;
/// Maior programa aceito, para um arquivo estragado não pedir memória sem fim.
const LIMITE: u64 = 512 * 1024 * 1024;

/// O pacote aberto. Guarda onde cada parte está, sem segurar o conteúdo na memória.
#[derive(Clone, Debug)]
pub struct Pacote {
    arquivo: PathBuf,
    /// Tamanho só do instalador. É o que vira o desinstalador.
    instalador: u64,
    apertado: u64,
    aberto: u64,
    soma: [u8; 32],
    pub versao: String,
}

/// Erro de conteúdo estragado.
fn estragado(motivo: &str) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, motivo)
}

/// Soma SHA-256.
fn somar(dados: &[u8]) -> [u8; 32] {
    Sha256::digest(dados).into()
}

impl Pacote {
    /// Procura o pacote no fim de um arquivo.
    ///
    /// # Parâmetros
    /// - `arquivo`: o instalador, que normalmente é o próprio programa.
    ///
    /// # Retorno
    /// `None` quando não há pacote, que é o caso do desinstalador. Um pacote incompleto devolve erro.
    pub fn abrir(arquivo: &Path) -> io::Result<Option<Self>> {
        let mut fonte = File::open(arquivo)?;
        let tamanho = fonte.metadata()?.len();
        if tamanho < RODAPE as u64 {
            return Ok(None);
        }
        let mut rodape = [0_u8; RODAPE];
        fonte.seek(SeekFrom::End(-(RODAPE as i64)))?;
        fonte.read_exact(&mut rodape)?;
        if &rodape[..16] != MARCA {
            return Ok(None);
        }
        if somar(&rodape[..RODAPE - 32]) != rodape[RODAPE - 32..] {
            return Err(estragado("rodape_estragado"));
        }
        let numero = |em: usize| u64::from_le_bytes(rodape[em..em + 8].try_into().unwrap_or_default());
        let (instalador, apertado, aberto) = (numero(16), numero(24), numero(32));
        if aberto > LIMITE || apertado > LIMITE * 2 || instalador.checked_add(apertado) != Some(tamanho - RODAPE as u64) {
            return Err(estragado("tamanho_errado"));
        }
        let versao = String::from_utf8_lossy(&rodape[40..40 + LETRAS]).trim_end_matches('\0').to_owned();
        let soma = rodape[40 + LETRAS..72 + LETRAS].try_into().map_err(|_| estragado("soma_ilegivel"))?;
        Ok(Some(Self { arquivo: arquivo.to_owned(), instalador, apertado, aberto, soma, versao }))
    }

    /// Espaço que a instalação ocupa: o Planner e o desinstalador, em bytes.
    pub fn ocupa(&self) -> u64 {
        self.aberto + self.instalador
    }

    /// Lê, abre e confere o Planner inteiro, na memória.
    pub fn programa(&self) -> io::Result<Vec<u8>> {
        let mut apertado = vec![0_u8; self.apertado as usize];
        let mut fonte = File::open(&self.arquivo)?;
        fonte.seek(SeekFrom::Start(self.instalador))?;
        fonte.read_exact(&mut apertado)?;
        // O Windows recusa um conteúdo torto com códigos próprios; para a tela, é tudo pacote estragado.
        let aberto = crate::aperto::abrir(&apertado, self.aberto as usize).map_err(|_| estragado("conteudo_estragado"))?;
        if somar(&aberto) == self.soma { Ok(aberto) } else { Err(estragado("conteudo_estragado")) }
    }

    /// Grava só o instalador, sem o pacote, para servir de desinstalador.
    ///
    /// # Parâmetros
    /// - `destino`: arquivo a criar.
    pub fn gravar_removedor(&self, destino: &Path) -> io::Result<()> {
        let mut fonte = File::open(&self.arquivo)?.take(self.instalador);
        io::copy(&mut fonte, &mut File::create(destino)?).map(|_| ())
    }
}

/// Monta o instalador: copia o programa dele e cola o Planner no fim.
///
/// # Parâmetros
/// - `instalador`: este mesmo executável, ainda sem pacote.
/// - `planner`: programa compilado.
/// - `versao`: versão do Planner, com até 16 letras.
/// - `saida`: instalador a criar.
pub fn montar(instalador: &Path, planner: &Path, versao: &str, saida: &Path) -> io::Result<Pacote> {
    if Pacote::abrir(instalador)?.is_some() {
        return Err(estragado("instalador_ja_tem_pacote"));
    }
    if versao.is_empty() || versao.len() > LETRAS || !versao.bytes().all(|letra| letra.is_ascii_digit() || letra == b'.') {
        return Err(estragado("versao_invalida"));
    }
    let aberto = std::fs::read(planner)?;
    let apertado = crate::aperto::apertar(&aberto)?;
    let mut destino = File::create(saida)?;
    let tamanho = io::copy(&mut File::open(instalador)?, &mut destino)?;
    destino.write_all(&apertado)?;
    let mut rodape = MARCA.to_vec();
    for numero in [tamanho, apertado.len() as u64, aberto.len() as u64] {
        rodape.extend(numero.to_le_bytes());
    }
    rodape.extend(versao.bytes().chain(std::iter::repeat(0)).take(LETRAS));
    rodape.extend(somar(&aberto));
    let soma = somar(&rodape);
    rodape.extend(soma);
    destino.write_all(&rodape)?;
    destino.sync_all()?;
    drop(destino);
    Pacote::abrir(saida)?.ok_or_else(|| estragado("pacote_sumiu"))
}
