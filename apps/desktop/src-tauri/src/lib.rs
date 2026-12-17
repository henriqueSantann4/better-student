//! Núcleo nativo do Better Student.
//!
//! A regra do projeto é manter esta camada fina: aqui fica só o que precisa
//! do sistema operacional (arquivos, rede local, notificações, cofre de
//! senhas). Regras de negócio ficam em TypeScript, no pacote `shared`.

mod email;
mod materiais;
mod materiais_suap;
mod notificacoes;
mod moodle;

use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_sql::{Migration, MigrationKind};

/// Endereço do banco. O plugin resolve o caminho relativo dentro da pasta de
/// dados do app (no Windows, `%APPDATA%\<identificador do app>`).
const BANCO: &str = "sqlite:better-student.db";

/// Rótulo da janela do SUAP. A capability `suap.json` vale só para ela.
const JANELA_SUAP: &str = "suap";

/// Script injetado em toda página da janela do SUAP (ver `suap.js`).
const SCRIPT_SUAP: &str = include_str!("suap.js");

/// Limite de tamanho do boletim recebido (5 MB), para não aceitar qualquer coisa.
const TAMANHO_MAXIMO_BOLETIM: usize = 5 * 1024 * 1024;

/// Comando de exemplo, chamado pela interface para confirmar que a ponte
/// TypeScript ↔ Rust está funcionando.
#[tauri::command]
fn versao_nucleo() -> String {
    format!("v{}", env!("CARGO_PKG_VERSION"))
}

