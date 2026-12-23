# Histórico de versões

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/), e as versões seguem o [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [1.3.7] (23/12/2026)

### Novo

- **Aba Estágio:** tudo o que o SUAP mostra do estágio, com as mesmas sub-abas de lá (Dados Gerais, Documentação e Aditivos, Visitas do Orientador, Atividades de Orientação, Relatórios do estagiário e do supervisor, Encerramento), buscado em toda atualização. O relatório do estagiário é preenchido e enviado pelo próprio app: o formulário é lido do SUAP na hora, campo a campo, e os erros que o SUAP apontar aparecem no app. Os campos obrigatórios têm o asterisco vermelho, e as datas ganham as barras sozinhas ao digitar.
- **Modelo do relatório de estágio:** botão para baixar o modelo em Word do site do campus, na aba Estágio e no formulário (por enquanto, Votuporanga).
- **Relatório de estágio pendente em destaque:** quando o SUAP marca o relatório de atividades do estagiário como pendente, aparece o símbolo de atenção na aba Estágio do menu, um aviso no Início e um quadro no topo da aba, com o botão para registrar. Ao passar o cursor, o app explica por que o relatório importa. Quem não tem estágio, ou está com o estágio em dia, não vê nada.
- **Anel de progresso da atualização:** ao lado do botão Atualizar, um anel vai se enchendo enquanto o app busca o SUAP, o Moodle e o e-mail (o SUAP conta passo a passo, mesmo com a janela escondida). Passando o cursor, aparece o passo de cada fonte. Se alguma busca der problema, o anel fica amarelo com o símbolo de atenção dentro.

### Corrigido

- **"O SUAP não devolveu o boletim" na virada do semestre:** quando o período que o SUAP abre vem sem disciplinas, o app tenta os outros períodos do filtro do boletim, do mais novo para o mais velho. Se nenhum servir, o erro diz quais períodos havia e o recado da página.
- **Janela do SUAP parada no erro:** quando a busca falhava na janela à vista, ela ficava aberta com a faixa vermelha e o app esperando para sempre. Agora ela mostra o erro por 4 segundos, fecha sozinha e o app volta para a frente, com o motivo no painel do menu e um "Tentar de novo". Fechar a janela no X antes de terminar também avisa o app, que volta a mostrar "Entrar no SUAP".

## [1.3.6] (11/12/2026)

### Novo

- **Perfil:** seu nome e matrícula no rodapé do menu, com as iniciais (sem a foto do SUAP). Clicando, abre a tela com situação, curso, turno, ingresso, forma de ingresso, faculdade e e-mail institucional, e o andamento no curso: semestre e período, I.R.A., matérias cumpridas, previsão de formatura, progresso no curso e horas complementares. Vem do SUAP em toda atualização; CPF e outros dados pessoais da página nem são buscados.

### Corrigido

- **Janela pequena:** no Início, a barra de rolagem dos quadros ficava por cima do "Lida" e do check; agora é fina e tem espaço próprio. Na Agenda, o calendário preso no topo ficava por baixo da lista de tarefas e escondia a legenda; agora ele só acompanha a rolagem quando cabe inteiro ao lado da lista.

## [1.3.5] (11/12/2026)

### Novo

- **Outras faculdades:** além do IFSP, dá para escolher USP, Unesp e UFU. Cada faculdade já traz as regras de aprovação, o Moodle e o nome do sistema acadêmico (JúpiterWeb, SISGRAD, Portal do Estudante). Por enquanto o app só lê o SUAP: nas outras, as disciplinas são cadastradas à mão até o leitor de cada sistema ficar pronto.

### Mudou

- **Configurações → Sistemas e contas:** os endereços não aparecem mais como campos para preencher. A tela mostra o sistema acadêmico e o Moodle que vieram da faculdade, e os campos só abrem em "Trocar endereços", para quem usa outro.
- **Menu de quem não usa SUAP:** Horas complementares, Mensagens, Rematrícula e Formatura dependem só do sistema acadêmico. Quando o app ainda não lê o sistema da faculdade, essas abas ficam cinza e não abrem, com uma dica dizendo o motivo (ex.: "o app ainda não lê o SISGRAD").
- **Aviso de projeto independente:** a tela de escolha da faculdade e o README dizem que o Better Student não tem ligação com nenhuma faculdade, não é app oficial e só usa o que o aluno já vê nos sistemas, com a conta dele.

### Corrigido

- **Atualização automática tirava o jogo da frente:** a busca escondida do SUAP e do Moodle pegava o foco ao abrir a janela invisível, e um jogo em tela cheia minimizava. Agora ela não pega o foco; a janela visível (entrar no SUAP, tela de carregamento) continua aparecendo na frente.
- **Menu cortado em telas de resolução baixa:** quando as abas não cabem na altura da janela (monitor grande com resolução baixa, janela pequena), a lista de abas do menu rola, com o nome do app, a busca e o Atualizar parados no topo. Abrir uma aba que estava fora da parte visível (pela busca ou pelo Início) rola o menu até ela.

### Segurança

- **Materiais baixados levam a marca "veio da internet":** os arquivos baixados do Moodle e do SUAP agora são marcados como os navegadores marcam. O Windows avisa antes de abrir um programa, e o Office abre em Modo de Exibição Protegido. A marca guarda só o site de origem, nunca a chave do Moodle.
- **Cookie do SUAP só por HTTPS:** no download de Materiais, o cookie da sessão só vai para o SUAP por conexão criptografada.
- **Publicação fixada pelo commit:** o workflow que gera as versões usa cada ação de terceiros por um commit fixo (SHA), não por etiqueta que pode ser movida. Assim, uma ação adulterada não chega à chave que assina as atualizações.

## [1.3.4] (09/12/2026)

### Novo

- **Rematrícula:** nova aba, logo abaixo de Horas complementares, para planejar o próximo semestre. À esquerda ficam as turmas oferecidas, por período; à direita, a sua semana de segunda a sábado. Ao marcar uma turma, as que batem horário com ela (e as outras turmas da mesma matéria) ficam cinza e não podem ser marcadas, com o motivo escrito embaixo; desmarcar libera de novo. A escolha fica guardada. É só o planejamento: a matrícula de verdade continua no SUAP. As turmas vão aparecer quando o SUAP abrir a rematrícula (por enquanto, só turmas de exemplo no modo navegador).
- **Caminho até a formatura:** nova aba Formatura, logo abaixo de Rematrícula. Mostra quando as suas matérias terminam (seguindo a matriz, sem reprovar), quantas obrigatórias já foram cumpridas, o progresso no curso e cada requisito de conclusão do SUAP (obrigatórias, horas complementares, TCC, ENADE...). Embaixo, todas as matérias do curso por período: cumpridas (com a nota), as que você está cursando, as que já pode cursar e as que dependem de outra, com o nome do pré-requisito que falta. Dá para esconder as cumpridas. Os dados vêm do Histórico, dos Requisitos de Conclusão e da Matriz Curricular do SUAP, buscados na atualização.

### Mudou

- **Entrar no SUAP:** enquanto o app busca os dados, a janela do SUAP mostra uma tela inteira de carregamento, com o passo atual e uma barra com a porcentagem, no lugar da faixa azul pequena no topo. No fim, aparece "Carregado!" com o que foi encontrado por um instante, antes de voltar ao app. O aviso de login e os erros continuam na faixa do topo, para a página do SUAP ficar usável.

## [1.3.3] (07/12/2026)

### Novo

- **Matérias:** a nova aba, logo abaixo de Atividades, mostra um cartão por matéria com a nota, as faltas em dias e a próxima prova ou entrega. Clique numa matéria para ver tudo dela numa página só: nota, situação, professor e horários, provas e entregas, notas (com o "Quanto preciso tirar"), faltas por dia, materiais e as mensagens do professor no SUAP, com um botão para conversar com ele no Chat. Os semestres anteriores aparecem na caixa de semestre. Na busca e nas aulas do Início, o nome da matéria abre a página dela.
- **Temas e cor de destaque:** em Configurações, Aparência, além de claro, escuro e igual ao do sistema, há os temas bege, azul escuro, verde escuro, preto e alto contraste, cada um com uma prévia. A cor de destaque (botões, aba escolhida e links) pode ser azul (a padrão), neutro, verde, roxo, laranja, rosa ou ciano, com qualquer tema.

### Mudado

- **Visual novo, no estilo do shadcn/ui:** cinzas neutros, bordas finas, cantos arredondados, sombras discretas e letra de 14 px. Botões, campos, cartões, abas, etiquetas, tabelas e janelas foram refeitos; Claro e Escuro ganharam os cinzas novos. A cor de destaque padrão continua azul; **Neutro** (botão principal preto no claro e branco no escuro) é uma das opções em Configurações, Aparência.
- **Janelas e menus com o Radix** (as peças que o shadcn/ui usa): Detalhes das notas, I.R.A., Busca, "Enquanto você estava fora" e a pergunta do Windows abrem com uma animação curta, prendem o teclado dentro da janela e devolvem o foco ao botão que as abriu. O menu do botão direito do Chat e o da conta do E-mail andam com as setas e fecham com Esc ou com um clique fora.
- **Listas de escolha, caixas de marcar e dicas no mesmo estilo:** as listas (matéria, tipo, semestre, campus...) abrem logo abaixo do botão, seguem o tema e acham a opção digitando o começo do nome; as caixas de marcar seguem a cor de destaque; as dicas dos botões aparecem mais rápido e também ao chegar pelo Tab.
- **Ícones no menu lateral:** cada aba tem um ícone de traço simples, na cor do texto; o da aba aberta fica na cor de destaque.
- **Mensagens do SUAP e e-mails seguem o tema:** o texto não aparece mais numa caixa branca no tema escuro. O fundo é o do app, o texto e os links pegam as cores do tema, e caixas com fundo claro do próprio e-mail continuam legíveis. Trocar o tema com a mensagem aberta já pinta de novo.
- No tema claro, o verde, o amarelo e o vermelho ficaram um pouco mais escuros, para ler melhor sobre o fundo. No escuro, o texto dos botões coloridos ficou escuro, pelo mesmo motivo.

## [1.3.2] (04/12/2026)

### Novo

- **Pessoas no Chat:** a aba Pessoas já mostra os professores e colegas das suas matérias. Filtre por matéria ou digite parte do nome. Quem tem duas contas no Moodle aparece uma vez só.
- **Mais no Chat:** texto com negrito, título e lista (com prévia), vídeo, áudio e arquivo pelo link.
- **Buscar em tudo:** o botão Buscar no menu (ou Ctrl+K) procura no app inteiro. Pelo nome da matéria aparecem as atividades, a grade, as notas, as faltas e os arquivos dela.
- **Selecionar e copiar mensagens do Chat:** clique com o botão direito numa mensagem para copiar, ou selecione várias.
- **Avisos do Chat:** mensagem nova no Chat do Moodle vira notificação. Em Configurações > Notificações dá para desligar os avisos do Chat e das mensagens do SUAP.

### Mudou

- **Configurações:** Geral vem primeiro e agora inclui Faculdade e Contas.

### Corrigido

- **Notas:** quando o professor lança uma avaliação, o boletim do SUAP demora a refazer a nota da etapa. Agora a tela de Notas já mostra a conta com a avaliação nova, marcada com *.
- Mensagem nova do SUAP não virava notificação do Windows quando o semestre tinha mudado, nem quando era a primeira da caixa.

## [1.3.1] (02/12/2026)

### Novo

- **Mensagens do SUAP:** a nova aba Mensagens, acima de E-mail, mostra a caixa de mensagens do SUAP, com busca e filtro de não lidas, 30 por vez. As mensagens abrem dentro do app, e o texto fica salvo para ler até sem internet. No Início, ela entra no lugar dos e-mails recentes. Mensagem nova vira notificação.
- **Chat do Moodle:** na nova aba Chat dá para ler e enviar mensagens do Moodle, e procurar uma pessoa para começar uma conversa. Mensagens com títulos, botões e imagens aparecem como no Moodle, e o app mostra para onde um botão leva antes de abrir. Para escrever, há emojis, botão com link e imagem ou GIF pelo endereço.
- **Quanto preciso tirar:** no Detalhes das notas, um botão abre o simulador da média em tela inteira. Mude uma nota e a média muda na hora; mude a média e o app diz as notas que faltam. Notas fechadas no SUAP não mudam, mas você pode trocar a conta. O app procura sozinho a conta, as notas e quanto vale cada avaliação; o que não achar, você escreve.

## [1.3.0] (01/12/2026)

### Novo

- **Semestres anteriores:** o app agora traz do SUAP os semestres que você já cursou (o filtro "Selecione o período" do boletim): notas, situação, faltas, o "Detalhar", os critérios de avaliação, os materiais de aula e a grade horária de cada disciplina, com as datas reais do período. Cada semestre é buscado até estar encerrado (todas as disciplinas com situação final); depois disso a atualização pula ele, para não pesar.
- **I.R.A. na tela de Notas:** acima do boletim, o I.R.A. (Índice de Rendimento Acadêmico) do semestre mostrado e o geral do curso. É o número oficial do SUAP (aba "Dados Acadêmicos", com o I.R.A. de cada período), trazido em toda atualização; o app não refaz a conta.
- **I.R.A. parcial:** enquanto o semestre não fecha (o SUAP ainda não mostra o I.R.A. dele), a tela de Notas mostra o I.R.A. parcial, com a mesma conta do SUAP: a média das notas com peso pelo número de aulas de cada matéria (conferida com um semestre fechado, deu exatamente o número do SUAP). Em **Escolher matérias**, você marca quais entram na conta e pode corrigir a nota de cada uma, por exemplo pontos extras que o professor ainda não lançou. Isso só muda o I.R.A. parcial; as notas do SUAP continuam as mesmas.
- **Notas do Moodle nas avaliações do SUAP:** quando a nota de uma prova sai no Moodle antes de o professor lançar no SUAP, o app descobre sozinho de qual avaliação ela é (pelo número, "segunda" = P2; pelo tipo, prova ou trabalho; pela data; e pelo que já bateu, por exemplo a P1 com 5 no SUAP e 4,95 no Moodle, que ensina o jeito do professor). Com certeza, a nota aparece no lugar da avaliação, marcada "do Moodle, ainda não está no SUAP", e o boletim conta "1 do Moodle"; sem certeza, aparece como sugestão para confirmar. Na lista do Moodle, cada nota tem uma caixa para escolher a avaliação à mão. Quando o SUAP lança a nota, vale a do SUAP. O aviso de nota nova do Moodle já diz qual avaliação é.
- **Atualização automática:** com o app aberto, ele busca sozinho o Moodle e o e-mail a cada 15 minutos e o SUAP a cada 30, e, ao voltar para a janela (por exemplo, depois de deixá-la minimizada), busca o que já passou do tempo. Em **Configurações → Geral** dá para ligar ou desligar e mudar os minutos (de 5 a 1440). Com o SUAP pedindo login, ele espera você entrar pelo menu. Com o app fechado, nada roda.
- **Caixa de semestre:** em **Notas**, **Faltas**, **Grade horária** e **Materiais**, uma caixa pequena ao lado do título escolhe qual semestre mostrar. O semestre anterior é só para consulta: o app esconde o que serve ao dia a dia (anotar falta, atualizar do SUAP, próximas provas, Moodle) e mostra como cada disciplina terminou. A escolha vale para essas telas até fechar o app; ao abrir, volta ao semestre atual.

### Mudou

- **Como a nota é calculada fica recolhido:** no Detalhes das notas, o texto do professor só aparece ao clicar no botão grande "Como a nota é calculada" (outro clique fecha); o botão destaca ao passar o mouse.
- **Ordem do menu:** por importância no dia a dia: Início, Atividades, Materiais, E-mail, Faltas, Notas, Agenda, Grade horária, Horas complementares e Configurações.
- **Abrir nas tarefas:** toda tarefa da Agenda tem o botão **Abrir**, e nos próximos prazos do Início ele aparece ao passar o mouse, em azul, com a linha da prova, do trabalho ou da tarefa destacada. A tarefa que veio do Moodle abre a página da atividade no navegador; as outras (do SUAP ou anotadas) abrem a aba **Atividades** já na matéria da tarefa.
- **Moodle virou Atividades:** a aba do Moodle agora se chama **Atividades** e mostra tudo o que está pendente, nas mesmas filas dos próximos prazos do Início (que viraram um resumo dela, com o link **Ver todos**): atrasadas, provas, trabalhos e tarefas, do SUAP, do Moodle ou anotadas na Agenda, sem o limite de duas por fila. As do Moodle têm **Abrir no Moodle**; as outras, **Ver na Agenda**. Uma caixa no topo mostra só as de uma matéria. Embaixo fica a parte do Moodle (conexão e salas).
- **Pulsação ao chegar:** ao clicar numa notificação ou num prazo do Início (ou no Abrir da Agenda), a tela de destino rola até o item e o faz pulsar em azul por 1,5 s, para você achar na hora onde ele está: a linha da matéria em Notas ou Faltas, a tarefa na Agenda ou em Atividades, o arquivo novo em Materiais (que já abre na pasta da matéria).
- **Conta do e-mail:** o endereço fica numa linha só, dentro de um botão com as iniciais; ao clicar, abre um menu com **Trocar e-mail** e **Desconectar** (fecha ao clicar fora ou com Esc).

## [1.2.1] (30/11/2026)

### Mudou

- **Configurações em abas:** no topo da tela, ao lado do título, as abas **Faculdade** (faculdade, campus e frequência mínima), **Contas** (SUAP, Moodle e e-mail), **Notificações** (notificações do Windows e lembretes de prazos), **Materiais** (a pasta) e **Geral** (iniciar com o Windows e aparência). O app lembra a última aba aberta enquanto estiver aberto.
- **Notas como boletim:** a tela de Notas virou uma tabela, uma linha por disciplina: nota de cada etapa (ou quantas avaliações já têm nota, se a etapa não fechou), recuperação, média final, situação e a próxima prova ou trabalho. O botão **Detalhes** abre uma janela com tudo da disciplina: as notas do SUAP, **como a nota é calculada** (o critério do professor no Plano de Aulas e, logo abaixo, as avaliações lançadas no SUAP, juntos num lugar só), as notas do Moodle e as próximas provas e trabalhos. As linhas são altas, para ler as notas num relance.

### Corrigido

- **Como a nota é calculada:** os critérios de avaliação não apareciam (o app dizia que o professor não preencheu). Eles ficam no **Plano de Aulas** (o link "Visualizar Plano de Aulas" da Turma Virtual), e o app procurava na própria Turma Virtual. Agora o app abre o Plano de Aulas de cada disciplina e busca os critérios em toda atualização do SUAP, então um texto que o professor escreva ou mude depois também chega. O texto que você editou no app continua valendo.

## [1.2.0] (30/11/2026)

### Novo

- **Abrir junto com o Windows:** na primeira abertura (depois de instalar ou atualizar), o app pergunta uma vez se deve abrir sozinho quando o computador liga. Nada é ligado sem o aluno dizer que sim, e a escolha pode ser trocada em **Configurações → Iniciar com o Windows** (ou desligada pelo Gerenciador de Tarefas).
- **Horas complementares numa aba só:** a aba SUAP virou **Horas complementares**. Ela mostra quantas horas você já tem e quantas o curso exige (com barra de progresso), quanto falta, quanto ainda aguarda avaliação, quanto cada tipo de atividade já contou (e o máximo que ele pode contar) e todas as atividades enviadas, com a situação (deferida, indeferida ou aguardando) e o motivo do indeferimento. Tudo vem do SUAP em toda atualização; nada é digitado à mão. O envio de uma atividade nova continua ali, no botão "Enviar nova atividade". Atividade deferida ou indeferida vira notificação.
- **Lembretes de cada tarefa:** ao criar ou editar uma tarefa na Agenda, dá para usar os lembretes do tipo (os de Configurações), escolher outros só para ela (quantos, a partir de quantos dias antes e de quanto em quanto tempo) ou não ter lembrete nenhum. Atualizações do SUAP e do Moodle não desfazem essa escolha.

### Corrigido

- **Aviso quando um download não dá certo:** em Materiais, baixar do SUAP ou do Moodle sem estar conectado não fica mais em silêncio. Aparece um aviso no canto da tela dizendo o motivo e perguntando se o aluno quer entrar no SUAP (o Moodle também entra por ele). Outros erros também aparecem ali, juntos num aviso só. Antes, o aviso era apagado no mesmo instante em que a pasta era relida.

## [1.1.3] (30/11/2026)

### Mudou

- **Faltas sempre em dias de aula:** o app lê, a cada atualização, as "Aulas Ministradas" de cada Turma Virtual do SUAP (cada dia de aula, quantas aulas valeu e as faltas daquele dia). Daí saem quantas aulas vale um dia, em quantos dias o aluno faltou e quantos dias ainda faltam, sem deduzir nada e sem precisar da Grade horária. A contagem em aulas soltas ("pode faltar mais 6 aulas") saiu: sem os dados do SUAP, a tela pede para atualizar.

### Novo

- **Enviar atividade complementar pelo app:** aba SUAP com o formulário completo (ano e período letivo, vinculação, tipo, atividade, carga horária, datas, informações e o anexo), todo para o aluno preencher. As opções são as do próprio SUAP, e o envio é feito com o login do aluno; o app mostra se o SUAP aceitou ou quais campos ele recusou.
- **Materiais de Aula do SUAP:** a tela de Materiais separa o que falta baixar em duas abas, **Moodle** e **SUAP (Turma Virtual)**, para não misturar quando o professor usa os dois. A lista do SUAP vem em toda atualização (material novo vira notificação) e o download é feito com o login do aluno, direto para a pasta da disciplina; material que é link para outro site abre no navegador.
- **Relatório de faltas por data:** na tela de Faltas, clicar no nome da matéria (ou em "Ver faltas por data") mostra cada dia com falta, quantas aulas foram e se a falta foi abonada; dá para ver também os dias em que esteve presente e os que ainda vão acontecer.
- **Notificações do Windows:** notas novas (SUAP e Moodle), provas e trabalhos marcados, remarcados ou desmarcados no SUAP, atividades e arquivos novos do Moodle e e-mails novos aparecem no canto da tela quando o app atualiza. Se chegarem muitas de uma vez, vira uma notificação só, com o resumo.
- **Lembretes de prazos agendados no Windows:** seguindo a tabela de lembretes por tipo de tarefa, eles ficam agendados no próprio Windows e chegam mesmo com o app fechado. São refeitos sempre que o app abre, atualiza ou a Agenda muda.
- **Configurações → Notificações do Windows:** liga e desliga tudo ou cada tipo, e manda uma notificação de teste.

### Corrigido

- **Atualização do SUAP mais rápida:** as páginas das Turmas Virtuais são buscadas quatro de cada vez, e não uma por uma. Com várias disciplinas, a busca passava do tempo máximo e o SUAP não atualizava nada.
- **Motivo dos erros do SUAP:** o painel só pede "Entrar no SUAP" quando a sessão expirou de verdade; qualquer outra falha aparece como erro, com o motivo.
- **Download dos materiais do SUAP:** é feito pelo próprio núcleo do app, com a sessão do SUAP do app e a mesma identificação de navegador (o SUAP recusa a sessão vinda de outro navegador).

## [1.1.2] (26/11/2026)

### Novo

- **E-mails com imagens e formatação:** o app passa a guardar a versão HTML de cada e-mail e mostra como ele foi feito, com imagens (as anexadas e as da internet), cores e tabelas. O e-mail aparece num quadro isolado: nenhum script dele roda, formulários ficam bloqueados e os links abrem no navegador do sistema.

### Mudou

- A cópia local dos e-mails é baixada de novo na primeira atualização depois de instalar esta versão, já com o HTML (o Gmail continua com tudo; lido e estrela vêm de lá).

## [1.1.1] (26/11/2026)

### Corrigido

- **Materiais e Notas logo depois de conectar o Moodle:** conectar o Moodle (ou clicar em Atualizar na aba Moodle) já busca a lista de arquivos e as notas, sem precisar fechar e abrir o app.

### Novo

- **Moodle entra sozinho pelo SUAP:** se o Moodle ainda não está conectado, o app tenta conectar escondido ao abrir, clicando em "SUAP IFSP" por você. Se a sessão do SUAP vale, a conexão acontece sem nenhum clique; se o SUAP pedir login, o menu mostra "Entrar no SUAP" e, depois de entrar uma vez, o Moodle conecta em seguida.
- **Atualização automática usa o instalador .exe** como padrão.

## [1.1.0] (26/11/2026)

### Novo

- **Atualização automática:** ao abrir, o app confere se há versão nova no GitHub e, se houver, atualiza antes de abrir (baixa, confere a assinatura, instala e reabre). Sem internet, abre normalmente.
- **Instalador na aba Releases do GitHub:** cada versão é compilada e publicada sozinha ao criar a tag (ex.: `v1.1.0`), com o instalador para Windows. O README ganhou a seção "Como instalar".
- **Atualiza sozinho ao abrir:** SUAP, Moodle e e-mail são buscados toda vez que o app abre, sem precisar entrar em cada aba. O SUAP aproveita a sessão que ainda vale (numa janela escondida); se ela expirou, o app mostra "Entrar no SUAP" e, depois do login, grava tudo sem pedir confirmação. No menu fica o botão **Atualizar**, com o estado de cada fonte, para buscar de novo quando quiser.
- **Enquanto você estava fora:** ao abrir o app, uma caixa mostra o que chegou desde a última vez (provas marcadas ou remarcadas no SUAP, notas novas do SUAP e do Moodle, atividades e arquivos novos do Moodle, e-mails da aba Principal) e os avisos de agora. Mesmo sem nada novo ela aparece, para dizer que nada foi perdido.
- **Início com Notificações e E-mails recentes:** os avisos (faltas, atrasadas, evento na semana) e as novidades das atualizações ficam num quadro de Notificações, no lugar das etiquetas amarelas. Os e-mails mais recentes da aba Principal ficam ao lado, do mesmo jeito. O check marca como lido (fica em cinza, para reler depois); clicar no resto leva à tela certa, e no caso do e-mail ele já abre inteiro.
- **Avisos com "visto":** na caixa e na tela Início, cada aviso tem um check para sumir. Ele só volta se a situação piorar (mais uma falta, uma tarefa nova atrasada).
- **Como a nota é calculada:** na tela de Notas, cada disciplina mostra o texto do professor no plano de ensino da Turma Virtual do SUAP ("Instrumentos e Critérios de Avaliação"), com pesos e fórmula. Se o professor mudar as regras no meio do semestre, dá para reescrever o texto e, depois, voltar ao do SUAP.
- **Busca completa só na primeira vez:** horários, calendário acadêmico e critérios de avaliação, que quase não mudam, são buscados na primeira vez (ou quando falta algum). Nas outras vezes, o app busca só o que muda: boletim, notas e datas de prova. Em Configurações há o botão "Buscar tudo do SUAP de novo".
- **Provas e trabalhos do SUAP na Agenda:** as avaliações com data no "Detalhar" das notas entram sozinhas na Agenda, no horário da aula daquele dia, com a marca "SUAP". Se o professor mudar a data, ela muda no app; se tirar, a tarefa some. Se o aluno já tinha anotado a mesma prova, a anotação dele ganha a marca em vez de duplicar. As que já passaram entram como concluídas, em cinza.
- **Materiais:** uma pasta por disciplina no computador (em Documentos\Better Student\Materiais, trocável em Configurações), mais a "Sem disciplina". A aba lista os arquivos de cada pasta, abre no programa padrão, abre a pasta no Explorer, busca pelo nome em todas as disciplinas e copia para a pasta os arquivos arrastados para a janela. Também lista os arquivos que os professores postaram na sala do Moodle e baixa um a um ou todos de uma vez, marcando os que já foram baixados.
- **Notas do Moodle:** a tela de Notas mostra, em cada disciplina, as atividades do Moodle que já têm nota (como "5,7 de 7") e quantas ainda não foram corrigidas. Clicar no nome abre a atividade no Moodle. As notas vêm da atualização ao abrir o app (com o Moodle conectado), então a tela abre na hora.
- **Notas detalhadas:** o "Atualizar do SUAP" também traz o "Detalhar" de cada disciplina. Na tela de Notas, clicar na nota mostra as avaliações de cada etapa (sigla, descrição, data e nota) e a conta que o SUAP faz: a soma, na "Soma Simples", ou a média. Na "Fórmula", o app avisa que o SUAP não publica qual é. Quando a etapa ainda não fechou mas já há avaliações com nota, o detalhamento aparece aberto.

### Mudou

- **Agenda e Calendário numa aba só:** um mês pequeno com setas (como o calendário do Windows), pintado pelo calendário acadêmico e com marcas nos dias de prova e entrega. Clicar num dia mostra só aquele dia; ao lado ficam as tarefas agrupadas pelo prazo e os eventos do mês.
- **Materiais com a lista do Moodle guardada:** cada disciplina já mostra quantos arquivos estão no Moodle para baixar, e a pasta aberta lista os que faltam, sem precisar clicar para buscar. O download continua só quando o aluno pede.
- **Notas mais simples:** a tela mostra as notas que já saíram no SUAP (etapas, recuperação e média final) e as próximas provas e trabalhos de cada disciplina, vindos da Agenda. O app deixou de prever a média e se o aluno vai para a recuperação: para isso precisaria saber quanto vale cada prova, e cada professor calcula de um jeito.
- **Início:** sai o aviso de recuperação.
- **Configurações:** das regras, fica só a frequência mínima, que é o que o app usa (limite de faltas).

## [1.0.0] (25/11/2026)

Primeira versão do app de desktop (Windows).

### Primeiro acesso e configurações

- Pergunta a faculdade e o campus uma vez só; dali saem as regras de aprovação, o SUAP, o Moodle e o calendário. O IFSP vem com os 57 campi; para outras faculdades há um perfil genérico.
- Tela de Configurações: faculdade e campus, regras de aprovação do semestre, endereços e contas conectadas, lembretes por tipo de tarefa, tema (claro, escuro ou do sistema) e pasta de materiais.

### Telas

- **Início:** as aulas do dia que interessa (hoje enquanto houver aula; depois, o próximo dia letivo), as próximas provas, trabalhos e tarefas, e avisos rápidos.
- **Agenda:** tarefas com prazo, prioridade, disciplina e subtarefas; criação por frase ("prova de POO quinta 19h"), sem IA.
- **Grade horária:** disciplinas e semana de aulas.
- **Calendário:** calendário acadêmico em visão de mês ou lista, com feriados, recessos, sábados letivos e as tarefas.
- **Faltas:** limite em dias de aula, frequência atual e prevista, com as faltas do SUAP.
- **Notas:** avaliações com peso, média, quanto falta para aprovar e recuperação (IFA).
- **Moodle:** disciplinas e atividades, que entram sozinhas na Agenda.
- **E-mail:** caixa de entrada do e-mail institucional (IMAP, com senha de app).

### SUAP

- "Atualizar do SUAP" traz, de uma vez, o boletim, os horários de aula e o calendário acadêmico. O login é feito na página do próprio SUAP; o app não guarda a senha.
- Também dá para importar a página do boletim salva ou copiada.

### Privacidade

- Tudo fica no computador (SQLite). Senhas e chaves ficam no cofre do Windows.

[1.1.0]: https://github.com/henriqueSantann4/better-student/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/henriqueSantann4/better-student/releases/tag/v1.0.0
