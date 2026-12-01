# CLAUDE.md: contexto do projeto Better Student

Este arquivo passa o contexto de uma conversa de planejamento (feita no Claude) para continuar o desenvolvimento no Claude Code. **O plano completo está em [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md). Leia esse arquivo antes de qualquer tarefa grande.**

## Sobre o projeto

**Better Student** é um app de desktop leve para estudantes de graduação. Ele junta agenda de provas e tarefas, grade horária, controle de faltas, notas, materiais por disciplina, e-mail institucional e integração com SUAP e Moodle. Tem um app de celular companheiro que sincroniza com o PC pela rede local; a função de destaque é a **foto do quadro**, que cai automaticamente na pasta da disciplina.

- Autor: Antonio, estudante de Sistemas de Informação no IFSP – Campus Votuporanga.
- Repositório público, **licença MIT**, aberto a contribuições.
- Interface e código de domínio **em português (PT-BR)**, com i18n desde o início.

## Stack (decidida)

| Parte | Tecnologia |
|---|---|
| Desktop | **Tauri 2** (núcleo Rust *fino*) + **React** + **TypeScript** + Vite |
| Celular (fase 3) | React Native + Expo, **Android primeiro** (iOS depois, via GitHub Actions + AltStore/SideStore) |
| Compartilhado | `packages/shared` (tipos, regras acadêmicas, parser, protocolo de sincronização) |
| Banco | SQLite nos dois lados; arquivos ficam no disco, o banco guarda só caminhos |
| IDs | UUID; exclusão lógica (`excluidoEm`) |
| i18n | i18next + react-i18next (`apps/desktop/src/locales/pt-BR.json`) |
| Gerenciador | pnpm workspaces |
| Plataforma inicial | **Windows**, depois Linux, depois macOS |

## Versões

- **1.0.0** (25/11/2026, tag `v1.0.0`): tudo o que está marcado [feito] ou [testar] abaixo. Resumo em [`CHANGELOG.md`](CHANGELOG.md).
- **1.1.0** (26/11/2026, tag `v1.1.0`): primeira versão publicada pelo workflow, com instalador na aba Releases e atualização automática. Resumo em [`CHANGELOG.md`](CHANGELOG.md).
- **1.1.1** (26/11/2026, tag `v1.1.1`): Moodle conecta sozinho pelo SUAP (janela escondida, `moodle.js` clica em "SUAP IFSP"); conectar ou atualizar o Moodle já busca a lista de arquivos.
- **1.1.2** (26/11/2026, tag `v1.1.2`): e-mails em HTML (migration 0011 com `email.corpo_html`; `html_com_imagens` no `email.rs` embute as imagens `cid:`), mostrados num `iframe` com `sandbox="allow-same-origin"` (sem scripts); imagens da internet carregam sempre (escolha do Antonio; CSP `img-src` com `https:`/`http:`); links abrem no navegador (opener liberado para http/https/mailto).
- **1.1.3** (30/11/2026, tag `v1.1.3`): faltas em dias (Aulas Ministradas), relatório de faltas por data, atividade complementar enviada pelo app, Materiais de Aula do SUAP (abas Moodle e SUAP), notificações e lembretes agendados do Windows. Resumo em [`CHANGELOG.md`](CHANGELOG.md).
- **1.2.0** (30/11/2026, tag `v1.2.0`): primeira da série 1.2 (o Antonio decidiu sair da 1.1.x). Horas complementares numa aba só (progresso, quadro por tipo, enviadas e envio), abrir junto com o Windows, lembretes próprios de cada tarefa e aviso quando um download de Materiais falha. Resumo em [`CHANGELOG.md`](CHANGELOG.md).
- **1.2.1** (30/11/2026, tag `v1.2.1`): Configurações em abas no topo; Notas como boletim em tabela, com "Detalhes" numa janela (como a nota é calculada, Moodle, próximas avaliações); critérios de avaliação buscados no Plano de Aulas em toda atualização. Resumo em [`CHANGELOG.md`](CHANGELOG.md).
- **Próxima:** 1.2.2, e assim por diante. O Antonio decide quando sair da série 1.2.x.
- A versão fica em quatro lugares, que devem andar juntos: `apps/desktop/package.json`, `packages/shared/package.json`, `apps/desktop/src-tauri/tauri.conf.json` e `apps/desktop/src-tauri/Cargo.toml`.

## Estado atual