/// Abre (ou traz para frente) a janela do SUAP. O usuário faz o login na
/// página do próprio SUAP; o script injetado busca o boletim depois disso.
///
/// `completo`: além do boletim e do "Detalhar" (que mudam ao longo do
/// semestre), busca também horários, calendário e os critérios de avaliação
/// das turmas virtuais, que quase não mudam. O app pede completo só na
/// primeira vez (ou quando o aluno manda buscar tudo de novo).
///
/// `silencioso`: abre a janela ESCONDIDA, para atualizar ao abrir o app sem
/// incomodar. Se a sessão do SUAP ainda vale (o WebView guarda os cookies do
/// site, como um navegador), o script busca tudo e entrega; se pedir login,
/// ele chama `suap_sem_sessao` e o app mostra o botão para entrar. A senha
/// continua nunca passando pelo app.
///
/// `conhecidos`: períodos anteriores ("2026_1") que o app já tem por inteiro.
/// Os outros períodos do filtro do boletim são buscados também (semestres
/// anteriores). Sem a lista, nenhum período anterior é buscado.
///
/// É `async` de propósito: no Windows, criar uma janela dentro de um comando
/// síncrono trava o app (problema conhecido do WebView2, wry#583).
#[tauri::command]
async fn abrir_suap(
    app: AppHandle,
    servidor: String,
    silencioso: Option<bool>,
    completo: Option<bool>,
    caminho: Option<String>,
    conhecidos: Option<Vec<String>>,
) -> Result<(), String> {
    // Vai para dentro de um script: só aceita o formato do SUAP ("2026_1").
    let conhecidos = match conhecidos {
        Some(lista) => {
            let valido = |c: &String| {
                c.len() == 6 && c.as_bytes()[4] == b'_' && c.chars().enumerate().all(|(i, x)| i == 4 || x.is_ascii_digit())
            };
            if lista.len() > 40 || !lista.iter().all(valido) {
                return Err("lista de períodos inválida".into());
            }
            format!("[{}]", lista.iter().map(|c| format!("\"{c}\"")).collect::<Vec<_>>().join(","))
        }
        None => "null".into(),
    };
    // `caminho`: abre ESCONDIDA numa página de formulário do SUAP (ex.:
    // solicitar atividade complementar). O script lê as opções do formulário
    // para o app montar o seu, e depois preenche e envia o que o ALUNO
    // escreveu no app (ver `suap_formulario_enviar`). Nada é inventado.
    let formulario = caminho.is_some();
    let silencioso = silencioso.unwrap_or(false) || formulario;
    let completo = completo.unwrap_or(true);
    let mut url: tauri::Url = servidor.parse().map_err(|_| "endereço do SUAP inválido".to_string())?;
    if let Some(caminho) = caminho {
        // Só caminhos do próprio SUAP: "/algo", sem "//" (outro site) nem esquema.
        let valido = caminho.starts_with('/')
            && !caminho.starts_with("//")
            && caminho.len() <= 300
            && caminho.chars().all(|c| c.is_ascii_graphic() && c != '\\');
        if !valido {
            return Err("caminho do SUAP inválido".into());
        }
        url = url.join(&caminho).map_err(|_| "caminho do SUAP inválido".to_string())?;
    }
    // Só aceita o SUAP de um instituto, por HTTPS: o mesmo padrão da capability.
    let host = url.host_str().unwrap_or_default().to_string();
    if url.scheme() != "https" || !host.starts_with("suap.") || !host.ends_with(".edu.br") {
        return Err("o endereço precisa ser https://suap.<instituto>.edu.br".into());
    }

    if let Some(janela) = app.get_webview_window(JANELA_SUAP) {
        // Já aberta (o usuário está nela, ou outra busca escondida): não mexe.
        if silencioso {
            return Err("a janela do SUAP já está aberta".into());
        }
        // Já aberta: fecha e abre de novo, para o script valer com o modo
        // pedido agora. Os cookies (a sessão do SUAP) continuam.
        let _ = janela.destroy();
    }

    // O modo vai num script à parte, que roda antes do `suap.js`.
    let modo = format!(
        "window.__BETTER_STUDENT_SILENCIOSO__ = {silencioso}; window.__BETTER_STUDENT_COMPLETO__ = {completo}; window.__BETTER_STUDENT_FORMULARIO__ = {formulario}; window.__BETTER_STUDENT_PERIODOS_CONHECIDOS__ = {conhecidos};"
    );
    let janela = WebviewWindowBuilder::new(&app, JANELA_SUAP, WebviewUrl::External(url))
        .title("SUAP · Better Student")
        .inner_size(1100.0, 800.0)
        .center()
        .visible(!silencioso)
        // Escondida, não pega o foco: no Windows, criar a janela tirava da
        // frente o que o aluno estava usando (um jogo em tela cheia minimizava).
        // A visível (entrar no SUAP, tela de carregamento) continua na frente.
        .focused(!silencioso)
        .initialization_script(&modo)
        .initialization_script(SCRIPT_SUAP)
        .build()
        .map_err(|e| e.to_string())?;
    // Visível: se o aluno fechar a janela no X antes de terminar, o app fica
    // sabendo (senão continuaria esperando o boletim para sempre). Vale só o
    // pedido de fechar (`CloseRequested`): o `destroy` de quando a janela é
    // aberta de novo não dispara, e o `close` depois da entrega chega quando o
    // app já recebeu o boletim e parou de ouvir.
    if !silencioso {
        let app = app.clone();
        janela.on_window_event(move |evento| {
            if let WindowEvent::CloseRequested { .. } = evento {
                let _ = app.emit_to("main", "suap:fechada", ());
            }
        });
    }
    Ok(())
}

/// Chamado pela janela do SUAP quando não dá para continuar: na escondida,
/// sessão expirada (a página pede login) ou busca que falhou; na visível,
/// busca que falhou (o aluno já viu o erro na faixa vermelha). Avisa o app,
/// fecha a janela e, se ela estava à vista, devolve o foco ao app, onde o
/// aluno vê o que houve e pode tentar de novo.
#[tauri::command]
fn suap_sem_sessao(app: AppHandle, janela: WebviewWindow, motivo: String) -> Result<(), String> {
    if janela.label() != JANELA_SUAP {
        return Err("comando exclusivo da janela do SUAP".into());
    }
    let motivo: String = motivo.chars().take(300).collect();
    let visivel = janela.is_visible().unwrap_or(false);
    app.emit_to("main", "suap:sem_sessao", motivo).map_err(|e| e.to_string())?;
    janela.destroy().map_err(|e| e.to_string())?;
    if visivel {
        if let Some(principal) = app.get_webview_window("main") {
            let _ = principal.set_focus();
        }
    }
    Ok(())
}

