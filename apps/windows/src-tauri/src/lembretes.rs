//! Avisos do Windows na hora das tarefas. A página manda a lista inteira a cada mudança; aqui uma linha de execução dorme até o próximo.

use std::{
    sync::{Arc, Condvar, Mutex},
    thread,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, State};
use tauri_plugin_notification::NotificationExt;

/// Atraso máximo de um aviso. Se o computador dormiu mais que isso, o aviso já não ajuda.
const ATRASO_MAXIMO: u64 = 60 * 60 * 1000;

/// Um aviso, como a página manda. `quando` é o instante em ms desde 1970.
#[derive(serde::Deserialize)]
pub struct Lembrete {
    titulo: String,
    quando: u64,
}

/// Lista de avisos e o sinal de que ela mudou.
#[derive(Default)]
pub struct Agenda {
    lista: Mutex<Vec<Lembrete>>,
    mudou: Condvar,
}

/// Troca a lista de avisos.
///
/// # Parâmetros
/// - `lista`: próximos avisos, já em ordem.
#[tauri::command]
pub fn agendar_lembretes(agenda: State<'_, Arc<Agenda>>, lista: Vec<Lembrete>) {
    *agenda.lista.lock().unwrap_or_else(|erro| erro.into_inner()) = lista;
    agenda.mudou.notify_all();
}

/// Começa a vigiar a agenda. Sem avisos marcados, a linha de execução fica parada.
///
/// # Parâmetros
/// - `app`: usado para mostrar os avisos.
/// - `agenda`: lista dividida com a página.
pub fn vigiar(app: AppHandle, agenda: Arc<Agenda>) {
    thread::spawn(move || {
        let mut lista = agenda.lista.lock().unwrap_or_else(|erro| erro.into_inner());
        // Mostra o que venceu, dorme até o próximo ou até a lista mudar, e repete enquanto o app viver.
        loop {
            let agora = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |tempo| tempo.as_millis() as u64);
            let (vencidos, futuros): (Vec<_>, Vec<_>) = std::mem::take(&mut *lista).into_iter().partition(|um| um.quando <= agora);
            for um in vencidos.iter().filter(|um| agora - um.quando < ATRASO_MAXIMO) {
                // Com as notificações desligadas no Windows, não há o que fazer aqui.
                let _ = app.notification().builder().title(&um.titulo).body("Está na hora.").show();
            }
            let falta = futuros.iter().map(|um| um.quando - agora).min();
            *lista = futuros;
            lista = match falta {
                // O teto de um minuto corrige a conta depois que o computador dorme.
                Some(ms) => agenda.mudou.wait_timeout(lista, Duration::from_millis(ms.min(60_000))).unwrap_or_else(|erro| erro.into_inner()).0,
                None => agenda.mudou.wait(lista).unwrap_or_else(|erro| erro.into_inner()),
            };
        }
    });
}