- [feito] Estrutura do monorepo criada e com o primeiro commit.
- [feito] Desktop "olá mundo": React com menu lateral (Agenda, Grade, Faltas, Notas, Materiais) e um comando Tauri `versao_nucleo` de exemplo.
- [feito] `packages/shared/src/tipos.ts`: rascunho dos tipos (Semestre, Disciplina, HorarioAula, Tarefa, Subtarefa, RegraLembrete).
- [feito] O app abre no Windows com `pnpm dev`, e o banco é criado em `%APPDATA%\io.github.betterstudent.app\better-student.db` com a migration 0001 aplicada.
- [feito] Modelo de dados do SQLite: migration `packages/shared/src/banco/migrations/0001_inicial.sql`, carregada pelo `tauri-plugin-sql` (o Rust só roda as migrations; as consultas vêm do TypeScript).
- [feito] Regras de média, faltas e situação (com IFA) em `packages/shared/src/regras/`, com testes (`node:test`, sem dependência extra).
- [feito] Camada de acesso: repositórios em `packages/shared/src/banco/` sobre a interface `Banco` (desktop usa `@tauri-apps/plugin-sql`; testes usam `node:sqlite`).
- [feito] Telas de **Grade** (disciplinas + semana) e **Faltas** (aulas de hoje com "Faltei", resumo por disciplina, lançamento manual, histórico). Criação do primeiro semestre.
- [feito] **Importação do boletim do SUAP** (página salva ou colada): leitor em `packages/shared/src/importacao/`, migration 0002 com o "retrato" do SUAP em cada disciplina. As faltas do app e as do SUAP ficam separadas; o limite usa a maior das duas.
- [feito] Primeiro acesso pelo boletim: o semestre é criado a partir do período do boletim, com **datas estimadas** (o SUAP não informa início/fim; migration 0003 marca isso), editáveis em Grade → Editar semestre.
- [feito] **Calendário acadêmico** como pacote de dados (`packages/shared/calendarios/*.json`, nada fixo no código): datas reais do semestre, feriados/recessos (sem aula) e sábados letivos (grade de outro dia). Migration 0004 recria `evento_calendario` com os tipos novos. Tela "Calendário".
- [testar] **Modo automático do SUAP** (precisa testar no Tauri): janela do SUAP dentro do app; o usuário entra na página real (o login tem reCAPTCHA invisível, então o app NÃO guarda senha nem faz login sozinho). O script `src-tauri/src/suap.js` busca `/edu/aluno/<matrícula>/boletins/` e entrega pelo comando `entregar_suap`, o único que a capability `suap.json` libera.
- [feito] App abre maximizado.
- [feito] Calendário dentro da **Agenda** (1.1): um mês por vez com setas (`MiniCalendario` em `telas/Calendario.tsx`), pintado pela legenda; clicar num dia filtra a lista. A aba "Calendário" separada saiu.
- [testar] **E-mail por IMAP** (precisa testar no app): assistente de conexão (abre as páginas da conta Google e testa a senha de app), senha no cofre do Windows (`keyring`), busca incremental só leitura no núcleo Rust (`src-tauri/src/email.rs`: `imap` + `mail-parser`), cópia local na tabela `email` (migration 0005) e classificação nas abas em `shared/email`. No modo navegador, e-mails de exemplo inventados.
- [testar] **Moodle** (precisa testar no app): login pelo SUAP no mesmo fluxo do app oficial (`admin/tool/mobile/launch.php`); a janela intercepta `betterstudent://token=…`, confere o md5 e guarda a chave no cofre (`src-tauri/src/moodle.rs`). A interface chama a API REST direto (o Moodle libera CORS; a CSP libera `https://*.edu.br`). Tela "Moodle" com disciplinas (casadas com as do app pelo código do SUAP ou pelo nome, `shared/moodle/casar.ts`) e próximas atividades.
- [feito] Rust instalado na máquina de desenvolvimento: `cargo check` em `apps/desktop/src-tauri` valida o núcleo.
- [feito] **Agenda:** tarefas com prazo, prioridade, disciplina e subtarefas, agrupadas (atrasadas, hoje, amanhã, 7 dias...). As atividades do Moodle entram sozinhas (migration 0006: `origem`/`origem_id`/`url`; reimportar atualiza, e o que some da linha do tempo antes do prazo é marcado como entregue).
- [feito] **Leitor de frases** (`shared/regras/frase.ts`, sem IA): "prova de POO quinta 19h" → tipo, disciplina (iniciais, código, nome), data e hora; sem hora, usa o horário da aula do dia; sem data, fica sem prazo (não inventa). Campo único no topo da Agenda, com prévia. Tarefas aparecem no Calendário (marca vermelha = prova).
- [testar] **SUAP num clique só** (precisa testar no app): a janela do SUAP traz **boletim + horários + calendário**. Horários vêm da aba "Locais e Horários de Aula" (`/edu/aluno/<m>/locais-aula/`, leitor em `shared/importacao/horariosSuap.ts`): aulas seguidas da mesma disciplina no mesmo dia viram um encontro, com sala e professor da lista de diários. Reimportar substitui os horários das disciplinas do quadro (`importarHorarios`). O calendário vem de `/eventos/calendario_eventos/` → link do calendário acadêmico do período.
- [feito] **Notas** (simplificada na 1.1): mostra só o que o SUAP já tem (etapas, NAF, MFD, situação) e as próximas provas e trabalhos de cada disciplina, vindos da Agenda. **Decisão do Antonio:** o app não prevê média nem recuperação, porque cada professor calcula de um jeito (soma simples, fórmula, média) e pedir o valor de cada prova ao aluno é irreal. As regras `notaDaDisciplina`/`pontosDasAvaliacoes` e a tabela `avaliacao` continuam em `shared`, mas a interface não usa. Em Configurações, das regras só aparece a frequência mínima. O "Detalhar" do SUAP (`/edu/detalhar_matricula_diario_boletim/...`, leitor em `shared/importacao/detalheNotasSuap.ts`) vem no mesmo "Atualizar do SUAP", fica em `disciplina.suap_detalhe` (migration 0007) e aparece ao clicar na nota; a conta só é refeita para soma e média (o SUAP não mostra a fórmula). [testar] As notas do Moodle vêm de `gradereport_user_get_grade_items` (uma chamada por sala, `carregarNotas` em `apps/desktop/src/moodle/api.ts`; leitor `lerNotasMoodle` em `shared/moodle/moodle.ts`), buscadas ao abrir a tela de Notas e casadas com as disciplinas por `casarDisciplinaMoodle`. Não são guardadas no banco. No modo navegador, notas de exemplo (`moodle/exemplos.ts`).
- [feito] **Instituição e Configurações:** perfis em `packages/shared/instituicoes/*.json` (leitor e regras em `shared/instituicao/perfil.ts`; o app junta os arquivos com `import.meta.glob` em `apps/desktop/src/instituicoes.ts`). O IFSP tem os 57 campi do site oficial; SUAP vale para todos, o Moodle é por campus (só Votuporanga confirmado). "Outra instituição" = perfil genérico. Primeiro acesso pergunta faculdade e campus (tela `EscolherInstituicao`) e grava SUAP/Moodle na configuração; o semestre nasce com as regras do perfil. O nome da recuperação (IFA) e o gênero dele vêm do perfil (`textosRecuperacao`). Tela **Configurações**: faculdade/campus, regras do semestre, endereços e contas conectadas, lembretes por tipo de tarefa (`shared/regras/lembretes.ts`, agendados no Windows desde a 1.1.3), tema (claro/escuro/sistema, no localStorage) e pasta de materiais.
- [feito] **Início** (tela padrão ao abrir): o dia de aula que interessa (hoje enquanto houver aula por acontecer; depois da última, o próximo dia letivo, pulando feriado e fim de semana: `proximoDiaDeAulas` em `shared/regras/inicio.ts`), as 2 próximas provas, trabalhos e tarefas (`proximosPrazos`) e no máximo 4 avisos clicáveis (faltas perto do limite, atrasadas, evento do calendário na semana). Pensada para ser lida num relance: nada além disso.
- [testar] **Materiais** (1.1): pastas por disciplina no disco (`pastaDaDisciplina`, `PASTA_SEM_DISCIPLINA` em `shared/materiais/materiais.ts`); o banco não guarda arquivos, a lista vem do disco. Comandos do núcleo em `src-tauri/src/materiais.rs` (`materiais_listar`, `materiais_copiar`, `materiais_abrir`, `materiais_baixar_moodle`), que só aceitam nomes simples e conferem que o caminho fica dentro da pasta de materiais. O download do Moodle é feito no Rust (`ureq` com `native-tls`), com a chave lida do cofre e só para `/webservice/pluginfile.php/` do site conectado. Arquivos do Moodle vêm de `core_course_get_contents` (`lerArquivosMoodle`); "já baixado" = existe arquivo com o mesmo nome na pasta. Arrastar arquivos para a janela copia para a pasta aberta (evento de arrastar do Tauri). Sem seletor de arquivos por enquanto (pediria o plugin de diálogo).
- [testar] **Atualização ao abrir** (1.1, `apps/desktop/src/sincronizacao.tsx`): SUAP, Moodle e e-mail em paralelo, uma vez ao abrir e no botão Atualizar do menu. O SUAP abre a janela ESCONDIDA (`abrir_suap` com `silencioso`), que aproveita os cookies da sessão; se pedir login, o script chama `suap_sem_sessao` e o app mostra "Entrar no SUAP". A gravação sem prévia é `sincronizarSuap` (`shared/importacao/sincronizarSuap.ts`), que recusa boletim de outro período. O Moodle guarda salas, notas e lista de arquivos em `configuracao.cacheMoodle` (`moodle/cache.ts`); Notas e Materiais leem dali.
- [testar] **Novidades e avisos vistos** (1.1): cada fonte registra o que trouxe de novo na tabela `novidade` (migration 0009, `banco/novidades.ts`); a primeira busca de cada fonte não gera novidade. A caixa "Enquanto você estava fora" (`telas/Novidades.tsx`) abre junto com o app, sempre. Avisos (`shared/regras/avisos.ts`) têm `chave` e `nivel`; o check grava o nível em `configuracao.avisosDispensados`, e o aviso volta se o nível subir.
- [testar] **Provas do SUAP na Agenda** (1.1, `shared/importacao/provasSuap.ts`, migration 0008 com `tarefa.suap_chave`/`suap_data`): avaliações com data no "Detalhar" viram tarefas (origem "suap"), no horário da aula do dia; juntam com a anotação do aluno (mesma disciplina, tipo e dia); data mudada no SUAP muda o prazo (só quando o SUAP muda, para não desfazer ajuste do aluno); sumiu do SUAP, a criada pelo SUAP é apagada e a do aluno só perde a marca. Data passada entra concluída.
- [testar] **Critérios de avaliação** (1.1; fonte corrigida na 1.2.1): ficam no **Plano de Aulas** (`/edu/plano_aulas/<número>/`, link "Visualizar Plano de Aulas" na aba Dados Gerais da Turma Virtual `/edu/sala_virtual/<diário>/`), na seção "Instrumentos e Critérios de Avaliação da Aprendizagem": texto livre do professor com a fórmula da nota. O script da janela do SUAP segue o link e manda SÓ essa seção, em TODA atualização (a Turma Virtual tem a lista de colegas; página inesperada não manda nada, para não apagar o texto). Leitor `lerCriteriosAvaliacao` (`shared/importacao/criteriosSuap.ts`), migration 0010 (`suap_criterios`, `criterios_editados`); na tela de Notas, dentro de "Detalhes", "Como a nota é calculada" junta o critério e as avaliações do "Detalhar", com editar e voltar ao do SUAP.
- [testar] **Busca completa x parcial no SUAP** (1.1): `abrir_suap` recebe `completo`; completa (horários e calendário) só quando `precisaBuscaCompleta` diz que falta algo, ou pelo botão "Buscar tudo do SUAP de novo" em Configurações. Nas outras vezes, só boletim e "Detalhar".
- [testar] **Publicação e atualização automática** (1.1): `.github/workflows/release.yml` roda ao enviar uma tag `v*` (confere a versão nos quatro arquivos, testa, compila com `tauri-action` e publica a Release com o instalador e o `latest.json`). O app, ao abrir, consulta o `latest.json` (`plugins.updater` no `tauri.conf.json`) e, se houver versão nova, atualiza antes de mostrar qualquer tela (`apps/desktop/src/atualizacao.tsx`); sem internet ou com o GitHub lento (8 s), abre normalmente. As atualizações são assinadas: chave pública no `tauri.conf.json` (gerada em 26/11/2026), privada só com o Antonio e nos segredos do GitHub (`TAURI_SIGNING_PRIVATE_KEY` e `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`). Os arquivos de atualização só são gerados no CI (`tauri.release.conf.json`), para o `pnpm build` local não precisar da chave.
- [testar] **Atividade complementar pelo app** (1.1.3, aba SUAP em `telas/Suap.tsx`): `abrir_suap` com `caminho` abre ESCONDIDA a página `/edu/solicitar_atividade_complementar/`; o `suap.js` (modo formulário) lê as opções (tipos, períodos, vinculação; anos pelo mesmo ajax do select2 do SUAP) e entrega por `entregar_formulario_suap`. O aluno preenche TUDO no app (decisão do Antonio: nenhum campo automático; o difícil era achar a página). Ao enviar, `suap_formulario_enviar` passa os dados (JSON, com o anexo em base64, até 5 MB) para a janela, que preenche o formulário do SUAP e clica em Salvar; a página seguinte diz o resultado (`entregar_envio_suap`: erros de cada campo ou sucesso).
- [testar] **Materiais de Aula do SUAP** (1.1.3): `lerMateriaisSuap` (`shared/importacao/materiaisSuap.ts`, aba `?tab=materiais` da Turma Virtual), migration 0013 (`disciplina.suap_materiais`), buscados em toda atualização. O download (`src-tauri/src/materiais_suap.rs`) é feito pelo próprio Rust, como o do Moodle: lê o cookie de sessão do SUAP da webview (`cookies_for_url`, em comando assíncrono, porque no Windows trava na thread principal) e segue os redirecionamentos à mão, para o cookie nunca sair do SUAP (caminho real: `registrar_acesso...` → `/edu/downloadmaterialaula/<id>/` → `/media/private-media/...`). **O SUAP liga a sessão ao navegador:** sem o mesmo User-Agent da webview (`navigator.userAgent`, passado pelo app) ele manda para o login mesmo com o `sessionid`. Cada download grava `diagnostico-materiais-suap.log` na pasta de dados do app (endereços sem parâmetros e respostas; nunca o cookie); redirecionou para outro site = link ("Abrir no navegador"), resposta HTML = página do SUAP. A pasta e o nome vêm do app; do SUAP só a extensão. (A primeira versão baixava pela janela escondida e não funcionou.) Na tela, abas Moodle e SUAP em "Para baixar".
- [testar] **Faltas por dia** (1.1.3): `lerAulasMinistradas` (`shared/importacao/aulasSuap.ts`), migration 0012 (`disciplina.suap_aulas`), buscadas em TODA atualização (o script manda só a tabela). A tela de Faltas e os avisos usam `diasDeAula`.
- [testar] **Notificações do Windows** (1.1.3): `src-tauri/src/notificacoes.rs` usa o WinRT (crate `windows`) com o AppUserModelID do app (o identificador, registrado pelo instalador no atalho; no `pnpm dev`, o do PowerShell). `notificar` mostra na hora; `lembretes_agendar` troca TODOS os lembretes agendados (`ScheduledToastNotification`) pela lista nova, então tarefa mudada ou apagada não deixa lembrete velho. Regras em `shared/regras/notificacoes.ts` (preferências em `configuracao.notificacoes`, `lembretesParaAgendar`); ponte em `apps/desktop/src/notificacoes.ts`, chamada pela sincronização (novidades) e ao abrir/atualizar/mudar a Agenda (lembretes).
- [testar] **Abrir com o Windows** (1.2.0): `tauri-plugin-autostart` (registra o app na inicialização do Windows, com o argumento `--com-o-windows`). Pergunta uma vez ao abrir (`telas/PerguntaInicioWindows.tsx`, antes da caixa de novidades; `configuracao.inicioComWindowsPerguntado`) e opção em Configurações. Ligado ou não é lido do próprio Windows (`apps/desktop/src/inicioWindows.ts`), não do banco. Cuidado: responder "sim" no `pnpm dev` registra o executável de desenvolvimento.
- [testar] **Horas complementares** (1.2.0, aba "Horas complementares" do menu, `telas/Suap.tsx`): tudo numa aba só. Em toda atualização, o `suap.js` busca `/edu/aluno/<m>/atividades-complementares/` (o que a aba "Atividades Complementares" carrega) e manda SÓ as caixas "Carga Horária", "Quadro Resumo (AACCs)" e "Lançamentos". Leitor `lerAtividadesComplementares` (`shared/importacao/atividadesComplementaresSuap.ts`): C.H. prevista (a meta do curso, 150 h no SI de Votuporanga), cadastrada e cumprida; por tipo, mínimo e máximos e o contabilizado; cada lançamento com período, tipo, horas, data, nome, curricular, situação (deferida, indeferida, aguardando) e motivo. Guardado em `configuracao.atividadesComplementares`; atividade avaliada desde a última busca vira novidade `atividade_complementar` (grupo "notas" das notificações). O formulário de envio só abre quando o aluno clica em "Enviar nova atividade"; depois de enviar, o app atualiza.
- [testar] **Semestres anteriores** (1.2.2): o boletim do SUAP tem o filtro "Selecione o período" (`select[name=ano_periodo]`, valores "2026_1"); o `suap.js` busca cada período que o app ainda não tem inteiro (`/edu/aluno/<m>/boletins/?etapa=&ano_periodo=<p>`, com `HX-Request`) com "Detalhar", critérios, Aulas Ministradas, Materiais e as caixas "Horário de Aula" e "Calendário" dos Dados Gerais de cada Turma Virtual (a aba "Locais e Horários" do aluno só mostra o período atual). O app passa em `abrir_suap` a lista `conhecidos` (semestres com todas as disciplinas em situação final, `semestreEncerrado`); sem a lista (importação pela tela), nenhum anterior é buscado; "Buscar tudo do SUAP de novo" passa a lista vazia. Leitor `lerTurmaSuap` (`shared/importacao/turmaSuap.ts`); gravação `sincronizarAnterior` (`shared/importacao/sincronizarSuap.ts`): acha o semestre do mesmo período ou cria sem marcar como atual (`semestres.criar(..., { marcarAtual: false })`), datas das turmas (sem elas, estimadas), provas NÃO viram tarefas. Interface: `contexto.tsx` guarda `semestreVistoId` (volta ao atual ao abrir o app) e `vistos`; `NoSemestreVisto` envolve Notas, Faltas, Grade e Materiais, e dentro dele `useSemestre` devolve o semestre escolhido, com `historico: true` quando não é o atual (as telas escondem o que é do dia a dia). Caixa em `telas/SeletorSemestre.tsx`, só com mais de um semestre.
- [testar] **I.R.A.** (1.2.2): o `suap.js` busca em toda atualização `/edu/aluno/<m>/dados-academicos/?exibir_frequencia=1` (a opção "Exibir percentual de frequência e I.R.A. nos períodos") e manda SÓ a tabela "Matrículas em Períodos" e o número do I.R.A. geral (a aba tem dados pessoais). Leitor `lerRendimentoSuap` (`shared/importacao/rendimentoSuap.ts`, acha as colunas pelo rótulo), guardado em `configuracao.rendimentoSuap`; na tela de Notas, `ResumoIra` mostra o do semestre escolhido (`iraDoPeriodo`) e o geral. O app não calcula o I.R.A.: a fórmula é da instituição. Falta conferir os rótulos reais das colunas com a opção ligada (a amostra foi salva sem ela).
- [feito] **I.R.A. parcial** (1.2.2): o I.R.A. do SUAP é a média das notas finais PONDERADA pelo número de aulas (conferido em 01/12/2026 com o 2026.1 do Antonio: a ponderada deu exatamente 8,72; a simples, 8,61). Regra em `shared/regras/ira.ts` (`itensDoIra`, `iraPonderado`, nota = `mfd ?? media`); o aluno escolhe as matérias e corrige notas (`configuracao.iraParcial`, por semestre), sem mexer nas notas do SUAP. Aparece em Notas só enquanto o SUAP não mostra o I.R.A. do período (`ResumoIra`, janela `JanelaIra`). Exceção pedida pelo Antonio à regra de não pedir notas ao aluno: aqui é opcional, só para corrigir o que o SUAP ainda não tem.
- [testar] **Notas do Moodle nas avaliações do SUAP** (1.2.2): `casarNotasMoodle` (`shared/moodle/avaliacoes.ts`) casa as notas do Moodle (cache) com as avaliações do "Detalhar" que ainda não têm nota no SUAP. Pistas com pontos: número (`numeroDe`, ignora datas e anos), tipo (`tipoDe`), data da correção até 30 dias depois da avaliação, e pares confirmados (SUAP e Moodle com a mesma nota, aceitando o arredondamento: ensinam o nome e a nota máxima que o professor usa). Alta (>= 7 pontos, sem rival) aparece sozinha; média (>= 4) é sugestão. Escolhas do aluno (confirmar, recusar, escolher à mão) em `configuracao.escolhasNotasMoodle`, por disciplina e id do item do Moodle; vencem as pistas. Com a nota no SUAP, o casamento some. Conferido com os dados reais em 01/12/2026: só a P2 de Software Livre casou ("SEGUNDA ATIVIDADE AVALIATIVA", alta), sem falso positivo nas outras.
- [próximo] **Também na Turma Virtual, ainda não usado:** "Aulas Ministradas" já usada para as faltas por dia (o relatório de faltas por data já aparece na tela de Faltas; falta usar o conteúdo, ex.: "Prova 3", para datas de prova), "Materiais de Aula" (arquivos do professor no SUAP) e "Desenvolvimento das Aulas" (conteúdo de cada semana).
- [próximo] **Candidatos para a 1.1** (a definir com o Antonio): perfis de outras universidades públicas (ex.: UNESP, que também usa Moodle), conferindo regras e endereços em fontes oficiais; notificações agendadas no Windows (questão 6); o "Relatório de Faltas do Período" (feito na 1.1.3, pelas Aulas Ministradas).