/// Andamento da busca na janela do SUAP (o passo e a porcentagem que a tela
/// de carregamento mostra). Na janela escondida é o único jeito de o app saber
/// quanto falta: ele desenha o anel de progresso do menu com isso.
#[tauri::command]
fn progresso_suap(app: AppHandle, janela: WebviewWindow, passo: String, porcento: f64) -> Result<(), String> {
    if janela.label() != JANELA_SUAP {
        return Err("comando exclusivo da janela do SUAP".into());
    }
    let passo: String = passo.chars().take(120).collect();
    let porcento = if porcento.is_finite() { porcento.clamp(0.0, 100.0) } else { 0.0 };
    app.emit_to("main", "suap:progresso", serde_json::json!({ "passo": passo, "porcento": porcento }))
        .map_err(|e| e.to_string())
}

/// Limite do que a janela do SUAP devolve sobre um formulário (opções, mensagens).
const TAMANHO_MAXIMO_FORMULARIO: usize = 200 * 1024;
/// Limite do que o app manda para o formulário (o anexo do SUAP vai até 5 MB; em base64, ~6,7 MB).
const TAMANHO_MAXIMO_ENVIO: usize = 8 * 1024 * 1024;

/// A janela escondida leu o formulário do SUAP (as opções de cada campo):
/// repassa ao app, que monta o formulário dele com elas.
#[tauri::command]
fn entregar_formulario_suap(app: AppHandle, janela: WebviewWindow, dados: serde_json::Value) -> Result<(), String> {
    if janela.label() != JANELA_SUAP {
        return Err("comando exclusivo da janela do SUAP".into());
    }
    if dados.to_string().len() > TAMANHO_MAXIMO_FORMULARIO {
        return Err("formulário grande demais".into());
    }
    app.emit_to("main", "suap:formulario", dados).map_err(|e| e.to_string())
}

/// Resultado do envio: `ok` e as mensagens do SUAP (de sucesso ou os erros
/// de cada campo). Deu certo, a janela escondida fecha; deu erro, ela fica
/// no formulário para o aluno corrigir no app e enviar de novo.
#[tauri::command]
fn entregar_envio_suap(app: AppHandle, janela: WebviewWindow, ok: bool, mensagens: Vec<String>) -> Result<(), String> {
    if janela.label() != JANELA_SUAP {
        return Err("comando exclusivo da janela do SUAP".into());
    }
    let mensagens: Vec<String> = mensagens.into_iter().take(30).map(|m| m.chars().take(300).collect()).collect();
    app.emit_to("main", "suap:envio", serde_json::json!({ "ok": ok, "mensagens": mensagens }))
        .map_err(|e| e.to_string())?;
    if ok {
        let _ = janela.destroy();
    }
    Ok(())
}

/// Chamado pelo APP (janela principal) quando o aluno clica em Enviar: passa
/// o que ele preencheu para o formulário do SUAP aberto na janela escondida,
/// que preenche os campos e salva. Os dados vão como JSON (nunca como código).
#[tauri::command]
fn suap_formulario_enviar(app: AppHandle, dados: serde_json::Value) -> Result<(), String> {
    let texto = serde_json::to_string(&dados).map_err(|e| e.to_string())?;
    if texto.len() > TAMANHO_MAXIMO_ENVIO {
        return Err("anexo grande demais (o SUAP aceita até 5 MB)".into());
    }
    let janela = app
        .get_webview_window(JANELA_SUAP)
        .ok_or_else(|| "o formulário do SUAP não está aberto; abra a aba de novo".to_string())?;
    janela
        .eval(&format!("window.__betterStudentEnviar && window.__betterStudentEnviar({texto});"))
        .map_err(|e| e.to_string())
}

