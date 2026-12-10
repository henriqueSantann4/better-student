//! Download dos "Materiais de Aula" das Turmas Virtuais do SUAP.
//!
//! O link de cada material só abre com o login do aluno. Quem baixa é o
//! próprio núcleo, como no Moodle: ele lê o cookie de sessão do SUAP que já
//! está na webview do app (o aluno entrou pela janela do SUAP) e faz o pedido
//! com ele. A página do SUAP não participa: nada vindo do site decide onde ou
//! com que nome gravar.
//!
//! Cuidados:
//! - só caminhos de material do SUAP (`/edu/registrar_acesso_aluno_material_aula/<diário>/<id>/`);
//! - o cookie só vai para o próprio SUAP. O "registrar acesso" redireciona
//!   para o arquivo (às vezes em outro servidor, com endereço assinado): é
//!   seguido sem o cookie. Terminou numa página de outro site (Drive,
//!   YouTube...) = é um link: o app oferece abrir no navegador;
//! - a pasta e o nome vêm do app; do SUAP só a extensão (validada);
//! - nada é sobrescrito: se o nome já existe, vira "nome (2).pdf".

use std::fs;
use std::io::{Read, Write};
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, Url};

use crate::materiais::{marcar_da_internet, nome_livre, nome_valido, pasta_dentro, raiz_valida};

/// Registro do último download (`diagnostico-materiais-suap.log` na pasta de
/// dados do app), para achar problemas. Guarda só endereço SEM parâmetros,
/// código de resposta e tipo do conteúdo: nunca o cookie nem o conteúdo.
struct Registro(Option<std::path::PathBuf>);

impl Registro {
    fn novo(app: &AppHandle) -> Self {
        let caminho = app.path().app_data_dir().ok().map(|d| d.join("diagnostico-materiais-suap.log"));
        if let Some(c) = &caminho {
            let _ = fs::write(c, "");
        }
        Registro(caminho)
    }

    fn linha(&self, texto: &str) {
        if let Some(c) = &self.0 {
            if let Ok(mut f) = fs::OpenOptions::new().append(true).create(true).open(c) {
                let _ = writeln!(f, "{texto}");
            }
        }
    }
}

/// Endereço sem parâmetros (um endereço assinado leva a assinatura neles).
fn sem_parametros(endereco: &Url) -> String {
    format!("{}://{}{}", endereco.scheme(), endereco.host_str().unwrap_or(""), endereco.path())
}

/// Até quantos materiais por pedido, o tamanho máximo de cada um e quantos redirecionamentos seguir.
const MAXIMO_ITENS: usize = 60;
const TAMANHO_MAXIMO: u64 = 500 * 1024 * 1024;
const MAXIMO_REDIRECIONAMENTOS: usize = 5;

#[derive(Clone, serde::Deserialize)]
pub struct ItemMaterial {
    /// Caminho do material no SUAP: /edu/registrar_acesso_aluno_material_aula/<diário>/<id>/
    caminho: String,
    /// Nome do arquivo SEM extensão (vem do app, já limpo).
    nome: String,
}

fn caminho_de_material(caminho: &str) -> bool {
    let partes: Vec<&str> = caminho.trim_matches('/').split('/').collect();
    partes.len() == 4
        && partes[0] == "edu"
        && partes[1] == "registrar_acesso_aluno_material_aula"
        && partes[2..].iter().all(|p| !p.is_empty() && p.len() <= 12 && p.chars().all(|c| c.is_ascii_digit()))
}