## Regras de domínio importantes (padrão IFSP, sempre configuráveis)

- **Semestral.** O foco é o semestre atual; os anteriores ficam como histórico de menor importância.
- **Faltas são mostradas em DIAS de aula** (decisão do Antonio: nada de "pode faltar 6 aulas"). O limite oficial continua em aulas (`totalAulas × 25%`, abaixo de 75% reprova), mas a tela converte em dias com os dados reais das "Aulas Ministradas" da Turma Virtual (`/edu/sala_virtual/<diário>/?tab=aulas`, uma linha por dia, com Nº Aulas e Nº Faltas; linhas `disabled` são dias futuros). Regra `diasDeAula` em `shared/regras/faltas.ts`: aulas por dia = valor mais comum; sem o SUAP, a Grade; sem nada, pede para atualizar (não chuta).
- **Notas:** média ≥ 6 aprova. Média entre 4 e 6 vai para o **IFA** (recuperação); para passar no IFA é preciso tirar **6,0** nele, e a nota final é **a maior entre a nota semestral e a do IFA** (texto padrão dos planos de ensino do IFSP, visto na Turma Virtual em 26/11/2026). Média < 4 reprova direto.
- **Parser de linguagem natural, sem IA:** "prova dia 12" resolve a data e consulta a grade. Uma aula no dia preenche a disciplina e o horário; várias aulas mostram botões de escolha; nenhuma aula mostra um aviso. O que o usuário escreveu sempre vence a dedução.
- **Foto do quadro:** a disciplina é definida pelo horário da foto, com tolerância de 15 min após o fim da aula (desde que a próxima aula não tenha começado). Fora de qualquer janela, a foto vai para `_Sem disciplina`.
- **Notificações:** configuráveis (quantidade, antecedência, intervalo), com padrão por tipo de tarefa. Os lembretes são **agendados no SO**, porque o app **não roda em segundo plano**.
- **Pasta padrão de materiais:** `Documentos\Better Student\Materiais`, trocável pelo usuário.