/// Fecha a janela do SUAP se ela estiver escondida (o app desistiu de esperar).
/// A janela visível é do usuário: essa fica.
#[tauri::command]
fn fechar_suap_escondido(app: AppHandle) {
    if let Some(janela) = app.get_webview_window(JANELA_SUAP) {
        if !janela.is_visible().unwrap_or(true) {
            let _ = janela.destroy();
        }
    }
}

/// Página do "Detalhar" de uma disciplina, com o número do diário da linha
/// do boletim de onde ela veio (é por ele que o app acha a disciplina).
#[derive(Clone, serde::Serialize, serde::Deserialize)]
struct DetalheSuap {
    diario: String,
    html: String,
}

/// Limite de "Detalhar" aceitos de uma vez (um por disciplina).
const MAXIMO_DETALHES: usize = 40;

/// Um semestre anterior: o boletim do período e o que veio de cada disciplina.
#[derive(Clone, serde::Serialize, serde::Deserialize)]
struct PeriodoSuap {
    boletim: String,
    #[serde(default)]
    detalhes: Vec<DetalheSuap>,
    #[serde(default)]
    turmas: Vec<DetalheSuap>,
    /// Caixas "Horário de Aula" e "Calendário" dos Dados Gerais de cada turma.
    #[serde(default)]
    dados: Vec<DetalheSuap>,
    #[serde(default)]
    aulas: Vec<DetalheSuap>,
    #[serde(default)]
    materiais: Vec<DetalheSuap>,
}

/// Limite de semestres anteriores de uma vez.
const MAXIMO_PERIODOS: usize = 20;

/// Lista de páginas por disciplina dentro dos limites (quantidade e tamanho).
fn paginas_validas(lista: &[DetalheSuap]) -> bool {
    lista.len() <= MAXIMO_DETALHES
        && lista.iter().all(|d| d.html.len() <= TAMANHO_MAXIMO_BOLETIM && d.diario.len() <= 32)
}

/// O que a janela do SUAP entrega: o boletim e, se achou, os horários de
/// aula, o calendário acadêmico e o detalhamento das notas.
#[derive(Clone, serde::Serialize)]
struct PacoteSuap {
    boletim: String,
    horarios: Option<String>,
    calendario: Option<String>,
    detalhes: Vec<DetalheSuap>,
    /// Seção "Instrumentos e Critérios de Avaliação" de cada turma virtual
    /// (só ela: o resto da página tem dados dos colegas, que o app não quer).
    turmas: Vec<DetalheSuap>,
    /// Tabela "Aulas Ministradas" de cada turma virtual (só a tabela).
    aulas: Vec<DetalheSuap>,
    /// Tabela "Materiais de Aula" de cada turma virtual (só a tabela).
    materiais: Vec<DetalheSuap>,
    /// Aba "Atividades Complementares" do aluno (só as três caixas).
    atividades: Option<String>,
    /// Semestres anteriores que o app ainda não tinha por inteiro.
    anteriores: Vec<PeriodoSuap>,
    /// I.R.A.: a tabela de períodos e o geral, da aba "Dados Acadêmicos".
    rendimento: Option<String>,
    /// Perfil: só os campos liberados dos quadros "Dados Gerais" e "Dados
    /// Acadêmicos" (nome, curso, ingresso...); CPF e o resto não vêm.
    perfil: Option<String>,
    /// Estágios: cabeçalho e sub-abas de cada um, já em peças (JSON montado
    /// pelo `suap.js`; o app confere tudo antes de usar).
    estagios: Option<String>,
    /// Caixa de mensagens: as listas de cada página (sem o texto das mensagens).
    mensagens: Vec<String>,
    /// Aba "Histórico" (só as caixas das matérias), para o caminho até a formatura.
    historico: Option<String>,
    /// Aba "Requisitos de Conclusão" (só a tabela do progresso).
    requisitos: Option<String>,
    /// JSON da Matriz Curricular (só na busca completa).
    matriz: Option<String>,
}

