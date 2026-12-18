// Script injetado em TODAS as páginas da janela do SUAP (e só nela).
//
// Ele não lê nem guarda a senha: o login é feito pelo próprio usuário, na
// página real do SUAP (onde o reCAPTCHA funciona normalmente). Depois do
// login, ele busca o boletim, os horários de aula, o calendário acadêmico e o
// "Detalhar" de cada disciplina do mesmo jeito que o site faz ao clicar, e entrega o HTML ao app pelo
// único comando que esta janela pode chamar: `entregar_suap`.
(function () {
  "use strict";
  if (window.top !== window) return; // ignora iframes

  var AVISO_ID = "better-student-aviso";
  // Janela escondida, aberta pelo app para atualizar sozinho (ver `abrir_suap`).
  var SILENCIOSO = window.__BETTER_STUDENT_SILENCIOSO__ === true;
  // Busca completa (horários, calendário, critérios das turmas) ou só o que muda.
  var COMPLETO = window.__BETTER_STUDENT_COMPLETO__ !== false;
  // Aberta escondida num formulário (atividade complementar): lê as opções e envia o que o aluno preencheu no app.
  var FORMULARIO = window.__BETTER_STUDENT_FORMULARIO__ === true;
  // Períodos anteriores ("2026_1") que o app já tem por inteiro. `null` = não
  // buscar semestres anteriores (importação pela tela, com prévia).
  var CONHECIDOS = Array.isArray(window.__BETTER_STUDENT_PERIODOS_CONHECIDOS__)
    ? window.__BETTER_STUDENT_PERIODOS_CONHECIDOS__
    : null;

  /** Na janela escondida, quando não dá para seguir: avisa o app, que fecha a janela. */
  function desistir(motivo) {
    window.__TAURI_INTERNALS__.invoke("suap_sem_sessao", { motivo: String(motivo) }).catch(function () {});
  }

  /** Faixa pequena no topo: para o login e para erros (a página continua usável embaixo). */
  function aviso(texto, tipo) {
    var tela = document.getElementById(CARREGANDO_ID);
    if (tela) tela.remove();
    var caixa = document.getElementById(AVISO_ID);
    if (!caixa) {
      caixa = document.createElement("div");
      caixa.id = AVISO_ID;
      caixa.style.cssText =
        "position:fixed;top:0;left:0;right:0;z-index:2147483647;padding:10px 16px;" +
        "font:14px/1.4 'Segoe UI',system-ui,sans-serif;color:#fff;text-align:center;" +
        "box-shadow:0 2px 8px rgba(0,0,0,.25)";
      document.body.appendChild(caixa);
    }
    caixa.style.background = tipo === "erro" ? "#c92a2a" : tipo === "ok" ? "#2b8a3e" : "#3b5bdb";
    caixa.textContent = "Better Student: " + texto;
  }

  // Tela de carregamento que cobre a página inteira enquanto o app busca os
  // dados. Tudo por estilo no próprio elemento e pela Web Animations API: uma
  // tag <style> poderia ser barrada pela política de segurança (CSP) do SUAP.
  var CARREGANDO_ID = "better-student-carregando";
  var AZUL = "#2563eb";
  var VERDE = "#16a34a";
  var partes = null;
  var passoFeito = 0;
  var totalPassos = 1;

  function elemento(tag, estilo, pai) {
    var novo = document.createElement(tag);
    novo.style.cssText = estilo;
    if (pai) pai.appendChild(novo);
    return novo;
  }

  function telaCarregando() {
    if (partes && document.getElementById(CARREGANDO_ID)) return partes;
    var faixa = document.getElementById(AVISO_ID);
    if (faixa) faixa.remove();
    var escuro = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    var cores = escuro
      ? { fundo: "#09090b", texto: "#fafafa", suave: "#a1a1aa", trilho: "#27272a" }
      : { fundo: "#ffffff", texto: "#09090b", suave: "#71717a", trilho: "#e4e4e7" };
    var tela = elemento(
      "div",
      "position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;" +
        "align-items:center;justify-content:center;gap:16px;padding:24px;box-sizing:border-box;" +
        "background:" + cores.fundo + ";color:" + cores.texto + ";" +
        "font:15px/1.4 'Segoe UI',system-ui,sans-serif;text-align:center",
      document.body
    );
    tela.id = CARREGANDO_ID;
    tela.setAttribute("role", "status");
    tela.setAttribute("aria-live", "polite");
    var roda = elemento(
      "div",
      "width:52px;height:52px;border-radius:50%;box-sizing:border-box;" +
        "border:5px solid " + cores.trilho + ";border-top-color:" + AZUL,
      tela
    );
    var giro = roda.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], {
      duration: 900,
      iterations: Infinity,
    });
    var titulo = elemento("div", "font-size:20px;font-weight:600;margin-top:4px", tela);
    titulo.textContent = "Buscando seus dados do SUAP";
    var passo = elemento("div", "color:" + cores.suave + ";min-height:21px;max-width:520px", tela);
    var linha = elemento("div", "display:flex;align-items:center;gap:12px;width:min(460px,80vw)", tela);
    var trilho = elemento(
      "div",
      "flex:1;height:10px;border-radius:999px;overflow:hidden;background:" + cores.trilho,
      linha
    );
    var barra = elemento(
      "div",
      "height:100%;width:0%;border-radius:999px;background:" + AZUL + ";transition:width .35s ease",
      trilho
    );
    var porcento = elemento(
      "div",
      "min-width:44px;text-align:right;font-weight:600;font-variant-numeric:tabular-nums",
      linha
    );
    porcento.textContent = "0%";
    var nota = elemento("div", "color:" + cores.suave + ";font-size:13px", tela);
    nota.textContent = "Better Student. Não feche esta janela: ela volta sozinha para o app.";
    partes = { tela: tela, roda: roda, giro: giro, titulo: titulo, passo: passo, barra: barra, porcento: porcento, nota: nota };
    return partes;
  }

  function mostrarPorcento(valor) {
    var p = telaCarregando();
    var inteiro = Math.max(0, Math.min(100, Math.round(valor)));
    p.barra.style.width = inteiro + "%";
    p.porcento.textContent = inteiro + "%";
  }

  /** Começa um passo da busca: a barra mostra quantos passos já terminaram. */
  function passo(texto) {
    var p = telaCarregando();
    p.passo.textContent = texto;
    mostrarPorcento((passoFeito / totalPassos) * 100);
    avisarProgresso(texto);
    passoFeito = Math.min(passoFeito + 1, totalPassos);
  }

  /** Troca só o texto do passo atual, sem andar a barra (ex.: cada semestre anterior). */
  function detalhe(texto) {
    telaCarregando().passo.textContent = texto;
    avisarProgresso(texto);
  }

  /**
   * Conta ao app em que passo a busca está (o anel de progresso do menu).
   * Falhar aqui não pode parar a busca.
   */
  function avisarProgresso(texto) {
    try {
      window.__TAURI_INTERNALS__
        .invoke("progresso_suap", { passo: String(texto), porcento: (passoFeito / totalPassos) * 100 })
        .catch(function () {});
    } catch (e) {
      // Sem a ponte do Tauri (página aberta fora do app): só não avisa.
    }
  }

  /** Fim: barra cheia e um sinal de pronto, que fica um instante antes de voltar ao app. */
  function concluido(texto) {
    var p = telaCarregando();
    p.giro.cancel();
    p.roda.style.cssText =
      "width:52px;height:52px;border-radius:50%;display:flex;align-items:center;" +
      "justify-content:center;background:" + VERDE;
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "28");
    svg.setAttribute("height", "28");
    var traco = document.createElementNS("http://www.w3.org/2000/svg", "path");
    traco.setAttribute("d", "M5 12.5l4.5 4.5L19 7.5");
    traco.setAttribute("fill", "none");
    traco.setAttribute("stroke", "#fff");
    traco.setAttribute("stroke-width", "3");
    traco.setAttribute("stroke-linecap", "round");
    traco.setAttribute("stroke-linejoin", "round");
    svg.appendChild(traco);
    p.roda.appendChild(svg);
    p.roda.animate([{ transform: "scale(.6)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], {
      duration: 250,
      easing: "ease-out",
    });
    p.titulo.textContent = "Carregado!";
    p.passo.textContent = texto;
    p.barra.style.background = VERDE;
    mostrarPorcento(100);
    p.nota.textContent = "Voltando para o app…";
  }

  function esperar(ms) {
    return new Promise(function (pronto) {
      setTimeout(pronto, ms);
    });
  }

  function matriculaDaPagina() {
    var links = document.querySelectorAll('a[href*="/edu/aluno/"]');
    for (var i = 0; i < links.length; i++) {
      var achado = /\/edu\/aluno\/([^/?#]+)\//.exec(links[i].getAttribute("href") || "");
      if (achado) return decodeURIComponent(achado[1]);
    }
    return null;
  }

  async function buscarBoletim() {
    if (document.querySelector('input[type="password"]')) {
      // A sessão expirou: o login é sempre feito pelo usuário, na janela visível.
      if (SILENCIOSO) return desistir("login");
      aviso("entre com seu usuário e senha do SUAP. Depois disso, o boletim é buscado sozinho.");
      return;
    }
    var matricula = matriculaDaPagina();
    if (!matricula) {
      if (SILENCIOSO) return desistir("sem_matricula");
      aviso("não encontrei seu cadastro de aluno nesta página. Abra o menu Ensino → Dados do Aluno.", "erro");
      return;
    }
    // Passos que mostram a barra: um por busca que vai acontecer.
    totalPassos = 11 + (COMPLETO ? 1 : 0) + (CONHECIDOS ? 1 : 0);
    passo("Buscando seu boletim…");
    try {
      var html = await boletimComTabela(matricula);
      // Horários e calendário são bônus: se não der para achar, o boletim vai do mesmo jeito.
      var nada = function () {
        return null;
      };
      if (COMPLETO) passo("Buscando seus horários de aula e o calendário acadêmico…");
      var horarios = COMPLETO ? await buscarHorarios(matricula).catch(nada) : null;
      var calendario = COMPLETO ? await buscarCalendario(periodoDoBoletim(html)).catch(nada) : null;
      // O professor pode escrever ou mudar os critérios a qualquer hora: vêm em toda busca.
      passo("Buscando os critérios de avaliação das disciplinas…");
      var turmas = await buscarCriterios(html).catch(function () {
        return [];
      });
      // As faltas de cada dia mudam toda semana: vêm em toda busca.
      passo("Buscando as aulas e faltas de cada dia…");
      var aulas = await buscarAulas(html).catch(function () {
        return [];
      });
      passo("Buscando os materiais de aula…");
      var materiais = await buscarMateriais(html).catch(function () {
        return [];
      });
      passo("Buscando suas atividades complementares…");
      var atividades = await buscarAtividadesComplementares(matricula).catch(nada);
      passo("Buscando o detalhamento das notas…");
      var detalhes = await buscarDetalhes(html).catch(function () {
        return [];
      });
      passo("Buscando seu I.R.A.…");
      var rendimento = await buscarRendimento(matricula).catch(nada);
      passo("Buscando seu perfil…");
      var perfil = await buscarPerfil(matricula).catch(nada);
      passo("Buscando seu estágio…");
      var estagios = await buscarEstagios(matricula).catch(nada);
      passo("Buscando seu histórico e o que falta para a formatura…");
      var formatura = await buscarFormatura(matricula).catch(function () {
        return {};
      });
      passo("Buscando suas mensagens…");
      var mensagens = await buscarMensagens().catch(function () {
        return [];
      });
      var anteriores = [];
      if (CONHECIDOS) {
        passo("Procurando semestres anteriores…");
        anteriores = await buscarAnteriores(matricula, html).catch(function () {
          return [];
        });
      }
      var achados = ["boletim"];
      if (horarios) achados.push("horários");
      if (calendario) achados.push("calendário");
      if (detalhes.length) achados.push("notas detalhadas");
      if (turmas.length) achados.push("critérios de avaliação");
      if (aulas.length) achados.push("faltas por dia");
      if (materiais.length) achados.push("materiais de aula");
      if (atividades) achados.push("atividades complementares");
      if (rendimento) achados.push("I.R.A.");
      if (formatura.historico) achados.push("histórico");
      if (estagios && estagios !== "[]") achados.push("estágio");
      if (mensagens.length) achados.push("mensagens");
      if (anteriores.length) achados.push(anteriores.length === 1 ? "1 semestre anterior" : anteriores.length + " semestres anteriores");
      var lista = achados.join(", ").replace(/, ([^,]*)$/, " e $1");
      concluido(lista.charAt(0).toUpperCase() + lista.slice(1) + " encontrados.");
      // Na janela visível, o "Carregado!" fica um instante antes de ela fechar.
      if (!SILENCIOSO) await esperar(1500);
      await window.__TAURI_INTERNALS__.invoke("entregar_suap", {
        boletim: html,
        horarios: horarios,
        calendario: calendario,
        detalhes: detalhes,
        turmas: turmas,
        aulas: aulas,
        materiais: materiais,
        atividades: atividades,
        anteriores: anteriores,
        rendimento: rendimento,
        perfil: perfil,
        estagios: estagios,
        mensagens: mensagens,
        historico: formatura.historico || null,
        requisitos: formatura.requisitos || null,
        matriz: formatura.matriz || null,
      });
    } catch (erro) {
      var mensagem = erro && erro.message ? erro.message : erro;
      if (SILENCIOSO) return desistir(mensagem);
      // Visível: mostra o erro um instante e devolve ao app, que diz o que
      // houve e oferece tentar de novo (antes a janela ficava parada no erro).
      aviso("não consegui buscar o boletim: " + mensagem + " Voltando ao app…", "erro");
      await esperar(4000);
      desistir(mensagem);
    }
  }

  /**
   * Boletim do período mais novo que tem disciplinas. O SUAP abre no período
   * de referência, e na virada do semestre (rematrícula feita, aulas ainda
   * não começaram) esse período vem sem a tabela: aí tenta os outros do
   * filtro "Selecione o período", do mais novo para o mais velho (até 3).
   */
  async function boletimComTabela(matricula) {
    var base = "/edu/aluno/" + encodeURIComponent(matricula) + "/boletins/";
    var pedir = async function (consulta) {
      var resposta = await fetch(base + consulta, { credentials: "same-origin", headers: { "HX-Request": "true" } });
      return { status: resposta.status, ok: resposta.ok, html: await resposta.text() };
    };
    var primeira = await pedir("?tab=boletim");
    if (primeira.ok && primeira.html.indexOf("tabela_boletim") >= 0) return primeira.html;
    var pagina = new DOMParser().parseFromString(primeira.html, "text/html");
    var periodos = [];
    pagina.querySelectorAll('select[name="ano_periodo"] option').forEach(function (opcao) {
      if (/^\d{4}_\d$/.test(opcao.value) && periodos.indexOf(opcao.value) < 0) periodos.push(opcao.value);
    });
    periodos.sort().reverse();
    for (var i = 0; i < periodos.length && i < 3; i++) {
      var outra = await pedir("?etapa=&ano_periodo=" + periodos[i]).catch(function () {
        return null;
      });
      if (outra && outra.ok && outra.html.indexOf("tabela_boletim") >= 0) return outra.html;
    }
    // O que a página diz (ex.: "Nenhum diário"), para o erro explicar algo.
    var recado = pagina.querySelector(".msg, .alert, .errornote");
    var texto = recado ? (recado.textContent || "").replace(/\s+/g, " ").trim().slice(0, 140) : "";
    throw new Error(
      "o SUAP não devolveu o boletim (HTTP " + primeira.status + (periodos.length ? ", períodos " + periodos.join(" ") : ", sem lista de períodos") + (texto ? ': "' + texto + '"' : "") + ")",
    );
  }

  /**
   * Aba "Locais e Horários de Aula", buscada como o site faz ao clicar nela
   * (o quadro de horários por turno e a lista de diários com as salas).
   */
  async function buscarHorarios(matricula) {
    var resposta = await fetch("/edu/aluno/" + encodeURIComponent(matricula) + "/locais-aula/", {
      credentials: "same-origin",
      headers: { "HX-Request": "true" },
    });
    var html = await resposta.text();
    return resposta.ok && /data-hint|Segunda/.test(html) ? html : null;
  }

  /**
   * O "Detalhar" de cada disciplina do boletim (as avaliações de cada etapa).
   * O número do diário, na primeira coluna da linha, diz de qual disciplina é.
   */
  async function buscarDetalhes(htmlBoletim) {
    var pagina = new DOMParser().parseFromString(htmlBoletim, "text/html");
    var pedidos = [];
    pagina.querySelectorAll('a[href*="/edu/detalhar_matricula_diario_boletim/"]').forEach(function (link) {
      var linha = link.closest("tr");
      var diario = linha && linha.cells[0] ? linha.cells[0].textContent.trim() : "";
      if (/^\d+$/.test(diario) && pedidos.length < 40) {
        pedidos.push({ diario: diario, caminho: new URL(link.getAttribute("href"), location.origin).pathname });
      }
    });
    return emParalelo(pedidos, async function (pedido) {
      var resposta = await fetch(pedido.caminho, { credentials: "same-origin" });
      var html = await resposta.text();
      return resposta.ok && html.indexOf("Detalhamento das Notas") >= 0 ? { diario: pedido.diario, html: html } : null;
    });
  }

  /**
   * Os critérios de avaliação de cada disciplina: a seção "Instrumentos e
   * Critérios de Avaliação da Aprendizagem" do Plano de Aulas. O Plano de
   * Aulas é outra página (/edu/plano_aulas/<número>/), aberta pelo link
   * "Visualizar Plano de Aulas" da Turma Virtual; a Turma Virtual só tem o
   * link. Só a seção sai daqui (a Turma Virtual tem a lista de colegas).
   *
   * Turma Virtual sem Plano de Aulas, ou plano sem a seção = o professor não
   * preencheu: vai vazia. Página que não é a esperada (login, erro) não manda
   * nada, para não apagar o texto que o app já tinha.
   */
  async function buscarCriterios(htmlBoletim) {
    return emParalelo(diariosDoBoletim(htmlBoletim), async function (diario) {
      var turma = await turmaVirtual(diario);
      if (!turma) return null;
      // Versões antigas do SUAP mostravam a seção na própria Turma Virtual.
      var secao = secaoDeCriterios(turma);
      if (secao) return { diario: diario, html: secao };
      var link = turma.querySelector('a[href*="/edu/plano_aulas/"]');
      var plano = link && /\/edu\/plano_aulas\/(\d+)\//.exec(link.getAttribute("href") || "");
      if (!plano) return { diario: diario, html: "" };
      var respostaPlano = await fetch("/edu/plano_aulas/" + plano[1] + "/", { credentials: "same-origin" });
      if (!respostaPlano.ok) return null;
      var doc = new DOMParser().parseFromString(await respostaPlano.text(), "text/html");
      var titulo = doc.querySelector(".title-container h2, h2");
      if (!titulo || !/Plano de Aulas/i.test(titulo.textContent || "")) return null;
      return { diario: diario, html: secaoDeCriterios(doc) };
    });
  }

  /**
   * Aba "Dados Gerais" da Turma Virtual, já lida. Guardada durante a busca:
   * os critérios e os dados dos semestres anteriores usam a mesma página.
   * `null` = não veio a página esperada (login, erro).
   */
  var turmasVirtuais = {};
  function turmaVirtual(diario) {
    if (!turmasVirtuais[diario]) {
      turmasVirtuais[diario] = (async function () {
        var resposta = await fetch("/edu/sala_virtual/" + diario + "/?tab=dados_gerais", { credentials: "same-origin" });
        if (!resposta.ok) return null;
        var doc = new DOMParser().parseFromString(await resposta.text(), "text/html");
        return doc.querySelector('[data-tab="dados_gerais"]') ? doc : null;
      })();
    }
    return turmasVirtuais[diario];
  }

  /**
   * I.R.A.: aba "Dados Acadêmicos" com a opção "Exibir percentual de
   * frequência e I.R.A. nos períodos" ligada. Vão só a tabela de períodos e
   * o I.R.A. geral; o resto da aba tem dados pessoais.
   */
  async function buscarRendimento(matricula) {
    var resposta = await fetch(
      "/edu/aluno/" + encodeURIComponent(matricula) + "/dados-academicos/?exibir_frequencia=1",
      { credentials: "same-origin", headers: { "HX-Request": "true" } },
    );
    if (!resposta.ok) return null;
    var doc = new DOMParser().parseFromString(await resposta.text(), "text/html");
    var partes = [];
    var celulaIra = Array.prototype.find.call(doc.querySelectorAll("td"), function (celula) {
      return /^\s*I\.?\s*R\.?\s*A\.?\s*$/i.test(celula.textContent || "") && celula.nextElementSibling;
    });
    if (celulaIra) {
      // Só o número (ex.: "8,72"), nada de HTML da página.
      var valor = (celulaIra.nextElementSibling.textContent || "").replace(/[^\d,.-]/g, "");
      partes.push("<table><tr><td>I.R.A.</td><td>" + valor + "</td></tr></table>");
    }
    var periodos = Array.prototype.find.call(doc.querySelectorAll("table"), function (tabela) {
      var cabecalho = tabela.querySelector("thead");
      return cabecalho && /Ano\s*\/\s*Per[ií]odo\s+Letivo/i.test(cabecalho.textContent || "");
    });
    if (periodos) partes.push(periodos.outerHTML);
    return partes.length ? partes.join("") : null;
  }

  /**
   * Perfil do aluno: dos quadros "Dados Gerais" (página do aluno) e "Dados
   * Acadêmicos" (aba de mesmo nome), só os campos desta lista. A página tem
   * CPF, foto, escola de origem e classificação no concurso, que não saem
   * daqui: o que vai é uma tabela nova, montada só com texto.
   */
  var CAMPOS_PERFIL = [
    "Nome",
    "Situação",
    "Matrícula",
    "Ingresso",
    "Período Referência",
    "Período de Referência",
    "Curso",
    "Qtd. Períodos",
    "Turno",
    "Forma de Ingresso",
    "Prev. Conclusão",
  ];

  async function buscarPerfil(matricula) {
    var base = "/edu/aluno/" + encodeURIComponent(matricula);
    var pares = [];
    var vistos = {};
    var ler = function (html) {
      var doc = new DOMParser().parseFromString(html, "text/html");
      Array.prototype.forEach.call(doc.querySelectorAll("table.info td"), function (celula) {
        var rotulo = (celula.textContent || "").replace(/\s+/g, " ").trim();
        var valor = celula.nextElementSibling;
        if (CAMPOS_PERFIL.indexOf(rotulo) < 0 || !valor || vistos[rotulo]) return;
        vistos[rotulo] = true;
        pares.push([rotulo, (valor.textContent || "").replace(/\s+/g, " ").trim()]);
      });
    };
    var pedir = async function (caminho, cabecalhos) {
      var resposta = await fetch(caminho, { credentials: "same-origin", headers: cabecalhos || {} });
      if (resposta.ok) ler(await resposta.text());
    };
    // Uma página que falhar não segura a outra.
    var ignorar = function () {};
    await pedir(base + "/").catch(ignorar);
    await pedir(base + "/dados-academicos/", { "HX-Request": "true" }).catch(ignorar);
    if (!pares.length) return null;
    var tabela = document.createElement("table");
    tabela.className = "info";
    pares.forEach(function (par) {
      var linha = tabela.insertRow();
      linha.insertCell().textContent = par[0];
      linha.insertCell().textContent = par[1];
    });
    return tabela.outerHTML;
  }

  // ---------- Peças genéricas de uma página do SUAP ----------
  // Páginas cujo conteúdo muda de caso para caso (as sub-abas do estágio)
  // viram peças simples: campos (rótulo e valor), tabelas, avisos, listas,
  // textos e ações. O app desenha as peças; não precisa conhecer a página.

  function textoLimpo(el) {
    return (el.textContent || "").replace(/\s+/g, " ").trim();
  }

  function nivelSuap(el) {
    var c = " " + (el.className || "") + " ";
    if (/success|sucesso|deferid/i.test(c)) return "ok";
    if (/error|danger|erro/i.test(c)) return "perigo";
    if (/alert|warning|pendente/i.test(c)) return "atencao";
    return "info";
  }

  /** Caminho no SUAP de um link (só do próprio site; "#" e javascript: ficam de fora). */
  function caminhoDoLink(a) {
    var href = a.getAttribute("href") || "";
    if (!href || /#$/.test(href) || /^javascript:/i.test(href)) return null;
    try {
      var url = new URL(href, location.href);
      return url.origin === location.origin ? url.pathname + url.search : null;
    } catch (e) {
      return null;
    }
  }

  /** Texto de um elemento, com o primeiro link e os selos ("status") à parte. */
  function trechoDe(el) {
    var copia = el.cloneNode(true);
    var etiquetas = [];
    copia.querySelectorAll(".status").forEach(function (s) {
      var t = textoLimpo(s);
      if (t) etiquetas.push({ texto: t, nivel: nivelSuap(s) });
      s.remove();
    });
    var trecho = { texto: textoLimpo(copia) };
    var link = el.matches && el.matches("a[href]") ? el : el.querySelector("a[href]");
    var caminho = link ? caminhoDoLink(link) : null;
    if (caminho) trecho.caminho = caminho;
    if (etiquetas.length) trecho.etiquetas = etiquetas;
    return trecho;
  }

  /** Valor de um campo: um trecho, ou um por item quando o valor é uma lista. */
  function valorDe(celula) {
    var itens = celula.querySelectorAll("li");
    if (itens.length) return Array.prototype.map.call(itens, trechoDe);
    return [trechoDe(celula)];
  }

  /** Tabela "info" do SUAP: rótulo e valor lado a lado, várias duplas por linha. */
  function camposDaTabela(tabela) {
    var campos = [];
    tabela.querySelectorAll(":scope > tbody > tr, :scope > tr").forEach(function (linha) {
      var celulas = linha.querySelectorAll(":scope > td, :scope > th");
      for (var i = 0; i + 1 < celulas.length; i += 2) {
        var rotulo = textoLimpo(celulas[i]);
        if (rotulo) campos.push({ rotulo: rotulo, valor: valorDe(celulas[i + 1]) });
      }
    });
    return campos;
  }

  function tabelaComum(tabela) {
    var cabecalho = tabela.querySelector("thead tr") || tabela.querySelector("tr");
    var colunas = cabecalho ? Array.prototype.map.call(cabecalho.querySelectorAll("th"), textoLimpo) : [];
    var linhas = [];
    tabela.querySelectorAll("tr").forEach(function (linha) {
      if (linha === cabecalho && colunas.length) return;
      var celulas = linha.querySelectorAll(":scope > td");
      if (celulas.length) linhas.push(Array.prototype.map.call(celulas, trechoDe));
    });
    return { tipo: "tabela", colunas: colunas, linhas: linhas };
  }

  /** As peças de um trecho da página, na ordem em que aparecem. */
  function pecasDe(raiz) {
    var pecas = [];
    var SELETOR = "table, ul, ol, dl, p, .msg";
    raiz.querySelectorAll(SELETOR).forEach(function (el) {
      // Só o de fora: uma lista dentro de uma tabela já vai com a tabela.
      var pai = el.parentElement && el.parentElement.closest(SELETOR);
      if (pai && raiz.contains(pai)) return;
      if (el.closest(".tabs, .action-links")) return;
      if (el.matches("ul.action-bar")) {
        var acoes = [];
        el.querySelectorAll("a[href]").forEach(function (a) {
          var caminho = caminhoDoLink(a);
          if (caminho && textoLimpo(a)) acoes.push({ texto: textoLimpo(a), caminho: caminho });
        });
        if (acoes.length) pecas.push({ tipo: "acoes", acoes: acoes });
      } else if (el.matches(".msg")) {
        if (textoLimpo(el)) pecas.push({ tipo: "aviso", texto: textoLimpo(el), nivel: nivelSuap(el) });
      } else if (el.matches("table.info")) {
        pecas.push({ tipo: "campos", campos: camposDaTabela(el) });
      } else if (el.matches("table")) {
        pecas.push(tabelaComum(el));
      } else if (el.matches("dl")) {
        var campos = [];
        el.querySelectorAll("dt").forEach(function (dt) {
          var dd = dt.nextElementSibling;
          if (dd && dd.matches("dd")) campos.push({ rotulo: textoLimpo(dt), valor: valorDe(dd) });
        });
        if (campos.length) pecas.push({ tipo: "campos", campos: campos });
      } else if (el.matches("ul, ol")) {
        var itens = Array.prototype.map.call(el.querySelectorAll(":scope > li"), trechoDe);
        if (itens.length) pecas.push({ tipo: "lista", itens: itens });
      } else if (textoLimpo(el)) {
        pecas.push({ tipo: "texto", texto: textoLimpo(el) });
      }
    });
    return pecas;
  }

  /** Caixas (".box" com o título no h3); sem caixa, o trecho inteiro vira uma só. */
  function caixasDe(raiz) {
    var caixas = [];
    raiz.querySelectorAll(".box").forEach(function (caixa) {
      if (caixa.parentElement && caixa.parentElement.closest(".box")) return;
      var titulo = caixa.querySelector(":scope > h3, :scope > h4");
      caixas.push({ titulo: titulo ? textoLimpo(titulo) : null, pecas: pecasDe(caixa) });
    });
    if (caixas.length === 0) {
      var pecas = pecasDe(raiz);
      if (pecas.length) caixas.push({ titulo: null, pecas: pecas });
    }
    return caixas;
  }

  /**
   * Estágios ("Prática Profissional"). A aba "Estágios e Afins" da página do
   * aluno tem o link de cada um. De cada estágio vão o cabeçalho e TODAS as
   * sub-abas (o SUAP monta cada uma só quando se pede `?tab=<nome>`), já em
   * peças. `null` = não deu para saber (fica o que o app já tinha); "[]" = o
   * SUAP não mostra nenhum estágio.
   */
  async function buscarEstagios(matricula) {
    var resposta = await fetch("/edu/aluno/" + encodeURIComponent(matricula) + "/estagios/", {
      credentials: "same-origin",
      headers: { "HX-Request": "true" },
    });
    if (!resposta.ok) return null;
    var doc = new DOMParser().parseFromString(await resposta.text(), "text/html");
    var ids = [];
    doc.querySelectorAll('a[href*="/estagios/pratica_profissional/"]').forEach(function (a) {
      var achado = /\/estagios\/pratica_profissional\/(\d+)\//.exec(a.getAttribute("href") || "");
      if (achado && ids.indexOf(achado[1]) < 0 && ids.length < 5) ids.push(achado[1]);
    });
    var estagios = [];
    for (var i = 0; i < ids.length; i++) {
      var estagio = await lerEstagio(ids[i]).catch(function () {
        return null;
      });
      if (estagio) estagios.push(estagio);
    }
    // Havia estágio mas nenhum deu para ler: melhor não apagar o que o app tem.
    if (ids.length && !estagios.length) return null;
    return JSON.stringify(estagios);
  }

  async function lerEstagio(id) {
    var base = "/estagios/pratica_profissional/" + id + "/";
    var pagina = async function (consulta) {
      var resposta = await fetch(base + consulta, { credentials: "same-origin" });
      if (!resposta.ok) throw new Error("HTTP " + resposta.status);
      return new DOMParser().parseFromString(await resposta.text(), "text/html");
    };
    var doc = await pagina("");
    var conteudo = doc.querySelector("#content") || doc.body;
    var titulo = conteudo.querySelector("h2");
    var cabecalho = conteudo.querySelector(":scope > table.info");
    var estagio = {
      id: id,
      titulo: titulo ? textoLimpo(titulo) : "Estágio",
      cabecalho: cabecalho ? camposDaTabela(cabecalho) : [],
      abas: [],
    };
    // A fileira de abas (`ul.tabs`) é montada pelo JavaScript do SUAP a partir
    // dos contêineres `.tab-container[data-tab][data-title]`; no HTML que o
    // fetch traz só existem os contêineres. A `ul.tabs` fica como reserva.
    var abas = [];
    var juntar = function (chave, titulo) {
      if (!chave || !titulo) return;
      if (abas.some(function (a) { return a.chave === chave; })) return;
      abas.push({ chave: chave, titulo: titulo });
    };
    doc.querySelectorAll(".tab-container[data-tab]").forEach(function (c) {
      juntar(c.getAttribute("data-tab"), (c.getAttribute("data-title") || "").replace(/\s+/g, " ").trim());
    });
    doc.querySelectorAll(".tabs a[data-tab]").forEach(function (a) {
      juntar(a.getAttribute("data-tab"), textoLimpo(a));
    });
    for (var i = 0; i < abas.length && i < 15; i++) {
      var aba = abas[i];
      var seletor = '.tab-container[data-tab="' + aba.chave + '"]';
      var caixa = doc.querySelector(seletor);
      if (!caixa || !textoLimpo(caixa)) {
        var daAba = await pagina("?tab=" + encodeURIComponent(aba.chave)).catch(function () {
          return null;
        });
        caixa = daAba && daAba.querySelector(seletor);
      }
      estagio.abas.push({ chave: aba.chave, titulo: aba.titulo, caixas: caixa ? caixasDe(caixa) : [] });
    }
    return estagio;
  }

  /**
   * Caminho até a formatura. Da aba "Histórico", só as caixas "Componentes..."
   * (as matérias, com nota e situação); da aba "Requisitos de Conclusão", só a
   * tabela do progresso; e, na busca completa, o JSON da Matriz Curricular
   * (o link fica no menu Documentos da página do aluno), que quase não muda.
   */
  async function buscarFormatura(matricula) {
    var base = "/edu/aluno/" + encodeURIComponent(matricula);
    var pedir = async function (caminho) {
      var resposta = await fetch(caminho, { credentials: "same-origin", headers: { "HX-Request": "true" } });
      return resposta.ok ? await resposta.text() : null;
    };
    var caixas = function (html, padrao) {
      if (!html) return null;
      var doc = new DOMParser().parseFromString(html, "text/html");
      var partes = [];
      doc.querySelectorAll("h3").forEach(function (h) {
        if (padrao.test(h.textContent || "")) {
          var caixa = h.closest(".box") || h.parentElement;
          if (caixa) partes.push(caixa.outerHTML);
        }
      });
      return partes.length ? partes.join("\n") : null;
    };
    var resultado = {
      historico: caixas(await pedir(base + "/historico/"), /^\s*Componentes\b/i),
      requisitos: caixas(await pedir(base + "/requisitos-conclusao/"), /Progresso no Curso|Requisitos/i),
    };
    if (COMPLETO) resultado.matriz = await buscarMatriz(base).catch(function () {
      return null;
    });
    return resultado;
  }

  /** O JSON que a página da Matriz Curricular passa ao desenho (nada mais da página). */
  async function buscarMatriz(base) {
    var resposta = await fetch(base + "/", { credentials: "same-origin" });
    if (!resposta.ok) return null;
    var doc = new DOMParser().parseFromString(await resposta.text(), "text/html");
    var link = doc.querySelector('a[href*="/edu/grade_curricular/"]');
    if (!link) return null;
    var pagina = await fetch(link.getAttribute("href"), { credentials: "same-origin" });
    if (!pagina.ok) return null;
    var html = await pagina.text();
    var marca = "draw_rectangle('";
    var inicio = html.indexOf(marca);
    if (inicio < 0) return null;
    inicio += marca.length;
    var fim = html.indexOf("}'", inicio);
    if (fim < 0) return null;
    var json = html.slice(inicio, fim + 1);
    try {
      JSON.parse(json);
    } catch (e) {
      return null;
    }
    return json;
  }

  /**
   * Caixa de mensagens: só as listas "Não Lidas" e "Todas" de cada página. A
   * página de uma mensagem nunca é aberta aqui, para não marcá-la como lida.
   */
  async function buscarMensagens() {
    var paginas = [];
    var total = { nao_lidas: 1, todas: 1 };
    for (var n = 1; n <= Math.min(10, Math.max(total.nao_lidas, total.todas)); n++) {
      var busca = Object.keys(total)
        .map(function (aba) {
          // Aba com menos páginas fica na última dela: página que não existe pode dar erro.
          return aba + "_page=" + Math.min(n, total[aba]);
        })
        .join("&");
      var resposta = await fetch("/-/comunicacao/comunicador/mensagens-recebidas/" + (n > 1 ? "?" + busca : ""), {
        credentials: "same-origin",
      });
      if (!resposta.ok) break;
      var texto = await resposta.text();
      if (n === 1) {
        Object.keys(total).forEach(function (aba) {
          (texto.match(new RegExp("\\b" + aba + "_page=\\d+", "g")) || []).forEach(function (link) {
            total[aba] = Math.max(total[aba], Number(link.split("=")[1]));
          });
        });
      }
      var doc = new DOMParser().parseFromString(texto, "text/html");
      var listas = "";
      doc.querySelectorAll(".tab-container[data-title]").forEach(function (lista) {
        if (/^(Não Lidas|Todas)$/.test(lista.getAttribute("data-title").trim())) listas += lista.outerHTML;
      });
      if (!listas) break;
      paginas.push(listas);
    }
    return paginas;
  }

  /**
   * Semestres anteriores. O boletim tem o filtro "Selecione o período"; cada
   * período que o app ainda não tem por inteiro é buscado como o site faz ao
   * trocar a opção. Um período por vez, porque cada um são várias páginas.
   */
  async function buscarAnteriores(matricula, htmlAtual) {
    var atual = periodoDoBoletim(htmlAtual);
    var codigoAtual = atual ? atual.ano + "_" + atual.periodo : "";
    var pagina = new DOMParser().parseFromString(htmlAtual, "text/html");
    var periodos = [];
    pagina.querySelectorAll('select[name="ano_periodo"] option').forEach(function (opcao) {
      var codigo = opcao.value;
      if (/^\d{4}_\d$/.test(codigo) && codigo !== codigoAtual && CONHECIDOS.indexOf(codigo) < 0 && periodos.length < 20) {
        periodos.push(codigo);
      }
    });
    var lista = [];
    for (var i = 0; i < periodos.length; i++) {
      detalhe("Buscando o semestre " + periodos[i].replace("_", "/") + " (" + (i + 1) + " de " + periodos.length + ")…");
      var item = await buscarPeriodo(matricula, periodos[i]).catch(function () {
        return null;
      });
      if (item) lista.push(item);
    }
    return lista;
  }

  /** Boletim de um período anterior e o que vem de cada disciplina dele. */
  async function buscarPeriodo(matricula, codigo) {
    var resposta = await fetch(
      "/edu/aluno/" + encodeURIComponent(matricula) + "/boletins/?etapa=&ano_periodo=" + codigo,
      { credentials: "same-origin", headers: { "HX-Request": "true" } },
    );
    var html = await resposta.text();
    if (!resposta.ok || html.indexOf("tabela_boletim") < 0) return null;
    var periodo = periodoDoBoletim(html);
    if (!periodo || periodo.ano + "_" + periodo.periodo !== codigo) return null;
    var vazio = function () {
      return [];
    };
    return {
      boletim: html,
      detalhes: await buscarDetalhes(html).catch(vazio),
      turmas: await buscarCriterios(html).catch(vazio),
      dados: await buscarDadosGerais(html).catch(vazio),
      aulas: await buscarAulas(html).catch(vazio),
      materiais: await buscarMateriais(html).catch(vazio),
    };
  }

  /**
   * Da aba "Dados Gerais" de cada turma, só as caixas "Horário de Aula" e
   * "Calendário" (horários e datas do período). O resto tem dados de colegas.
   */
  async function buscarDadosGerais(htmlBoletim) {
    return emParalelo(diariosDoBoletim(htmlBoletim), async function (diario) {
      var turma = await turmaVirtual(diario);
      if (!turma) return null;
      var caixas = [];
      turma.querySelectorAll(".box").forEach(function (caixa) {
        var titulo = caixa.querySelector("h3");
        if (titulo && /^\s*(Hor[aá]rio de Aula|Calend[aá]rio)\s*$/i.test(titulo.textContent || "")) {
          caixas.push(caixa.outerHTML);
        }
      });
      return { diario: diario, html: caixas.join("") };
    });
  }

  /** A caixa "Instrumentos e Critérios de Avaliação" da página, ou "". */
  function secaoDeCriterios(doc) {
    var secao = "";
    doc.querySelectorAll("h2, h3, h4, summary, legend").forEach(function (h) {
      if (!secao && /Instrumentos\s+e\s+Crit/i.test(h.textContent || "")) {
        secao = (h.closest(".box, details") || h.parentElement).outerHTML;
      }
    });
    return secao;
  }

  /** Números das Turmas Virtuais (os diários) a partir dos links do boletim. */
  function diariosDoBoletim(htmlBoletim) {
    var pagina = new DOMParser().parseFromString(htmlBoletim, "text/html");
    var vistos = {};
    var lista = [];
    pagina.querySelectorAll('a[href*="/edu/sala_virtual/"]').forEach(function (link) {
      var achado = /\/edu\/sala_virtual\/(\d+)\//.exec(link.getAttribute("href") || "");
      if (achado && !vistos[achado[1]] && lista.length < 40) {
        vistos[achado[1]] = true;
        lista.push(achado[1]);
      }
    });
    return lista;
  }

  /**
   * "Aulas Ministradas" de cada Turma Virtual: um dia de aula por linha, com
   * quantas aulas valeu e quantas o aluno faltou. Só a tabela sai daqui.
   */
  async function buscarAulas(htmlBoletim) {
    return emParalelo(diariosDoBoletim(htmlBoletim), async function (diario) {
      var resposta = await fetch("/edu/sala_virtual/" + diario + "/?tab=aulas", { credentials: "same-origin" });
      if (!resposta.ok) return null;
      var doc = new DOMParser().parseFromString(await resposta.text(), "text/html");
      var tabela = null;
      doc.querySelectorAll("h3").forEach(function (h) {
        if (!tabela && /Aulas\s+Ministradas/i.test(h.textContent || "")) {
          var caixa = h.closest(".box") || h.parentElement;
          tabela = caixa ? caixa.querySelector("table") : null;
        }
      });
      return tabela ? { diario: diario, html: tabela.outerHTML } : null;
    });
  }

  /**
   * "Materiais de Aula" de cada Turma Virtual: só a tabela (descrição, data e
   * o link do SUAP). Os arquivos só são baixados quando o aluno pede.
   */
  async function buscarMateriais(htmlBoletim) {
    return emParalelo(diariosDoBoletim(htmlBoletim), async function (diario) {
      var resposta = await fetch("/edu/sala_virtual/" + diario + "/?tab=materiais", { credentials: "same-origin" });
      if (!resposta.ok) return null;
      var doc = new DOMParser().parseFromString(await resposta.text(), "text/html");
      var tabela = null;
      var achouSecao = false;
      doc.querySelectorAll("h3").forEach(function (h) {
        if (!achouSecao && /Materiais\s+de\s+Aula/i.test(h.textContent || "")) {
          achouSecao = true;
          var caixa = h.closest(".box") || h.parentElement;
          tabela = caixa ? caixa.querySelector("table") : null;
        }
      });
      // Seção sem tabela = o professor não vinculou nada: vai vazia (e não "não buscado").
      return achouSecao ? { diario: diario, html: tabela ? tabela.outerHTML : "" } : null;
    });
  }

  /**
   * Busca as páginas das turmas algumas de cada vez (e não uma por uma): com
   * 6 turmas e 3 abas por turma, em fila a atualização passava de 2 minutos.
   * Mantém a ordem; o que falhou (ou voltou null) fica de fora.
   */
  async function emParalelo(itens, fazer) {
    var LIMITE = 4;
    var resultados = new Array(itens.length);
    var proximo = 0;
    var trabalhador = async function () {
      while (proximo < itens.length) {
        var i = proximo++;
        resultados[i] = await fazer(itens[i]).catch(function () {
          return null;
        });
      }
    };
    var trabalhadores = [];
    for (var k = 0; k < Math.min(LIMITE, itens.length); k++) trabalhadores.push(trabalhador());
    await Promise.all(trabalhadores);
    return resultados.filter(function (r) {
      return r !== null && r !== undefined;
    });
  }

  /**
   * Aba "Atividades Complementares" do aluno, buscada como o site faz ao
   * clicar nela. Vão só as três caixas (carga horária, quadro por tipo e
   * lançamentos); nada do resto da página do aluno.
   */
  async function buscarAtividadesComplementares(matricula) {
    var resposta = await fetch("/edu/aluno/" + encodeURIComponent(matricula) + "/atividades-complementares/", {
      credentials: "same-origin",
      headers: { "HX-Request": "true" },
    });
    if (!resposta.ok) return null;
    var doc = new DOMParser().parseFromString(await resposta.text(), "text/html");
    var partes = [];
    doc.querySelectorAll("h3").forEach(function (h) {
      if (/Carga Hor|Quadro Resumo|Lan[çc]amentos/i.test(h.textContent || "")) {
        var caixa = h.closest(".box") || h.parentElement;
        if (caixa) partes.push(caixa.outerHTML);
      }
    });
    return partes.length ? partes.join("\n") : null;
  }

  /** Período do boletim, ex.: { ano: "2026", periodo: "2" }. */
  function periodoDoBoletim(html) {
    var titulo = /Boletim\s*-\s*(\d{4})\s*\/\s*(\d)/i.exec(html);
    if (titulo) return { ano: titulo[1], periodo: titulo[2] };
    var opcao = /<option\b(?=[^>]*\bselected\b)[^>]*value=["'](\d{4})_(\d)["']/i.exec(html);
    return opcao ? { ano: opcao[1], periodo: opcao[2] } : null;
  }

  /**
   * Faz o mesmo caminho que o aluno: abre o "Calendário de Eventos", procura
   * os links para calendários acadêmicos e fica com o do período do boletim
   * (preferindo o de cursos superiores, se houver mais de um).
   */
  async function buscarCalendario(periodo) {
    if (!periodo) return null;
    var resposta = await fetch("/eventos/calendario_eventos/", { credentials: "same-origin" });
    if (!resposta.ok) return null;
    var pagina = new DOMParser().parseFromString(await resposta.text(), "text/html");
    var marcas = [periodo.ano + "/" + periodo.periodo, periodo.ano + "." + periodo.periodo];
    var melhor = null;
    var melhorNota = 0;
    pagina.querySelectorAll('a[href*="/edu/calendarioacademico/"]').forEach(function (link) {
      // O texto do link e o da linha/item em volta ("[6399] Cursos Superiores - 2026/2 ...").
      var texto = (link.textContent + " " + ((link.closest("tr, li, div") || link).textContent || "")).toLowerCase();
      var nota = 0;
      if (marcas.some(function (m) { return texto.indexOf(m) >= 0; })) nota += 2;
      if (texto.indexOf("superior") >= 0) nota += 1;
      if (nota >= 2 && nota > melhorNota) {
        melhorNota = nota;
        melhor = link.getAttribute("href");
      }
    });
    if (!melhor) return null;
    var calendario = await fetch(new URL(melhor, location.origin).pathname, { credentials: "same-origin" });
    var htmlCalendario = await calendario.text();
    return calendario.ok && htmlCalendario.indexOf("calendario-referencia") >= 0 ? htmlCalendario : null;
  }

  if (FORMULARIO) {
    var invocar = function (comando, args) {
      return window.__TAURI_INTERNALS__.invoke(comando, args);
    };
    var textoDe = function (el) {
      return (el.textContent || "").replace(/\s+/g, " ").trim();
    };

    /** Depois de Salvar, a página recarrega: o SUAP diz se aceitou ou quais campos estão errados. */
    var conferirEnvio = function (form) {
      var erros = [];
      document.querySelectorAll(".errorlist li, .errornote, .msg.alert, .msg.error, p.errornote").forEach(function (el) {
        var t = textoDe(el);
        if (!t) return;
        // Junta o nome do campo ao erro, quando dá: "Carga Horária: Este campo é obrigatório."
        var linha = el.closest(".field-box, .field-box-first, .form-row");
        var rotulo = linha && linha.querySelector("label") ? textoDe(linha.querySelector("label")).replace(/:$/, "") : "";
        erros.push(rotulo && t.indexOf(rotulo) < 0 ? rotulo + ": " + t : t);
      });
      if (erros.length === 0 && form) erros.push("O SUAP não aceitou, mas não disse o motivo. Confira os campos.");
      if (form || erros.length) {
        return invocar("entregar_envio_suap", { ok: false, mensagens: erros });
      }
      var sucesso = [];
      document.querySelectorAll(".msg.success, .messagelist .success, .msg.info").forEach(function (el) {
        if (textoDe(el)) sucesso.push(textoDe(el));
      });
      return invocar("entregar_envio_suap", { ok: true, mensagens: sucesso });
    };

    /** As opções de cada campo, para o app montar o formulário dele (sem preencher nada). */
    var lerFormulario = async function (form) {
      var opcoes = function (seletor) {
        var sel = form.querySelector(seletor);
        return sel
          ? Array.prototype.slice
              .call(sel.options)
              .filter(function (o) { return o.value; })
              .map(function (o) { return { valor: o.value, texto: textoDe(o) }; })
          : [];
      };
      var vinculacoes = Array.prototype.slice.call(form.querySelectorAll('input[name="vinculacao"]')).map(function (r) {
        var rotulo = form.querySelector('label[for="' + r.id + '"]');
        return { valor: r.value, texto: rotulo ? textoDe(rotulo) : r.value };
      });
      // O ano letivo é carregado pelo SUAP só quando se abre a lista (select2 com ajax).
      var anos = [];
      var anosErro = "";
      var sel = form.querySelector('select[name="ano_letivo"]');
      var $ = window.jQuery;
      var esperar = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
      var paraOpcao = function (a) {
        var id = a && (a.id != null ? a.id : a.pk != null ? a.pk : a.value);
        var texto = a && (a.text != null ? a.text : a.label != null ? a.label : a.descricao != null ? a.descricao : a.ano);
        return id != null && texto != null && String(id) !== "" ? { valor: String(id), texto: String(texto) } : null;
      };
      try {
        if (!sel) throw new Error("campo de ano letivo não encontrado");
        if (!$) throw new Error("jQuery do SUAP não carregou");
        // O SUAP liga o select2 depois que a página monta: espera até 5 s por ele.
        var select2 = null;
        for (var t1 = 0; t1 < 25 && !select2; t1++) {
          select2 = $(sel).data("select2");
          if (!select2) await esperar(200);
        }
        if (!select2) throw new Error("a lista de anos do SUAP não ficou pronta");

        // 1) O mesmo pedido que a lista do SUAP faz: POST para /json/comum/ano/
        //    com o "control" da página e o token de segurança (CSRF), página a página.
        var cfg = select2.options.options.ajax;
        var csrf = form.querySelector('input[name="csrfmiddlewaretoken"]');
        var erroPedido = "";
        if (cfg && cfg.url) try {
          for (var pagina = 1; pagina <= 10; pagina++) {
            var params = typeof cfg.data === "function" ? cfg.data({ term: "", page: pagina, _type: "query" }) : {};
            var resposta = await $.ajax({
              url: cfg.url,
              type: cfg.type || "POST",
              data: params,
              dataType: "json",
              headers: csrf ? { "X-CSRFToken": csrf.value } : {},
            });
            var itens = (resposta && (resposta.items || resposta.results)) || [];
            itens.forEach(function (a) {
              var opcao = paraOpcao(a);
              if (opcao && !anos.some(function (x) { return x.valor === opcao.valor; })) anos.push(opcao);
            });
            var total = resposta && typeof resposta.total === "number" ? resposta.total : 0;
            if (itens.length === 0 || pagina * 20 >= total) break;
          }
        } catch (e1) {
          // Erro do jQuery vem como objeto da requisição: guarda o código HTTP para o aviso.
          erroPedido = e1 && e1.status ? "HTTP " + e1.status + " " + (e1.statusText || "") : String(e1 && e1.message ? e1.message : e1);
        }

        // 2) Se não veio, abre a lista (escondida), espera as opções que o SUAP mostra e lê.
        if (anos.length === 0) {
          $(sel).select2("open");
          for (var t2 = 0; t2 < 40 && anos.length === 0; t2++) {
            await esperar(250);
            document.querySelectorAll(".select2-results__option").forEach(function (li) {
              var opcao = paraOpcao($(li).data("data"));
              if (opcao && !anos.some(function (a) { return a.valor === opcao.valor; })) anos.push(opcao);
            });
          }
          $(sel).select2("close");
        }
        if (anos.length === 0) anosErro = "o SUAP não devolveu nenhum ano letivo" + (erroPedido ? " (" + erroPedido + ")" : "");
      } catch (e) {
        anosErro = e && e.message ? e.message : String(e);
      }
      var ajuda = form.querySelector("#id_documento") && form.querySelector("#id_documento").closest(".form-row");
      await invocar("entregar_formulario_suap", {
        dados: {
          anos: anos,
          anosErro: anosErro,
          periodos: opcoes('select[name="periodo_letivo"]'),
          vinculacoes: vinculacoes,
          tipos: opcoes('select[name="tipo"]'),
          ajudaAnexo: ajuda && ajuda.querySelector(".help") ? textoDe(ajuda.querySelector(".help")) : "",
        },
      });
    };

    /** Chamado pelo app (comando suap_formulario_enviar) com o que o aluno preencheu. */
    window.__betterStudentEnviar = function (d) {
      if (d && d.generico) return enviarGenerico(d.valores || {});
      var form = document.getElementById("atividadecomplementar_form");
      if (!form) return invocar("entregar_envio_suap", { ok: false, mensagens: ["O formulário do SUAP não está aberto."] });
      var campo = function (nome) { return form.querySelector('[name="' + nome + '"]'); };
      var por = function (nome, valor) {
        var el = campo(nome);
        if (!el) return;
        el.value = valor;
        el.dispatchEvent(new Event("change", { bubbles: true }));
      };
      // Ano letivo (select2): a opção escolhida entra na lista e fica selecionada.
      var ano = campo("ano_letivo");
      if (ano) {
        ano.innerHTML = "";
        ano.appendChild(new Option(d.anoTexto, d.ano, true, true));
        if (window.jQuery) window.jQuery(ano).trigger("change");
      }
      por("periodo_letivo", d.periodo);
      form.querySelectorAll('input[name="vinculacao"]').forEach(function (r) { r.checked = r.value === d.vinculacao; });
      por("tipo", d.tipo);
      por("descricao", d.atividade);
      por("carga_horaria", d.cargaHoraria);
      por("data_inicio", d.dataInicio);
      por("data_fim", d.dataFim);
      por("informacoes_complementares", d.informacoes || "");
      // O anexo: o arquivo que o aluno escolheu no app.
      var arquivo = campo("documento");
      if (arquivo && d.anexo) {
        var binario = atob(d.anexo.base64);
        var bytes = new Uint8Array(binario.length);
        for (var i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
        var dt = new DataTransfer();
        dt.items.add(new File([bytes], d.anexo.nome, { type: d.anexo.tipo }));
        arquivo.files = dt.files;
      }
      try {
        sessionStorage.setItem("better-student-enviando", "1");
      } catch (e) {}
      var salvar = form.querySelector('input[type="submit"][name="atividadecomplementar_form"]') || form.querySelector('input[type="submit"]');
      if (salvar) salvar.click();
      else form.submit();
    };

    // ---------- Formulário genérico (ex.: "Registrar Relatório" do estágio) ----------
    // O app não conhece os campos: lê cada um daqui (rótulo, tipo, opções,
    // obrigatório, ajuda) e depois preenche pelo `name`.

    /** Páginas de formulário que o app sabe abrir de forma genérica. */
    var GENERICOS = [/^\/estagios\/submeter_relatorio_semestral\/\d+\/$/];

    /**
     * O formulário principal da página: o POST com token, com mais campos. O
     * botão "Sair" do SUAP também é um POST com token (`/accounts/logout/`):
     * ele nunca conta, nem formulário sem nenhum campo para preencher.
     */
    var formularioPrincipal = function () {
      var melhor = null;
      var maior = -1;
      document.querySelectorAll("#content form, form").forEach(function (f) {
        if ((f.getAttribute("method") || "").toLowerCase() !== "post") return;
        if (!f.querySelector('input[name="csrfmiddlewaretoken"]')) return;
        if (/\/logout\//.test(f.getAttribute("action") || "")) return;
        var temCampo = Array.prototype.some.call(f.elements, function (el) {
          return el.name && !/^(hidden|submit|button|reset|image|fieldset)$/.test(el.type);
        });
        if (!temCampo) return;
        if (f.elements.length > maior) {
          melhor = f;
          maior = f.elements.length;
        }
      });
      return melhor;
    };

    /**
     * Por que a página não tem o formulário. Sem login, o SUAP às vezes não
     * manda para a tela de entrar: mostra "Você não tem permissão", sem o
     * usuário no menu. Aí o que falta é entrar, não a permissão.
     */
    var motivoSemFormulario = function () {
      var logado = document.querySelector('#user-tools, form[action*="/logout/"], a[href*="/logout/"]');
      if (!logado) return "login";
      var negada = Array.prototype.some.call(document.querySelectorAll("h1, h2"), function (h) {
        return /n[ãa]o tem permiss[ãa]o/i.test(h.textContent || "");
      });
      return negada ? "sem_permissao" : "sem_formulario";
    };

    var linhaDoCampo = function (el) {
      return el.closest(".form-row, .field-box, .field-box-first, .fieldWrapper, tr, li.field, p");
    };

    var rotuloDoCampo = function (el, form) {
      var rotulo = null;
      if (el.id) rotulo = form.querySelector('label[for="' + CSS.escape(el.id) + '"]');
      var linha = linhaDoCampo(el);
      // Radio e caixa de marcar: o rótulo da opção não é o do campo; procura o
      // rótulo da linha que não envolve nenhum campo.
      if ((el.type === "radio" || el.type === "checkbox") && linha) {
        var doCampo = Array.prototype.find.call(linha.querySelectorAll("label, th, legend"), function (l) {
          return !l.querySelector("input, select, textarea");
        });
        if (doCampo) rotulo = doCampo;
      }
      if (!rotulo && linha) rotulo = linha.querySelector("label, th");
      return rotulo ? textoDe(rotulo).replace(/\s*\*?\s*:?\s*$/, "").trim() : "";
    };

    var rotuloDaOpcao = function (el, form) {
      var l = (el.id && form.querySelector('label[for="' + CSS.escape(el.id) + '"]')) || el.closest("label");
      return l ? textoDe(l) : el.value;
    };

    var ajudaDoCampo = function (el) {
      var linha = linhaDoCampo(el);
      var ajuda = linha && linha.querySelector(".help, .helptext, .help-text, small");
      return ajuda ? textoDe(ajuda) : null;
    };

    /**
     * O SUAP marca o obrigatório (o "*" vermelho) com a classe `required` na
     * PRÓPRIA caixa do campo, ou no rótulo, com `title="Preenchimento
     * obrigatório"`. O "*" é só CSS: não aparece no texto do rótulo.
     */
    var obrigatorio = function (el) {
      if (el.required || el.getAttribute("aria-required") === "true") return true;
      var linha = linhaDoCampo(el);
      if (!linha) return false;
      if (linha.classList.contains("required")) return true;
      if (linha.querySelector("label.required, .required, [title*='obrigat' i]")) return true;
      var rotulo = linha.querySelector("label, th, legend");
      return !!rotulo && /\*\s*:?\s*$/.test(textoDe(rotulo));
    };

    /** Opção que só diz "escolha" ("-------", ou sem valor): não é uma resposta. */
    var opcaoVazia = function (o) {
      return !o.value || /^[-\s]*$/.test(o.textContent || "");
    };

    var lerFormularioGenerico = async function (form) {
      var campos = [];
      var vistos = {};
      form.querySelectorAll("fieldset > legend, h2, h3, h4, input, select, textarea").forEach(function (el) {
        if (/^(LEGEND|H2|H3|H4)$/.test(el.tagName)) {
          var titulo = textoDe(el);
          if (titulo) campos.push({ tipo: "secao", titulo: titulo });
          return;
        }
        var nome = el.getAttribute("name");
        var tipoEl = (el.getAttribute("type") || "").toLowerCase();
        if (!nome || nome === "csrfmiddlewaretoken" || el.disabled) return;
        if (/^(hidden|submit|button|reset|image)$/.test(tipoEl)) return;
        if (vistos[nome]) return;
        vistos[nome] = true;
        var base = {
          nome: nome,
          rotulo: rotuloDoCampo(el, form) || nome,
          obrigatorio: obrigatorio(el),
          ajuda: ajudaDoCampo(el),
          opcoes: [],
          inicial: null,
          aceita: null,
          maximo: null,
        };
        var mesmoNome = form.querySelectorAll('[name="' + CSS.escape(nome) + '"]');
        if (tipoEl === "radio" || (tipoEl === "checkbox" && mesmoNome.length > 1)) {
          base.tipo = tipoEl === "radio" ? "opcoes" : "marcarVarios";
          var marcados = [];
          mesmoNome.forEach(function (r) {
            base.opcoes.push({ valor: r.value, texto: rotuloDaOpcao(r, form) });
            if (r.checked) marcados.push(r.value);
          });
          base.inicial = tipoEl === "radio" ? marcados[0] || null : marcados;
        } else if (tipoEl === "checkbox") {
          base.tipo = "marcar";
          base.rotulo = rotuloDaOpcao(el, form) || base.rotulo;
          base.inicial = el.checked ? "on" : null;
        } else if (el.tagName === "SELECT") {
          base.tipo = el.multiple ? "marcarVarios" : "lista";
          Array.prototype.forEach.call(el.options, function (o) {
            if (!opcaoVazia(o)) base.opcoes.push({ valor: o.value, texto: textoDe(o) });
          });
          base.inicial = el.multiple
            ? Array.prototype.filter.call(el.options, function (o) { return o.selected && o.value; }).map(function (o) { return o.value; })
            : el.selectedIndex >= 0 && !opcaoVazia(el.options[el.selectedIndex]) ? el.value : null;
        } else if (el.tagName === "TEXTAREA") {
          base.tipo = "area";
          base.inicial = el.value || null;
          if (el.maxLength > 0) base.maximo = el.maxLength;
        } else if (tipoEl === "file") {
          base.tipo = "arquivo";
          base.aceita = el.getAttribute("accept");
        } else {
          base.tipo = tipoEl === "number" ? "numero" : tipoEl === "date" || /date|data/i.test(el.className) ? "data" : "texto";
          base.inicial = el.value || null;
          if (el.maxLength > 0) base.maximo = el.maxLength;
        }
        campos.push(base);
      });
      var titulo = document.querySelector("#content h2, h2");
      var avisos = [];
      document.querySelectorAll("#content .msg, #content .errornote").forEach(function (m) {
        if (textoDe(m)) avisos.push(textoDe(m));
      });
      await invocar("entregar_formulario_suap", {
        dados: { generico: true, titulo: titulo ? textoDe(titulo) : "", avisos: avisos, campos: campos },
      });
    };

    var enviarGenerico = function (valores) {
      var form = formularioPrincipal();
      if (!form) return invocar("entregar_envio_suap", { ok: false, mensagens: ["O formulário do SUAP não está aberto."] });
      Object.keys(valores).forEach(function (nome) {
        var valor = valores[nome];
        var els = form.querySelectorAll('[name="' + CSS.escape(nome) + '"]');
        if (!els.length) return;
        var primeiro = els[0];
        var tipoEl = (primeiro.getAttribute("type") || "").toLowerCase();
        if (tipoEl === "radio") {
          els.forEach(function (r) { r.checked = r.value === valor; });
        } else if (tipoEl === "checkbox") {
          els.forEach(function (c) {
            c.checked = Array.isArray(valor) ? valor.indexOf(c.value) >= 0 : valor === true;
          });
        } else if (tipoEl === "file") {
          if (valor && valor.base64) {
            var binario = atob(valor.base64);
            var bytes = new Uint8Array(binario.length);
            for (var i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
            var dt = new DataTransfer();
            dt.items.add(new File([bytes], valor.nome, { type: valor.tipo || "application/octet-stream" }));
            primeiro.files = dt.files;
          }
        } else if (primeiro.tagName === "SELECT" && primeiro.multiple) {
          Array.prototype.forEach.call(primeiro.options, function (o) {
            o.selected = Array.isArray(valor) && valor.indexOf(o.value) >= 0;
          });
        } else if (primeiro.tagName === "SELECT" && !valor) {
          // Sem resposta: volta para a opção vazia do SUAP ("-------"), com o valor que ela tiver.
          var vazia = Array.prototype.findIndex.call(primeiro.options, opcaoVazia);
          if (vazia >= 0) primeiro.selectedIndex = vazia;
        } else {
          var novo = valor == null ? "" : String(valor);
          // Campo de data do próprio navegador: só aceita "2026-12-18".
          if (tipoEl === "date") novo = novo.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, "$3-$2-$1");
          primeiro.value = novo;
          // Editor de texto do SUAP (CKEditor): sem isso, ele trocaria o valor no envio.
          var editor = window.CKEDITOR && primeiro.id && window.CKEDITOR.instances[primeiro.id];
          if (editor) editor.setData(primeiro.value);
        }
        primeiro.dispatchEvent(new Event("change", { bubbles: true }));
      });
      try {
        sessionStorage.setItem("better-student-enviando", "generico");
      } catch (e) {}
      var salvar = form.querySelector('input[type="submit"], button[type="submit"], button:not([type])');
      if (salvar) salvar.click();
      else form.submit();
    };

    /** Depois de salvar: o formulário de volta com erros, ou outra página (aceito). */
    var conferirEnvioGenerico = function () {
      var form = formularioPrincipal();
      var naPagina = form && GENERICOS.some(function (r) { return r.test(location.pathname); });
      var erros = [];
      document.querySelectorAll(".errorlist li, .errornote, .msg.error").forEach(function (el) {
        var t = textoDe(el);
        if (!t) return;
        var linha = el.closest(".form-row, .field-box, .field-box-first");
        var rotulo = linha && linha.querySelector("label") ? textoDe(linha.querySelector("label")).replace(/\s*\*?\s*:?\s*$/, "") : "";
        erros.push(rotulo && t.indexOf(rotulo) < 0 ? rotulo + ": " + t : t);
      });
      if (naPagina || erros.length) {
        if (!erros.length) erros.push("O SUAP não aceitou, mas não disse o motivo. Confira os campos.");
        return invocar("entregar_envio_suap", { ok: false, mensagens: erros });
      }
      var sucesso = [];
      document.querySelectorAll(".msg.success, .messagelist .success, .alert-success").forEach(function (el) {
        if (textoDe(el)) sucesso.push(textoDe(el));
      });
      return invocar("entregar_envio_suap", { ok: true, mensagens: sucesso });
    };

    // Uma mensagem que o aluno abriu no app: vão só as caixas do texto e dos
    // anexos (a outra caixa tem dados do envio, que o app não usa).
    var lerMensagem = async function () {
      var texto = "";
      document.querySelectorAll("#content .box").forEach(function (caixa) {
        var titulo = caixa.querySelector("h3");
        if (!titulo || !/^(Mensagem|Anexos?|Arquivos?)\b/i.test(textoDe(titulo))) return;
        // Links completos: no app não existe "a página atual" do SUAP.
        caixa.querySelectorAll("a[href]").forEach(function (a) {
          a.setAttribute("href", a.href);
        });
        caixa.querySelectorAll("img[src]").forEach(function (img) {
          img.setAttribute("src", img.src);
        });
        texto += caixa.outerHTML;
      });
      if (!texto) return desistir("sem_mensagem");
      await invocar("entregar_formulario_suap", { dados: { mensagem: texto } });
    };

    var iniciar = async function () {
      if (document.querySelector('input[type="password"]')) return desistir("login");
      if (/\/comunicador\/mensagem\/\d+\/$/.test(location.pathname)) return lerMensagem();
      var form = document.getElementById("atividadecomplementar_form");
      var enviando = "";
      try {
        enviando = sessionStorage.getItem("better-student-enviando") || "";
        sessionStorage.removeItem("better-student-enviando");
      } catch (e) {}
      if (enviando === "generico") return conferirEnvioGenerico();
      if (enviando) return conferirEnvio(form);
      if (GENERICOS.some(function (r) { return r.test(location.pathname); })) {
        var generico = formularioPrincipal();
        if (!generico) return desistir(motivoSemFormulario());
        return lerFormularioGenerico(generico);
      }
      if (!form) return desistir("sem_formulario");
      await lerFormulario(form);
    };
    // Depois do "load": os scripts do próprio SUAP (jQuery, select2) já rodaram.
    var aoFalhar = function (erro) {
      desistir("erro: " + (erro && erro.message ? erro.message : erro));
    };
    if (document.readyState === "complete") iniciar().catch(aoFalhar);
    else window.addEventListener("load", function () { iniciar().catch(aoFalhar); });
    return;
  }


  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", buscarBoletim);
  } else {
    buscarBoletim();
  }
})();
