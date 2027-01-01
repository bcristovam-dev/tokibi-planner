//! Guarda a identidade da conexão no Cofre de Credenciais do Windows, fora dos arquivos do app. Mesma forma do Tokibi Desktop.

use windows::{
    core::{PCWSTR, PWSTR},
    Win32::Security::Credentials::{CredFree, CredReadW, CredWriteW, CREDENTIALW, CRED_FLAGS, CRED_PERSIST_LOCAL_MACHINE, CRED_TYPE_GENERIC},
};

/// Nome do item no cofre.
const ITEM: &str = "TokibiPlanner/conexao";
/// Rótulo do item. Não é uma conta.
const ROTULO: &str = "tokibi-planner";

/// Texto em UTF-16 terminado em zero, como o Windows pede.
fn largo(texto: &str) -> Vec<u16> {
    texto.encode_utf16().chain(std::iter::once(0)).collect()
}

/// Lê o segredo. `None` se ainda não existe ou se o cofre não respondeu.
pub fn ler() -> Option<String> {
    let nome = largo(ITEM);
    let mut item: *mut CREDENTIALW = std::ptr::null_mut();
    // SAFETY: `nome` termina em zero e vive durante a chamada; `item` só é lido se ela deu certo e é liberado logo depois.
    unsafe {
        CredReadW(PCWSTR(nome.as_ptr()), CRED_TYPE_GENERIC, None, &mut item).ok()?;
        let dados = &*item;
        let texto = (!dados.CredentialBlob.is_null()).then(|| std::slice::from_raw_parts(dados.CredentialBlob, dados.CredentialBlobSize as usize).to_vec());
        CredFree(item as *const std::ffi::c_void);
        String::from_utf8(texto?).ok()
    }
}

/// Grava o segredo por cima do anterior.
///
/// # Parâmetros
/// - `segredo`: texto de até 2 KB.
pub fn gravar(segredo: &str) -> Result<(), String> {
    let (mut nome, mut rotulo) = (largo(ITEM), largo(ROTULO));
    let item = CREDENTIALW {
        Flags: CRED_FLAGS(0),
        Type: CRED_TYPE_GENERIC,
        TargetName: PWSTR(nome.as_mut_ptr()),
        Comment: PWSTR::null(),
        LastWritten: Default::default(),
        CredentialBlobSize: segredo.len() as u32,
        CredentialBlob: segredo.as_ptr() as *mut u8,
        Persist: CRED_PERSIST_LOCAL_MACHINE,
        AttributeCount: 0,
        Attributes: std::ptr::null_mut(),
        TargetAlias: PWSTR::null(),
        UserName: PWSTR(rotulo.as_mut_ptr()),
    };
    // SAFETY: `nome`, `rotulo` e `segredo` vivem até o fim da chamada, e o Windows só lê deles.
    unsafe { CredWriteW(&item, 0) }.map_err(|_| "o cofre do Windows recusou a chave".to_string())
}