/// Recebido da janela do SUAP: repassa o boletim (e horários/calendário, se vieram)
/// para a janela principal (evento `suap:boletim`), fecha a janela do SUAP e
/// volta ao app (se ela estava visível). Na importação pela tela, o app mostra
/// uma prévia; na atualização automática, grava direto.
#[tauri::command]
fn entregar_suap(
    app: AppHandle,
    janela: WebviewWindow,
    boletim: String,
    horarios: Option<String>,
    calendario: Option<String>,
    detalhes: Option<Vec<DetalheSuap>>,
    turmas: Option<Vec<DetalheSuap>>,
    aulas: Option<Vec<DetalheSuap>>,
    materiais: Option<Vec<DetalheSuap>>,
    atividades: Option<String>,
    anteriores: Option<Vec<PeriodoSuap>>,
    rendimento: Option<String>,
    perfil: Option<String>,
    estagios: Option<String>,
    mensagens: Option<Vec<String>>,
    historico: Option<String>,
    requisitos: Option<String>,
    matriz: Option<String>,
) -> Result<(), String> {
    if janela.label() != JANELA_SUAP {
        return Err("comando exclusivo da janela do SUAP".into());
    }
    let grande = |texto: &str| texto.len() > TAMANHO_MAXIMO_BOLETIM;
    let detalhes = detalhes.unwrap_or_default();
    let turmas = turmas.unwrap_or_default();
    let aulas = aulas.unwrap_or_default();
    let materiais = materiais.unwrap_or_default();
    let anteriores = anteriores.unwrap_or_default();
    let anteriores_validos = anteriores.len() <= MAXIMO_PERIODOS
        && anteriores.iter().all(|p| {
            !grande(&p.boletim)
                && paginas_validas(&p.detalhes)
                && paginas_validas(&p.turmas)
                && paginas_validas(&p.dados)
                && paginas_validas(&p.aulas)
                && paginas_validas(&p.materiais)
        });
    let mensagens = mensagens.unwrap_or_default();
    if !anteriores_validos
        || mensagens.len() > MAXIMO_PERIODOS
        || mensagens.iter().any(|m| grande(m))
        || grande(&boletim)
        || rendimento.as_deref().is_some_and(grande)
        || perfil.as_deref().is_some_and(grande)
        || estagios.as_deref().is_some_and(grande)
        || historico.as_deref().is_some_and(grande)
        || requisitos.as_deref().is_some_and(grande)
        || matriz.as_deref().is_some_and(grande)
        || horarios.as_deref().is_some_and(grande)
        || calendario.as_deref().is_some_and(grande)
        || atividades.as_deref().is_some_and(grande)
        || detalhes.len() > MAXIMO_DETALHES
        || detalhes.iter().any(|d| grande(&d.html) || d.diario.len() > 32)
        || turmas.len() > MAXIMO_DETALHES
        || turmas.iter().any(|d| grande(&d.html) || d.diario.len() > 32)
        || aulas.len() > MAXIMO_DETALHES
        || aulas.iter().any(|d| grande(&d.html) || d.diario.len() > 32)
        || materiais.len() > MAXIMO_DETALHES
        || materiais.iter().any(|d| grande(&d.html) || d.diario.len() > 32)
    {
        return Err("página do SUAP grande demais".into());
    }
    let escondida = !janela.is_visible().unwrap_or(true);
    app.emit_to("main", "suap:boletim", PacoteSuap { boletim, horarios, calendario, detalhes, turmas, aulas, materiais, atividades, anteriores, rendimento, perfil, estagios, mensagens, historico, requisitos, matriz })
        .map_err(|e| e.to_string())?;
    if !escondida {
        if let Some(principal) = app.get_webview_window("main") {
            let _ = principal.set_focus();
        }
    }
    janela.close().map_err(|e| e.to_string())
}

