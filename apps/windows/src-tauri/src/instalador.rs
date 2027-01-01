//! O combinado entre o Planner e o instalador dele: abrir quieto junto com o Windows e sair quando uma versão nova chega.

use tauri::AppHandle;
use windows::{
    core::w,
    Win32::{
        Foundation::{CloseHandle, WAIT_OBJECT_0},
        System::Threading::{CreateEventW, WaitForSingleObject, INFINITE},
    },
};

/// Argumento que o instalador grava na lista de início do Windows.
const COM_O_WINDOWS: &str = "--com-o-windows";

/// `true` se foi o Windows que abriu o Planner, e não a pessoa.
///
/// # Parâmetros
/// - `argumentos`: linha de comando do processo.
pub fn veio_com_o_windows(argumentos: &[String]) -> bool {
    argumentos.iter().any(|argumento| argumento == COM_O_WINDOWS)
}

/// Espera, em outra thread, o instalador pedir para o Planner sair. O caderno já está no disco, porque cada mudança é gravada na
/// hora.
///
/// # Parâmetros
/// - `app`: aplicativo a encerrar.
pub fn esperar_pedido_de_saida(app: AppHandle) {
    std::thread::spawn(move || {
        // SAFETY: o nome é fixo, e o handle fica aberto nesta thread até o pedido chegar ou o processo acabar. Sem o evento, o
        // instalador encerra o Planner por conta própria.
        unsafe {
            let Ok(evento) = CreateEventW(None, true, false, w!("Local\\TokibiPlanner.Sair")) else { return };
            let pediu = WaitForSingleObject(evento, INFINITE) == WAIT_OBJECT_0;
            let _ = CloseHandle(evento);
            if pediu {
                app.exit(0);
            }
        }
    });
}
