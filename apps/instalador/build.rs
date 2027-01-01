/// Comandos que a tela pode chamar. Cada um vira uma permissão, citada em `capabilities/janela.json`.
const COMANDOS: &[&str] = &[
    "janela_inicio",
    "janela_pronta",
    "janela_arrastar",
    "janela_minimizar",
    "janela_fechar",
    "janela_recortar",
    "pasta_conferir",
    "pasta_escolher",
    "planner_aberto",
    "instalar",
    "cancelar",
    "remover",
    "abrir_planner",
    "abrir_pasta",
];

/// Prepara o ícone, as permissões e o manifesto do Windows.
fn main() {
    println!("cargo:rerun-if-changed=../windows/src-tauri/icons/icon.ico");
    println!("cargo:rerun-if-changed=dist");
    let manifesto = tauri_build::AppManifest::new().commands(COMANDOS);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifesto)).expect("falha ao preparar o instalador do Tokibi Planner");
}
