//! Notificações do Windows ("toasts").
//!
//! Dois comandos:
//! - `notificar`: mostra na hora (novidades de uma atualização);
//! - `lembretes_agendar`: entrega ao próprio Windows a lista de lembretes de
//!   prazo. O Windows guarda e mostra cada um na hora certa, MESMO COM O APP
//!   FECHADO; por isso o app não precisa rodar em segundo plano.
//!
//! As notificações saem em nome do app pelo seu "AppUserModelID": o
//! identificador (`io.github.betterstudent.app`), que o instalador registra no
//! atalho do menu Iniciar. No `pnpm dev` não há atalho, então usa o
//! identificador do PowerShell só para dar para testar.

use serde::Deserialize;
use tauri::AppHandle;

/// Um lembrete a agendar, como o TypeScript manda.
#[derive(Deserialize)]
pub struct Lembrete {
    titulo: String,
    texto: String,
    /// Milissegundos desde 1970 (UTC).
    quando: i64,
}

/// Teto de lembretes por vez (o TypeScript já manda só os mais próximos).
const MAXIMO_LEMBRETES: usize = 200;
/// Tamanho máximo dos textos de uma notificação.
const MAXIMO_TEXTO: usize = 300;

#[tauri::command]
pub async fn notificar(app: AppHandle, titulo: String, texto: String) -> Result<(), String> {
    let id = id_do_app(&app);
    tauri::async_runtime::spawn_blocking(move || windows_toast::mostrar(&id, &titulo, &texto))
        .await
        .map_err(|e| e.to_string())?
}

/// Troca TODOS os lembretes agendados pelos da lista (os antigos são
/// cancelados antes): assim prazo mudado, tarefa concluída ou apagada não
/// deixam lembrete velho para trás.
#[tauri::command]
pub async fn lembretes_agendar(app: AppHandle, lembretes: Vec<Lembrete>) -> Result<usize, String> {
    if lembretes.len() > MAXIMO_LEMBRETES {
        return Err("lembretes demais de uma vez".into());
    }
    let id = id_do_app(&app);
    tauri::async_runtime::spawn_blocking(move || windows_toast::agendar(&id, &lembretes))
        .await
        .map_err(|e| e.to_string())?
}

fn id_do_app(app: &AppHandle) -> String {
    if cfg!(debug_assertions) {
        // PowerShell: tem atalho registrado em todo Windows (só para testar no `pnpm dev`).
        "{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe".to_string()
    } else {
        app.config().identifier.clone()
    }
}

/// Texto seguro dentro do XML da notificação.
fn escapar(texto: &str) -> String {
    texto
        .chars()
        .take(MAXIMO_TEXTO)
        .collect::<String>()
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

fn xml_da_notificacao(titulo: &str, texto: &str) -> String {
    format!(
        "<toast><visual><binding template=\"ToastGeneric\"><text>{}</text><text>{}</text></binding></visual></toast>",
        escapar(titulo),
        escapar(texto)
    )
}

#[cfg(windows)]
mod windows_toast {
    use super::{xml_da_notificacao, Lembrete};
    use windows::core::HSTRING;
    use windows::Data::Xml::Dom::XmlDocument;
    use windows::Foundation::DateTime;
    use windows::UI::Notifications::{ScheduledToastNotification, ToastNotification, ToastNotificationManager, ToastNotifier};
    use windows::Win32::System::WinRT::{RoInitialize, RO_INIT_MULTITHREADED};

    /// Diferença entre 1601 (época do Windows) e 1970, em intervalos de 100 ns.
    const EPOCA_WINDOWS: i64 = 116_444_736_000_000_000;

    fn notificador(id: &str) -> Result<ToastNotifier, String> {
        // A thread de trabalho precisa do WinRT ligado (erro = já estava ligado).
        unsafe {
            let _ = RoInitialize(RO_INIT_MULTITHREADED);
        }
        ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(id)).map_err(|e| e.to_string())
    }

    fn documento(titulo: &str, texto: &str) -> Result<XmlDocument, String> {
        let doc = XmlDocument::new().map_err(|e| e.to_string())?;
        doc.LoadXml(&HSTRING::from(xml_da_notificacao(titulo, texto))).map_err(|e| e.to_string())?;
        Ok(doc)
    }

    pub fn mostrar(id: &str, titulo: &str, texto: &str) -> Result<(), String> {
        let toast = ToastNotification::CreateToastNotification(&documento(titulo, texto)?).map_err(|e| e.to_string())?;
        notificador(id)?.Show(&toast).map_err(|e| e.to_string())
    }

    pub fn agendar(id: &str, lembretes: &[Lembrete]) -> Result<usize, String> {
        let notificador = notificador(id)?;
        let antigos = notificador.GetScheduledToastNotifications().map_err(|e| e.to_string())?;
        for antigo in &antigos {
            let _ = notificador.RemoveFromSchedule(&antigo);
        }
        let agora_ms = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis() as i64)
            .unwrap_or(0);
        let mut agendados = 0;
        for l in lembretes.iter().filter(|l| l.quando > agora_ms + 5_000) {
            let quando = DateTime { UniversalTime: l.quando * 10_000 + EPOCA_WINDOWS };
            let agendado = ScheduledToastNotification::CreateScheduledToastNotification(&documento(&l.titulo, &l.texto)?, quando)
                .map_err(|e| e.to_string())?;
            notificador.AddToSchedule(&agendado).map_err(|e| e.to_string())?;
            agendados += 1;
        }
        Ok(agendados)
    }
}

#[cfg(not(windows))]
mod windows_toast {
    use super::Lembrete;
    pub fn mostrar(_id: &str, _titulo: &str, _texto: &str) -> Result<(), String> {
        Err("notificações ainda só no Windows".into())
    }
    pub fn agendar(_id: &str, _lembretes: &[Lembrete]) -> Result<usize, String> {
        Err("notificações ainda só no Windows".into())
    }
}

#[cfg(test)]
mod testes {
    use super::xml_da_notificacao;

    #[test]
    fn texto_do_aluno_nao_quebra_o_xml() {
        let xml = xml_da_notificacao("Prova <P1> & \"lista\"", "amanhã");
        assert!(xml.contains("Prova &lt;P1&gt; &amp; &quot;lista&quot;"));
        assert!(!xml.contains("<P1>"));
    }
}
