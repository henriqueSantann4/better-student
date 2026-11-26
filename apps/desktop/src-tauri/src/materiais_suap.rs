//! Download dos "Materiais de Aula" das Turmas Virtuais do SUAP.
//!
//! O link de cada material só abre com o login do aluno, então quem baixa é
//! a janela do SUAP (escondida), que já tem a sessão. Ela entrega os bytes
//! ao Rust, que grava na pasta da disciplina.
//!
//! Cuidados, porque a janela do SUAP é um site de fora:
//! - só há gravação enquanto existe um download PEDIDO PELO APP (`Pedido`);
//! - a pasta e o nome de cada arquivo vêm do pedido do app, nunca da página;
//!   da página só vem a extensão (validada) e os bytes;
//! - só caminhos de material do SUAP são aceitos no pedido;
//! - nada é sobrescrito: se o nome já existe, vira "nome (2).pdf".

use base64::Engine;
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

use crate::materiais::{nome_livre, nome_valido, pasta_dentro, raiz_valida};
use crate::{JANELA_SUAP, SCRIPT_SUAP};

/// Até quantos materiais por pedido e o tamanho máximo de cada um.
const MAXIMO_ITENS: usize = 60;
const TAMANHO_MAXIMO: usize = 100 * 1024 * 1024;

#[derive(Clone, serde::Deserialize, serde::Serialize)]
pub struct ItemMaterial {
    /// Caminho do material no SUAP: /edu/registrar_acesso_aluno_material_aula/<diário>/<id>/
    caminho: String,
    /// Nome do arquivo SEM extensão (vem do app, já limpo).
    nome: String,
}

/// O download em andamento (no máximo um por vez).
struct Pedido {
    pasta: PathBuf,
    itens: Vec<ItemMaterial>,
    entregues: Vec<bool>,
}

#[derive(Default)]
pub struct DownloadsSuap(Mutex<Option<Pedido>>);

fn caminho_de_material(caminho: &str) -> bool {
    let partes: Vec<&str> = caminho.trim_matches('/').split('/').collect();
    partes.len() == 4
        && partes[0] == "edu"
        && partes[1] == "registrar_acesso_aluno_material_aula"
        && partes[2..].iter().all(|p| !p.is_empty() && p.len() <= 12 && p.chars().all(|c| c.is_ascii_digit()))
}

/// Pedido do APP: baixa estes materiais para a pasta da disciplina. Abre a
/// janela do SUAP escondida, que baixa um por um e chama `entregar_material_suap`.
#[tauri::command]
pub async fn suap_baixar_materiais(
    app: AppHandle,
    estado: State<'_, DownloadsSuap>,
    servidor: String,
    raiz: String,
    pasta: String,
    itens: Vec<ItemMaterial>,
) -> Result<(), String> {
    if itens.is_empty() || itens.len() > MAXIMO_ITENS {
        return Err("lista de materiais inválida".into());
    }
    for item in &itens {
        if !caminho_de_material(&item.caminho) {
            return Err("endereço de material inválido".into());
        }
        nome_valido(&item.nome)?;
    }
    let url: tauri::Url = servidor.parse().map_err(|_| "endereço do SUAP inválido".to_string())?;
    let host = url.host_str().unwrap_or_default();
    if url.scheme() != "https" || !host.starts_with("suap.") || !host.ends_with(".edu.br") {
        return Err("o endereço precisa ser https://suap.<instituto>.edu.br".into());
    }
    if app.get_webview_window(JANELA_SUAP).is_some() {
        return Err("o SUAP está ocupado (atualizando ou com outra janela aberta); tente de novo em instantes".into());
    }
    let destino = pasta_dentro(&raiz_valida(&raiz)?, &pasta)?;

    // Só os caminhos vão para a página (os nomes ficam aqui).
    let caminhos: Vec<&str> = itens.iter().map(|i| i.caminho.as_str()).collect();
    let modo = format!(
        "window.__BETTER_STUDENT_SILENCIOSO__ = true; window.__BETTER_STUDENT_BAIXAR__ = {};",
        serde_json::to_string(&caminhos).map_err(|e| e.to_string())?
    );
    let quantidade = itens.len();
    *estado.0.lock().map_err(|e| e.to_string())? = Some(Pedido { pasta: destino, itens, entregues: vec![false; quantidade] });

    let resultado = WebviewWindowBuilder::new(&app, JANELA_SUAP, WebviewUrl::External(url))
        .title("SUAP · Better Student")
        .visible(false)
        .initialization_script(&modo)
        .initialization_script(SCRIPT_SUAP)
        .build();
    if let Err(erro) = resultado {
        *estado.0.lock().map_err(|e| e.to_string())? = None;
        return Err(erro.to_string());
    }
    Ok(())
}

