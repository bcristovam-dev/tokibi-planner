/// Declara os comandos do app para que só a janela com permissão possa chamá-los.
fn main() {
    let comandos = tauri_build::AppManifest::new().commands(&[
        "ler_caderno",
        "gravar_caderno",
        "exportar_copia",
        "agendar_lembretes",
        "ajustar_bandeja",
        "conexao_estado",
        "conexao_convidar",
        "conexao_cancelar",
        "conexao_esquecer",
        "conexao_pedido",
        "conexao_responder",
    ]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(comandos)).expect("falha ao preparar o Tokibi Planner");
}