/// O que aconteceu com um material.
enum Resultado {
    Gravado(String),
    /// Não é arquivo: "externo" (outro site) ou "pagina" (página do SUAP).
    NaoArquivo(&'static str),
    /// O SUAP pediu login: a sessão do app expirou.
    PrecisaEntrar,
}

/// Baixa os materiais para a pasta da disciplina, um por um. Avisa cada
/// resultado pelo evento `suap:material` (para a barra de progresso) e
/// devolve `None` no fim, ou `Some("login")` se o SUAP pediu para entrar.
#[tauri::command]
pub async fn suap_baixar_materiais(
    app: AppHandle,
    servidor: String,
    raiz: String,
    pasta: String,
    itens: Vec<ItemMaterial>,
    navegador: String,
) -> Result<Option<String>, String> {
    if itens.is_empty() || itens.len() > MAXIMO_ITENS {
        return Err("lista de materiais inválida".into());
    }
    for item in &itens {
        if !caminho_de_material(&item.caminho) {
            return Err("endereço de material inválido".into());
        }
        nome_valido(&item.nome)?;
    }
    let base: Url = servidor.parse().map_err(|_| "endereço do SUAP inválido".to_string())?;
    let host = base.host_str().unwrap_or_default().to_string();
    if base.scheme() != "https" || !host.starts_with("suap.") || !host.ends_with(".edu.br") {
        return Err("o endereço precisa ser https://suap.<instituto>.edu.br".into());
    }
    let destino = pasta_dentro(&raiz_valida(&raiz)?, &pasta)?;
    // O SUAP liga a sessão ao navegador em que o aluno entrou: o pedido vai com a
    // mesma identificação (User-Agent) da webview do app, que é quem entrou.
    if navegador.is_empty() || navegador.len() > 400 || !navegador.chars().all(|c| c.is_ascii_graphic() || c == ' ') {
        return Err("identificação do navegador inválida".into());
    }
    let registro = Registro::novo(&app);
    registro.linha(&format!("pedido: {} materiais", itens.len()));

    // O cookie de sessão do SUAP fica na webview (o aluno entrou pela janela do SUAP do app).
    // Lido aqui, num comando assíncrono: no Windows, ler cookies na thread principal trava.
    let janela = app.get_webview_window("main").ok_or("janela principal não encontrada")?;
    let cookies = janela.cookies_for_url(base.clone()).map_err(|e| e.to_string())?;
    let nomes: Vec<String> = cookies.iter().map(|c| c.name().to_string()).collect();
    registro.linha(&format!("cookies do SUAP: {}", if nomes.is_empty() { "nenhum".to_string() } else { nomes.join(", ") }));
    if cookies.is_empty() {
        return Ok(Some("login".into()));
    }
    let cookie = cookies.iter().map(|c| format!("{}={}", c.name(), c.value())).collect::<Vec<_>>().join("; ");

    tauri::async_runtime::spawn_blocking(move || {
        let tls = native_tls::TlsConnector::new().map_err(|e| e.to_string())?;
        let agente = ureq::AgentBuilder::new()
            .tls_connector(Arc::new(tls))
            .redirects(0) // seguidos à mão, para o cookie nunca sair do SUAP
            .user_agent(&navegador)
            .timeout_connect(Duration::from_secs(15))
            .timeout_read(Duration::from_secs(60))
            .build();
        for (indice, item) in itens.iter().enumerate() {
            let endereco = base.join(&item.caminho).map_err(|e| e.to_string())?;
            // Como um clique na aba "Materiais de Aula" da Turma Virtual.
            let diario = item.caminho.trim_matches('/').split('/').nth(2).unwrap_or("");
            let origem = base.join(&format!("/edu/sala_virtual/{diario}/?tab=materiais")).map_err(|e| e.to_string())?;
            registro.linha(&format!("material {indice}: {}", item.caminho));
            let resultado = baixar_um(&agente, &endereco, &origem, &host, &cookie, &destino, &item.nome, &registro);
            registro.linha(&format!(
                "  resultado: {}",
                match &resultado {
                    Ok(Resultado::Gravado(a)) => format!("gravado como {a}"),
                    Ok(Resultado::NaoArquivo(m)) => format!("não é arquivo ({m})"),
                    Ok(Resultado::PrecisaEntrar) => "o SUAP pediu login".into(),
                    Err(e) => format!("erro: {e}"),
                }
            ));
            let evento = match resultado {
                Ok(Resultado::Gravado(arquivo)) => serde_json::json!({ "indice": indice, "ok": true, "arquivo": arquivo }),
                Ok(Resultado::NaoArquivo(motivo)) => serde_json::json!({ "indice": indice, "ok": false, "erro": motivo }),
                Ok(Resultado::PrecisaEntrar) => return Ok(Some("login".to_string())),
                Err(erro) => serde_json::json!({ "indice": indice, "ok": false, "erro": erro }),
            };
            let _ = app.emit_to("main", "suap:material", evento);
        }
        Ok(None)
    })
    .await
    .map_err(|e| e.to_string())?
}

fn baixar_um(
    agente: &ureq::Agent,
    inicio: &Url,
    origem: &Url,
    host: &str,
    cookie: &str,
    pasta: &std::path::Path,
    nome: &str,
    registro: &Registro,
) -> Result<Resultado, String> {
    let mut endereco = inicio.clone();
    let mut resposta = None;
    let mut seguiu_pagina = false;
    for _ in 0..=MAXIMO_REDIRECIONAMENTOS {
        // Só por HTTPS: um redirecionamento para http:// no próprio SUAP
        // mandaria o cookie da sessão sem criptografia.
        let no_suap = endereco.scheme() == "https" && endereco.host_str() == Some(host);
        if !matches!(endereco.scheme(), "https" | "http") {
            return Ok(Resultado::NaoArquivo("externo"));
        }
        let mut pedido = agente.get(endereco.as_str());
        // O cookie de sessão só vai para o próprio SUAP. O "registrar acesso" do
        // SUAP costuma redirecionar o arquivo para outro servidor (endereço
        // assinado, que não precisa de login): esse é seguido sem o cookie.
        if no_suap {
            pedido = pedido.set("Cookie", cookie).set("Referer", origem.as_str());
        }
        let quem = if no_suap { "o SUAP" } else { "o servidor do arquivo" };
        let r = pedido.call().map_err(|e| {
            let texto = match e {
                ureq::Error::Status(codigo, _) => format!("{quem} respondeu HTTP {codigo}"),
                ureq::Error::Transport(t) => format!("falha de conexão com {quem}: {}", t.kind()),
            };
            registro.linha(&format!("  GET {} -> {texto}", sem_parametros(&endereco)));
            texto
        })?;
        registro.linha(&format!(
            "  GET {}{} -> {} {} {}",
            sem_parametros(&endereco),
            if no_suap { " (com cookie)" } else { "" },
            r.status(),
            r.content_type(),
            r.header("content-disposition").unwrap_or("")
        ));
        if (300..400).contains(&r.status()) {
            let destino = r.header("location").ok_or("redirecionamento sem endereço")?;
            endereco = endereco.join(destino).map_err(|e| e.to_string())?;
            continue;
        }
        // Página do SUAP (não de login) no lugar do arquivo: procura nela, uma
        // vez, o link do arquivo enviado pelo professor (/media/...).
        if no_suap && !seguiu_pagina && r.content_type().eq_ignore_ascii_case("text/html") && !e_login(&endereco) {
            let mut html = String::new();
            r.into_reader().take(4 * 1024 * 1024).read_to_string(&mut html).map_err(|e| e.to_string())?;
            registro.linha(&format!("  página: {} caracteres, título: {}", html.len(), titulo_de(&html)));
            match link_do_arquivo(&html) {
                Some(link) => {
                    endereco = endereco.join(&link).map_err(|e| e.to_string())?;
                    seguiu_pagina = true;
                    continue;
                }
                None => return Ok(Resultado::NaoArquivo("pagina")),
            }
        }
        resposta = Some(r);
        break;
    }
    let resposta = resposta.ok_or("redirecionamentos demais")?;

    let tipo = resposta.content_type().to_ascii_lowercase();
    if tipo == "text/html" {
        if endereco.host_str() != Some(host) {
            // Terminou numa página de outro site (Drive, YouTube...): é um link.
            return Ok(Resultado::NaoArquivo("externo"));
        }
        if e_login(&endereco) {
            return Ok(Resultado::PrecisaEntrar);
        }
        return Ok(Resultado::NaoArquivo("pagina"));
    }

    let extensao = extensao_de(resposta.header("content-disposition"), endereco.path(), &tipo);
    let caminho = nome_livre(pasta, nome_valido(&format!("{nome}.{extensao}"))?);
    // Grava num temporário e renomeia: arquivo pela metade nunca fica com o nome final.
    let temporario = caminho.with_extension(format!("{extensao}.baixando"));
    let mut saida = fs::File::create(&temporario).map_err(|e| format!("não consegui gravar: {e}"))?;
    let mut leitor = resposta.into_reader().take(TAMANHO_MAXIMO + 1);
    let copiados = std::io::copy(&mut leitor, &mut saida).map_err(|e| {
        let _ = fs::remove_file(&temporario);
        format!("download interrompido: {e}")
    })?;
    saida.flush().map_err(|e| e.to_string())?;
    drop(saida);
    if copiados > TAMANHO_MAXIMO {
        let _ = fs::remove_file(&temporario);
        return Err("arquivo grande demais (mais de 500 MB)".into());
    }
    fs::rename(&temporario, &caminho).map_err(|e| {
        let _ = fs::remove_file(&temporario);
        format!("não consegui gravar: {e}")
    })?;
    // Do servidor de onde o arquivo veio de fato (pode não ser o SUAP).
    marcar_da_internet(&caminho, &endereco);
    Ok(Resultado::Gravado(caminho.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default()))
}

/// Título da página (para o registro), sem dados do aluno: só o <title>.
fn titulo_de(html: &str) -> String {
    let minusculo = html.to_ascii_lowercase();
    let inicio = minusculo.find("<title>").map(|i| i + 7);
    let fim = minusculo.find("</title>");
    match (inicio, fim) {
        (Some(i), Some(f)) if f > i => html[i..f].trim().chars().take(120).collect(),
        _ => "(sem título)".into(),
    }
}

fn e_login(endereco: &Url) -> bool {
    endereco.path().contains("/accounts/login") || endereco.path().contains("/login")
}

/// Primeiro link para um arquivo enviado (`/media/...`) numa página do SUAP.
fn link_do_arquivo(html: &str) -> Option<String> {
    for parte in html.split("href=").skip(1) {
        let aspas = parte.chars().next()?;
        if aspas != '"' && aspas != '\'' {
            continue;
        }
        let valor = parte[1..].split(aspas).next().unwrap_or("");
        if valor.contains("/media/") {
            return Some(valor.replace("&amp;", "&"));
        }
    }
    None
}

/// Extensão do arquivo: do nome que o SUAP manda, do endereço final ou do tipo.
fn extensao_de(disposicao: Option<&str>, caminho: &str, tipo: &str) -> String {
    let valida = |e: &str| !e.is_empty() && e.len() <= 8 && e.chars().all(|c| c.is_ascii_alphanumeric());
    let do_nome = |nome: &str| nome.rsplit_once('.').map(|(_, e)| e.trim_matches(|c| c == '"' || c == '\'' || c == ' ').to_ascii_lowercase());
    if let Some(d) = disposicao {
        if let Some(pos) = d.to_ascii_lowercase().find("filename") {
            let resto = &d[pos..];
            let nome = resto.split(';').next().unwrap_or("").rsplit(['=', '\'']).next().unwrap_or("");
            if let Some(e) = do_nome(nome).filter(|e| valida(e)) {
                return e;
            }
        }
    }
    if let Some(e) = caminho.rsplit('/').next().and_then(do_nome).filter(|e| valida(e)) {
        return e;
    }
    match tipo {
        "application/pdf" => "pdf",
        "image/png" => "png",
        "image/jpeg" => "jpg",
        "image/gif" => "gif",
        "application/zip" => "zip",
        "text/plain" => "txt",
        "application/msword" => "doc",
        "application/vnd.ms-powerpoint" => "ppt",
        "application/vnd.ms-excel" => "xls",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document" => "docx",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation" => "pptx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" => "xlsx",
        _ => "bin",
    }
    .to_string()
}

#[cfg(test)]
mod testes {
    use super::{caminho_de_material, extensao_de, link_do_arquivo};

