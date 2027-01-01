//! Compressão do programa dentro do instalador, com o LZMS que já vem no Windows. Mesma escolha do Tokibi Desktop.

use std::io;

#[cfg(windows)]
use windows::Win32::Storage::Compression::{
    CloseCompressor, CloseDecompressor, Compress, CreateCompressor, CreateDecompressor, Decompress, SetCompressorInformation, COMPRESSOR_HANDLE, COMPRESS_ALGORITHM_LZMS, COMPRESS_INFORMATION_CLASS_BLOCK_SIZE, DECOMPRESSOR_HANDLE,
};

/// Trecho em que o Windows procura repetições. O padrão, de 1 MB, comprime pior.
#[cfg(windows)]
static TRECHO: u32 = 32 * 1024 * 1024;

/// Comprime um conteúdo.
///
/// # Parâmetros
/// - `aberto`: conteúdo original.
#[cfg(windows)]
pub fn apertar(aberto: &[u8]) -> io::Result<Vec<u8>> {
    let mut alca = COMPRESSOR_HANDLE::default();
    // SAFETY: `alca` recebe o compressor e é fechada abaixo. Os ponteiros valem durante cada chamada.
    unsafe {
        CreateCompressor(COMPRESS_ALGORITHM_LZMS, None, &mut alca)?;
        // Se o Windows recusar o trecho maior, o padrão dele serve.
        let _ = SetCompressorInformation(alca, COMPRESS_INFORMATION_CLASS_BLOCK_SIZE, (&raw const TRECHO).cast(), size_of::<u32>());
        let mut apertado = vec![0_u8; aberto.len() + aberto.len() / 8 + 4096];
        let mut usado = 0_usize;
        let feito = Compress(alca, Some(aberto.as_ptr().cast()), aberto.len(), Some(apertado.as_mut_ptr().cast()), apertado.len(), &mut usado);
        let _ = CloseCompressor(alca);
        feito?;
        apertado.truncate(usado);
        Ok(apertado)
    }
}

/// Abre um conteúdo comprimido por [`apertar`].
///
/// # Parâmetros
/// - `apertado`: conteúdo comprimido.
/// - `tamanho`: tamanho original, anotado no pacote.
#[cfg(windows)]
pub fn abrir(apertado: &[u8], tamanho: usize) -> io::Result<Vec<u8>> {
    let mut alca = DECOMPRESSOR_HANDLE::default();
    // SAFETY: `aberto` tem exatamente `tamanho` bytes, e o Windows não escreve além do tamanho informado.
    unsafe {
        CreateDecompressor(COMPRESS_ALGORITHM_LZMS, None, &mut alca)?;
        let mut aberto = vec![0_u8; tamanho];
        let mut usado = 0_usize;
        let feito = Decompress(alca, Some(apertado.as_ptr().cast()), apertado.len(), Some(aberto.as_mut_ptr().cast()), tamanho, Some(&mut usado));
        let _ = CloseDecompressor(alca);
        feito?;
        if usado == tamanho { Ok(aberto) } else { Err(io::ErrorKind::InvalidData.into()) }
    }
}

/// Fora do Windows só rodam os testes: o conteúdo é guardado como está.
#[cfg(not(windows))]
pub fn apertar(aberto: &[u8]) -> io::Result<Vec<u8>> {
    Ok(aberto.to_vec())
}

/// Par de [`apertar`] nos testes fora do Windows.
#[cfg(not(windows))]
pub fn abrir(apertado: &[u8], tamanho: usize) -> io::Result<Vec<u8>> {
    if apertado.len() == tamanho { Ok(apertado.to_vec()) } else { Err(io::ErrorKind::InvalidData.into()) }
}