## Princípios que não podem ser quebrados

1. **Leveza.** Nada pesado carregado por padrão; IA só como download opcional.
2. **Local-first e sem segundo plano.** Sincroniza e busca dados só com o app aberto.
3. **Privacidade.** Senhas e tokens ficam no cofre do SO, nunca no banco nem em logs.
4. **Sem competição entre pessoas.** Nada de rankings; a única comparação é do usuário consigo mesmo.
5. **Nada fixo do IFSP no código.** Regras configuráveis; SUAP e Moodle como adaptadores.
6. **O núcleo Rust fica fino.** Regras de negócio ficam em TypeScript, em `packages/shared`.
7. **A instituição preenche tudo.** No primeiro acesso o app pergunta só a faculdade (IFSP já vem marcado) e o campus; dali saem regras acadêmicas (médias, IFA, frequência), endereço do SUAP, Moodle, calendário e o resto. O aluno **nunca** precisa digitar um valor que a instituição já define (ex.: nota mínima do IFA). Tudo pode ser trocado depois na tela **Configurações**, que também reúne notificações, tema e demais preferências. Toda funcionalidade nova que dependa de um valor institucional deve lê-lo do perfil da instituição, não pedir ao usuário nem fixar no código.

## Como trabalhar com o Antonio

- **Pode editar código diretamente, sem pedir permissão.** Pergunte antes **apenas quando for implementar uma ideia nova** (funcionalidade ou abordagem que ainda não foi combinada).
- Responda em **português**.
- Explique o *porquê* das escolhas técnicas: ele está aprendendo Rust e Tauri neste projeto.
- Commits curtos, no imperativo, em português.
- **Sem emojis** em nenhum lugar: código, textos da interface, documentação, commits e respostas. Para marcar estado, use texto (ex.: `[feito]`, `[testar]`).

