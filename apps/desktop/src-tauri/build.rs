fn main() {
    // Lista os comandos do app para o Tauri gerar uma permissão para cada um
    // (`allow-versao-nucleo`, `allow-abrir-suap`, `allow-entregar-suap`).
    // Com isso, cada janela só chama o que a sua "capability" permitir: a
    // janela do SUAP, por exemplo, só pode chamar `entregar_suap`.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "versao_nucleo",
            "abrir_suap",
            "entregar_suap",
            "suap_sem_sessao",
            "entregar_formulario_suap",
            "entregar_envio_suap",
            "suap_formulario_enviar",
            "suap_baixar_materiais",
            "entregar_material_suap",
            "suap_material_falhou",
            "suap_baixar_fim",
            "suap_baixar_cancelar",
            "fechar_suap_escondido",
            "email_conectar",
            "email_conectado",
            "email_desconectar",
            "email_buscar",
            "moodle_conectar",
            "moodle_fechar_escondido",
            "notificar",
            "lembretes_agendar",
            "moodle_conectado",
            "moodle_chave",
            "moodle_desconectar",
            "materiais_pasta_padrao",
            "materiais_listar",
            "materiais_copiar",
            "materiais_abrir",
            "materiais_baixar_moodle",
        ]),
    ))
    .expect("erro ao preparar o build do Tauri");
}