    #[test]
    fn acha_o_link_do_arquivo_na_pagina() {
        let html = r#"<a href="/edu/aluno/1/">x</a> <a class="btn" href="/media/edu/material_aula/aula%201.pdf?a=1&amp;b=2">Baixar</a>"#;
        assert_eq!(link_do_arquivo(html).as_deref(), Some("/media/edu/material_aula/aula%201.pdf?a=1&b=2"));
        assert_eq!(link_do_arquivo("<a href='/edu/x/'>x</a>"), None);
    }

    #[test]
    fn so_aceita_caminho_de_material_do_suap() {
        assert!(caminho_de_material("/edu/registrar_acesso_aluno_material_aula/391040/233462/"));
        assert!(!caminho_de_material("/edu/aluno/123/"));
        assert!(!caminho_de_material("/edu/registrar_acesso_aluno_material_aula/1/../2/"));
        assert!(!caminho_de_material("//outro.site/edu/registrar_acesso_aluno_material_aula/1/2/"));
    }

    #[test]
    fn acha_a_extensao() {
        assert_eq!(extensao_de(Some("attachment; filename=\"Aula 1.PDF\""), "/x", "application/octet-stream"), "pdf");
        assert_eq!(extensao_de(Some("inline; filename*=UTF-8''aula%20dois.pptx"), "/x", ""), "pptx");
        assert_eq!(extensao_de(None, "/media/edu/material/aula.docx", ""), "docx");
        assert_eq!(extensao_de(None, "/edu/registrar/1/2/", "application/pdf"), "pdf");
        assert_eq!(extensao_de(None, "/x", "application/x-estranho"), "bin");
    }
}