## Convenções do banco

- Colunas em `snake_case` no SQLite, `camelCase` nos tipos TS. Datas em TEXT ISO, booleanos em INTEGER 0/1.
- Valores derivados (média, situação, faltas restantes) **não** são guardados; são calculados em `shared/regras`.
- Migration publicada nunca é editada: mudanças viram `0002_...sql` e uma nova entrada em `migrations()` no `lib.rs`.
- Parâmetros SQL sempre com `?` (posicional): funciona no plugin do Tauri, no `node:sqlite` e no sql.js.
- Imports dentro de `packages/shared` usam a extensão `.ts` (permite rodar os testes direto no Node 24). Por isso o `tsconfig` tem `erasableSyntaxOnly`: nada de `enum`, `namespace` ou `constructor(public x)`.

## Amostras reais

- Páginas reais do SUAP (com dados pessoais) ficam em `amostras-privadas/`, que está no `.gitignore`. Nunca copiar valores delas para o código ou testes.
- Os testes usam versões **anônimas** em `packages/shared/src/importacao/fixtures/`. Se a amostra real existir, um teste extra confere que ela ainda é lida.

## Comandos

```bash
pnpm install      # dependências
pnpm dev          # abre o app (Tauri + Vite)
pnpm dev:web      # só a interface no navegador (banco sql.js no localStorage, só em dev)
pnpm typecheck    # checa os tipos de todos os pacotes
pnpm test         # roda os testes (regras e migrations)
pnpm build        # gera o instalador para Windows
```