/// Migrations do banco, na ordem. Os arquivos `.sql` ficam em
/// `packages/shared` para serem reaproveitados pelo app do celular.
/// `include_str!` embute o texto do arquivo no executável durante a
/// compilação, então o instalador não precisa levar os `.sql` separados.
fn migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "esquema inicial",
            sql: include_str!("../../../../packages/shared/src/banco/migrations/0001_inicial.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "dados do suap",
            sql: include_str!("../../../../packages/shared/src/banco/migrations/0002_dados_suap.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "datas estimadas do semestre",
            sql: include_str!("../../../../packages/shared/src/banco/migrations/0003_datas_estimadas.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "calendario academico",
            sql: include_str!("../../../../packages/shared/src/banco/migrations/0004_calendario.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 5,
            description: "email",
            sql: include_str!("../../../../packages/shared/src/banco/migrations/0005_email.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 6,
            description: "origem da tarefa",
            sql: include_str!("../../../../packages/shared/src/banco/migrations/0006_tarefa_origem.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 7,
            description: "detalhamento das notas do suap",
            sql: include_str!("../../../../packages/shared/src/banco/migrations/0007_suap_detalhe.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 8,
            description: "provas e trabalhos do suap na agenda",
            sql: include_str!("../../../../packages/shared/src/banco/migrations/0008_tarefa_suap.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 9,
            description: "novidades para a caixa ao abrir o app",
            sql: include_str!("../../../../packages/shared/src/banco/migrations/0009_novidades.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 10,
            description: "criterios de avaliacao das disciplinas",
            sql: include_str!("../../../../packages/shared/src/banco/migrations/0010_criterios.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 11,
            description: "versao html dos e-mails",
            sql: include_str!("../../../../packages/shared/src/banco/migrations/0011_email_html.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 12,
            description: "dias de aula e faltas de cada dia do suap",
            sql: include_str!("../../../../packages/shared/src/banco/migrations/0012_aulas_suap.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 13,
            description: "materiais de aula do suap",
            sql: include_str!("../../../../packages/shared/src/banco/migrations/0013_materiais_suap.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 14,
            description: "caixa de mensagens do suap",
            sql: include_str!("../../../../packages/shared/src/banco/migrations/0014_mensagens_suap.sql"),
            kind: MigrationKind::Up,
        },
    ]
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(BANCO, migrations())
                .build(),
        )
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        // Abrir junto com o Windows (só se o aluno escolher): registra o app na
        // lista "Inicializar" do Windows, a mesma do Gerenciador de Tarefas.
        .plugin(tauri_plugin_autostart::Builder::new().args(["--com-o-windows"]).build())
        .invoke_handler(tauri::generate_handler![
            versao_nucleo,
            abrir_suap,
            entregar_suap,
            suap_sem_sessao,
            progresso_suap,
            entregar_formulario_suap,
            entregar_envio_suap,
            suap_formulario_enviar,
            materiais_suap::suap_baixar_materiais,
            fechar_suap_escondido,
            email::email_conectar,
            email::email_conectado,
            email::email_desconectar,
            email::email_buscar,
            notificacoes::notificar,
            notificacoes::lembretes_agendar,
            moodle::moodle_fechar_escondido,
            moodle::moodle_conectar,
            moodle::moodle_conectado,
            moodle::moodle_chave,
            moodle::moodle_desconectar,
            materiais::materiais_pasta_padrao,
            materiais::materiais_listar,
            materiais::materiais_copiar,
            materiais::materiais_abrir,
            materiais::materiais_baixar_moodle
        ])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o Better Student");
}