/// Da janela do SUAP: os bytes do material `indice` (em base64) e a extensão.
#[tauri::command]
pub fn entregar_material_suap(
    app: AppHandle,
    janela: WebviewWindow,
    estado: State<'_, DownloadsSuap>,
    indice: usize,
    extensao: String,
    base64: String,
) -> Result<(), String> {
    if janela.label() != JANELA_SUAP {
        return Err("comando exclusivo da janela do SUAP".into());
    }
    let mut guarda = estado.0.lock().map_err(|e| e.to_string())?;
    let pedido = guarda.as_mut().ok_or("nenhum download pedido")?;
    if indice >= pedido.itens.len() || pedido.entregues[indice] {
        return Err("material fora do pedido".into());
    }
    let extensao = extensao.to_ascii_lowercase();
    if extensao.is_empty() || extensao.len() > 8 || !extensao.chars().all(|c| c.is_ascii_alphanumeric()) {
        return Err("tipo de arquivo inválido".into());
    }
    if base64.len() > TAMANHO_MAXIMO / 3 * 4 + 8 {
        return Err("arquivo grande demais".into());
    }
    let bytes = base64::engine::general_purpose::STANDARD.decode(base64.as_bytes()).map_err(|_| "arquivo corrompido".to_string())?;
    let nome = format!("{}.{extensao}", pedido.itens[indice].nome);
    let caminho = nome_livre(&pedido.pasta, nome_valido(&nome)?);
    // Grava num temporário e renomeia: arquivo pela metade nunca fica com o nome final.
    let temporario = caminho.with_extension(format!("{extensao}.baixando"));
    fs::write(&temporario, &bytes).map_err(|e| format!("não consegui gravar: {e}"))?;
    fs::rename(&temporario, &caminho).map_err(|e| format!("não consegui gravar: {e}"))?;
    pedido.entregues[indice] = true;
    let arquivo = caminho.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let _ = app.emit_to("main", "suap:material", serde_json::json!({ "indice": indice, "ok": true, "arquivo": arquivo }));
    Ok(())
}

/// Da janela do SUAP: o material `indice` não deu para baixar (ex.: é um link
/// para outro site). O app oferece abrir no navegador.
#[tauri::command]
pub fn suap_material_falhou(app: AppHandle, janela: WebviewWindow, indice: usize, motivo: String) -> Result<(), String> {
    if janela.label() != JANELA_SUAP {
        return Err("comando exclusivo da janela do SUAP".into());
    }
    let motivo: String = motivo.chars().take(200).collect();
    app.emit_to("main", "suap:material", serde_json::json!({ "indice": indice, "ok": false, "erro": motivo }))
        .map_err(|e| e.to_string())
}

/// Da janela do SUAP: terminou (ou o SUAP pediu login). Encerra o pedido e fecha a janela.
#[tauri::command]
pub fn suap_baixar_fim(app: AppHandle, janela: WebviewWindow, estado: State<'_, DownloadsSuap>, motivo: Option<String>) -> Result<(), String> {
    if janela.label() != JANELA_SUAP {
        return Err("comando exclusivo da janela do SUAP".into());
    }
    *estado.0.lock().map_err(|e| e.to_string())? = None;
    let motivo: Option<String> = motivo.map(|m| m.chars().take(200).collect());
    let _ = app.emit_to("main", "suap:materiais_fim", motivo);
    janela.destroy().map_err(|e| e.to_string())
}

/// Do APP: desiste (ex.: demorou demais). Encerra o pedido e fecha a janela escondida.
#[tauri::command]
pub fn suap_baixar_cancelar(app: AppHandle, estado: State<'_, DownloadsSuap>) -> Result<(), String> {
    *estado.0.lock().map_err(|e| e.to_string())? = None;
    if let Some(janela) = app.get_webview_window(JANELA_SUAP) {
        if !janela.is_visible().unwrap_or(true) {
            let _ = janela.destroy();
        }
    }
    Ok(())
}

#[cfg(test)]
mod testes {
    use super::caminho_de_material;

    #[test]
    fn so_aceita_caminho_de_material_do_suap() {
        assert!(caminho_de_material("/edu/registrar_acesso_aluno_material_aula/391040/233462/"));
        assert!(!caminho_de_material("/edu/aluno/123/"));
        assert!(!caminho_de_material("/edu/registrar_acesso_aluno_material_aula/1/../2/"));
        assert!(!caminho_de_material("//outro.site/edu/registrar_acesso_aluno_material_aula/1/2/"));
    }
}