## Questões em aberto

1. ~~Nota mínima no IFA para aprovação.~~ Resolvido (26/11/2026): 6,0 no IFA; a nota final é a maior entre a semestral e a do IFA (plano de ensino na Turma Virtual).
2. ~~Meta e categorias das horas complementares do curso de SI.~~ Resolvido (30/11/2026): vêm do próprio SUAP (aba "Atividades Complementares": C.H. prevista e o quadro por tipo, com os máximos), sem precisar do PPC.
3. Quais funções ficam fora do app do celular (decidir na fase 3).
4. O que a API do SUAP do IFSP expõe; se o Moodle do campus aceita o app oficial do Moodle.
   - *Moodle (25/11/2026):* `ead.vtp.ifsp.edu.br` ("MOODLE DO IFSP") tem `enablemobilewebservice = 1` e login pelo provedor OAuth "SUAP IFSP": **aceita o fluxo do app oficial**.
   - *Testado em 25/11/2026 (`pnpm testar:suap`):* o login de aluno funciona (`POST /api/v2/autenticacao/token/` devolve `token`, `access` e `refresh`), mas **nenhum endpoint de dados de aluno existe** no SUAP do IFSP: nem os da API v2 clássica (`/api/v2/minhas-informacoes/...`) nem os da API nova (`/api/ensino/...`, usados pela biblioteca suapy). `/api/eu/` responde 500 para aluno. Falta perguntar ao IFSP se há API de aluno.
5. Se o Workspace do IFSP permite OAuth de apps não verificados (Gmail API).
   - *Testado em 25/11/2026 (`pnpm testar:gmail`):* **não permite.** O login com a conta @aluno.ifsp.edu.br dá `Erro 400: access_not_configured` ("o admin da sua instituição precisa analisar o app"), mesmo com o usuário de teste cadastrado. Caminhos: pedir ao IFSP para liberar o app (botão "Solicitar acesso"), ou encaminhar os e-mails institucionais para uma conta pessoal e ler essa conta.
   - *Escolhido: encaminhamento.* O OAuth (projeto em modo de teste, cliente "App para computador", escopo `gmail.readonly`) **funciona com a conta pessoal** (testado em 25/11/2026). O app lê só `deliveredto:<e-mail institucional>`. O encaminhamento automático também funciona.
   - **Melhor caminho, escolhido: IMAP com senha de app** (testado em 25/11/2026 com `pnpm testar:imap`). O IFSP permite: login em `imap.gmail.com:993` com o e-mail institucional e uma senha de app (exige verificação em duas etapas). Lê a conta institucional direto, sem encaminhamento e sem o login semanal do modo de teste do OAuth. A senha de app vai para o cofre do SO. Remetentes vistos: `nao-responda.ifsp.edu.br` (sistemas), `ifsp.edu.br` (servidores/professores), `accounts.google.com` (alertas), `gmail.com`.
6. Se as notificações agendadas do Windows funcionam com o instalador do Tauri. *Implementado na 1.1.3 (toasts agendados pelo WinRT); falta confirmar no app instalado.*
7. O modo de treino de idiomas: em discussão, sem prioridade.

## Roadmap

0. Testes de viabilidade (OAuth Google, Moodle, SUAP, notificação agendada no Windows)
1. **MVP desktop:** agenda + subtarefas, grade, faltas, notas, calendário acadêmico, notificações, parser ← *estamos aqui*
2. Materiais por disciplina, horas complementares, flashcards
3. App Android + sincronização local (QR, nos dois sentidos, foto do quadro)
4. E-mail (classificação, detecção de prazos)
5. SUAP e Moodle
6. IA local opcional (resumo de e-mails)
7. iOS, Linux, macOS, nuvem, comparação entre semestres
