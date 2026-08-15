/**
 * A bancada de navegador.
 *
 * Duas partes:
 *   1. PERCURSO   usa o app como a Marina usaria: cria tarefa, conclui,
 *                 recarrega e confere que ficou. Sem isso, "funciona" é opinião.
 *   2. MEDIÇÃO    12 larguras × 2 temas: rolagem horizontal, alvo de toque
 *                 abaixo de 44px, contraste de texto e erro de console.
 *
 * As 12 larguras são as do §3 do 02_RESPONSIVIDADE, sem tirar nenhuma.
 *
 *   node qa/medir.mjs
 */
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';

const LARGURAS = [320, 360, 375, 390, 414, 480, 768, 834, 1024, 1280, 1440, 1920];
const TOQUE_MIN = 44;

/**
 * As telas medidas em toda largura.
 *
 * Medir uma tela só e dizer "o app é responsivo" é o tipo de afirmação que a
 * bancada existe para impedir. Estas são as que têm layout próprio.
 */
const ROTAS_MEDIDAS = [
  'hoje', 'tarefas', 'agenda', 'inbox', 'entender', 'notas', 'datas',
  'projetos', 'foco', 'conquistas', 'estatisticas', 'historico', 'notificacoes',
  'busca', 'perfil',
];

const raizDoApp = fileURLToPath(new URL('..', import.meta.url));
const servidor = await createServer({ root: raizDoApp, server: { port: 0 }, logLevel: 'error' });
await servidor.listen();
const base = `http://localhost:${servidor.config.server.port}`;

const navegador = await chromium.launch();
const falhas = [];
const ok = (nome, passou, detalhe = '') => {
  console.log(`${passou ? 'OK   ' : 'FALHA'} · ${nome}${detalhe ? ' · ' + detalhe : ''}`);
  if (!passou) falhas.push(nome);
};

/**
 * Conquista desbloqueada abre uma camada modal — comportamento correto do app.
 * A bancada precisa fechá-la para seguir, senão o véu bloqueia todo clique
 * seguinte. Foi assim que este trecho apareceu: a bancada travou de verdade.
 */
/**
 * O dia de amanhã por extenso, calculado na hora.
 *
 * Estava escrito à mão ("15 de agosto de 2026") e a bancada passou a falhar
 * sozinha na virada do dia — um teste que quebra pelo calendário não mede
 * nada. O app é todo sobre datas; a bancada não pode ser o único lugar onde
 * a data é constante.
 */
function amanhaPorExtenso() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const meses = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  return `${d.getDate()} de ${meses[d.getMonth()]} de ${d.getFullYear()}`;
}

async function fecharConquistaSeAparecer(pagina) {
  const legal = pagina.getByRole('button', { name: 'Legal', exact: true });
  if (await legal.count()) {
    await legal.click();
    await pagina.waitForTimeout(250);
  }
}

// ═══════════════════════════════════════════════════ 1. o percurso ════
console.log('=== PERCURSO: criar, concluir, recarregar ===');
{
  const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 } });
  const pagina = await ctx.newPage();
  const erros = [];
  pagina.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
  pagina.on('pageerror', (e) => erros.push(`pageerror: ${e.message}`));

  await pagina.goto(base, { waitUntil: 'networkidle' });
  await pagina.waitForSelector('main');

  // ── primeira abertura: o onboarding do §50 ────────────────────────
  const abertura = await pagina.textContent('main');
  ok('a primeira abertura apresenta o aplicativo', /Organize sua rotina/i.test(abertura));
  ok('e oferece pular desde a primeira tela (§50 do PDF)',
    (await pagina.getByRole('button', { name: 'Pular por enquanto' }).count()) === 1);

  await pagina.getByRole('button', { name: 'Continuar' }).click();
  await pagina.getByRole('button', { name: 'Continuar' }).click();
  await pagina.getByRole('button', { name: 'Continuar' }).click();
  await pagina.getByRole('button', { name: 'Personalizar' }).click();
  await pagina.waitForTimeout(250);

  const perfilInicial = await pagina.textContent('main');
  ok('a data de nascimento é opcional (§50 do PDF)', /opcional/i.test(perfilInicial));

  await pagina.getByLabel('Como você quer ser chamada').fill('Marina');
  await pagina.getByLabel('O que você faz (opcional)').fill('Estudante de medicina');
  await pagina.getByRole('button', { name: 'Começar' }).click();
  await pagina.waitForTimeout(500);
  ok('depois do onboarding o app abre na tela Hoje, chamando pelo nome',
    /Marina/.test(await pagina.textContent('main')));

  // estado vazio ensina, em vez de só constatar
  const vazio = await pagina.textContent('main');
  ok('o dia vazio explica e oferece o primeiro passo',
    /dia está livre/i.test(vazio) && /Criar primeira tarefa/i.test(vazio));

  // criar
  await pagina.getByRole('button', { name: 'Adicionar', exact: true }).first().click();
  await pagina.getByRole('button', { name: 'Nova tarefa' }).click();
  await pagina.getByLabel('O que precisa fazer').fill('Estudar Fisiologia');
  await pagina.getByRole('button', { name: 'Criar tarefa' }).click();
  await pagina.waitForTimeout(300);

  const depoisDeCriar = await pagina.textContent('main');
  ok('a tarefa criada aparece na lista', /Estudar Fisiologia/.test(depoisDeCriar));
  ok('e o progresso do dia aparece com o número real', /0%/.test(depoisDeCriar), 'esperado 0% com 0 de 1');

  // concluir
  await pagina.getByRole('button', { name: 'Concluir "Estudar Fisiologia"' }).click();
  await pagina.waitForTimeout(300);
  const depoisDeConcluir = await pagina.textContent('main');
  ok('concluir leva o progresso a 100%', /100%/.test(depoisDeConcluir));

  const conquista = await pagina.textContent('body');
  ok('a primeira tarefa concluída desbloqueia a conquista', /Primeiro passo/i.test(conquista));
  await pagina.getByRole('button', { name: 'Legal' }).click();
  await pagina.waitForTimeout(200);

  // desfazer
  const temDesfazer = await pagina.getByRole('button', { name: 'Desfazer' }).count();
  ok('o aviso oferece desfazer', temDesfazer > 0);

  // persistência de verdade
  await pagina.reload({ waitUntil: 'networkidle' });
  await pagina.waitForSelector('main');
  await pagina.waitForTimeout(400);
  const depoisDeRecarregar = await pagina.textContent('main');
  ok('a tarefa sobrevive ao recarregar (o defeito D1 do protótipo)',
    /Estudar Fisiologia/.test(depoisDeRecarregar));
  ok('e o estado de concluída também', /100%/.test(depoisDeRecarregar));

  // o "voltar" fecha a camada em vez de sair do app
  await pagina.getByRole('button', { name: 'Adicionar', exact: true }).first().click();
  await pagina.waitForTimeout(200);
  await pagina.goBack();
  await pagina.waitForTimeout(300);
  const folhaAberta = await pagina.locator('.folha').count();
  ok('o botão voltar fecha a folha em vez de sair do aplicativo', folhaAberta === 0);

  // ── caixa de entrada: anotar solto agora, organizar depois (§18) ──
  await pagina.goto(`${base}/#/inbox`, { waitUntil: 'networkidle' });
  await pagina.waitForSelector('main');
  await pagina.getByLabel('O que você não quer esquecer').fill('Comprar o Netter');
  await pagina.getByRole('button', { name: 'Anotar' }).click();
  await pagina.waitForTimeout(300);
  ok('o item anotado aparece na caixa de entrada',
    /Comprar o Netter/.test(await pagina.textContent('main')));

  await pagina.getByRole('button', { name: /Comprar o Netter/ }).first().click();
  await pagina.waitForTimeout(200);
  // escopado ao diálogo: "Hoje" também é um item da barra de navegação
  await pagina.getByRole('dialog').getByRole('button', { name: 'Hoje', exact: true }).click();
  await pagina.waitForTimeout(300);
  const inboxDepois = await pagina.textContent('main');
  ok('virar tarefa esvazia a caixa de entrada', /tudo organizado por aqui/i.test(inboxDepois));

  ok('esvaziar a caixa de entrada desbloqueia "A faxina aconteceu"',
    /A faxina aconteceu/i.test(await pagina.textContent('body')));
  await fecharConquistaSeAparecer(pagina);

  // ── lista de tarefas: o item convertido chegou, e os filtros contam ──
  await pagina.goto(`${base}/#/tarefas`, { waitUntil: 'networkidle' });
  await pagina.waitForSelector('main');
  await pagina.waitForTimeout(300);
  ok('a tarefa criada pela caixa de entrada aparece na lista',
    /Comprar o Netter/.test(await pagina.textContent('main')));

  await pagina.getByRole('button', { name: /^Concluídas/ }).click();
  await pagina.waitForTimeout(250);
  ok('o filtro "Concluídas" mostra a que foi concluída antes',
    /Estudar Fisiologia/.test(await pagina.textContent('main')));

  // ── detalhe: adiar não é falha, e excluir pede confirmação ──
  await pagina.getByRole('button', { name: /^Abertas/ }).click();
  await pagina.waitForTimeout(250);
  /*
   * Pelo CORPO, não pelo nome acessível: o botão de concluir também carrega o
   * título no `aria-label` ("Concluir …"), e um seletor por nome pegaria ele —
   * concluindo a tarefa em vez de abrir o detalhe. Foi o que aconteceu aqui.
   */
  await pagina.locator('.item-tarefa-corpo', { hasText: 'Comprar o Netter' }).first().click();
  await pagina.waitForSelector('.folha');
  await pagina.waitForTimeout(250);
  const detalhe = await pagina.textContent('.folha');
  ok('o detalhe explica o motivo da prioridade', /PRIORIDADE/i.test(detalhe) && /é para hoje/i.test(detalhe));

  const folha = pagina.getByRole('dialog');
  await folha.getByRole('button', { name: 'Excluir', exact: true }).click();
  await pagina.waitForTimeout(200);
  const confirmacao = await pagina.textContent('.folha');
  ok('excluir pede confirmação antes de apagar de vez',
    /Excluir apaga de vez/i.test(confirmacao) && /Arquivar/.test(confirmacao));

  await folha.getByRole('button', { name: 'Cancelar' }).click();
  await folha.getByRole('button', { name: 'Amanhã', exact: true }).click();
  await pagina.waitForTimeout(300);
  ok('adiar tira a tarefa de hoje sem culpar ninguém',
    /Sem drama/i.test(await pagina.textContent('body')));

  await fecharConquistaSeAparecer(pagina);

  // ── agenda: os defeitos D7 e D8 da auditoria ──────────────────────
  await pagina.goto(`${base}/#/agenda`, { waitUntil: 'networkidle' });
  await pagina.waitForSelector('main');
  await pagina.waitForTimeout(300);

  const diasClicaveis = await pagina.locator('.agenda-grade-dia').count();
  ok('todo dia da grade do mês é clicável (defeito D8)', diasClicaveis >= 28, `${diasClicaveis} botões`);

  ok('o dia de hoje aparece marcado na grade',
    (await pagina.locator('.agenda-grade-dia[aria-current="date"]').count()) === 1);

  // a tarefa adiada para amanhã tem que aparecer ao escolher amanhã
  const amanha = await pagina.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  });
  const rotuloAmanha = await pagina.evaluate((data) => {
    const [a, m, d] = data.split('-').map(Number);
    return new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
      .format(new Date(a, m - 1, d));
  }, amanha);

  await pagina.locator('.agenda-grade-dia').filter({ hasText: new RegExp(`^${Number(amanha.slice(8))}$`) }).first().click();
  await pagina.waitForTimeout(300);
  const conteudoDeAmanha = await pagina.textContent('main');
  ok('escolher outro dia mostra o conteúdo DAQUELE dia (defeito D7)',
    /Comprar o Netter/.test(conteudoDeAmanha), rotuloAmanha);

  // conflito de horário aparece na agenda
  await pagina.goto(`${base}/#/agenda`, { waitUntil: 'networkidle' });
  await pagina.waitForTimeout(200);
  ok('a agenda diz quanto tempo livre sobra no dia',
    /livres neste dia|Este dia está tomado/i.test(await pagina.textContent('main')));

  // ── perfil: identidade, tema e o backup (risco R2) ────────────────
  await pagina.goto(`${base}/#/perfil`, { waitUntil: 'networkidle' });
  await pagina.waitForSelector('main');
  await pagina.waitForTimeout(300);

  ok('o perfil diz, sem rodeio, que os dados ficam no aparelho',
    /fica.*neste aparelho/i.test(await pagina.textContent('main')));

  await pagina.getByRole('button', { name: 'Editar' }).click();
  await pagina.waitForSelector('.folha');
  await pagina.getByLabel('Como você quer ser chamada').fill('Marina');
  await pagina.getByLabel('O que você faz').fill('Estudante de medicina');
  await pagina.getByRole('dialog').getByRole('button', { name: 'Salvar' }).click();
  await pagina.waitForTimeout(400);
  ok('o nome salvo aparece no perfil', /Marina/.test(await pagina.textContent('main')));

  await pagina.goto(`${base}/#/hoje`, { waitUntil: 'networkidle' });
  await pagina.waitForTimeout(300);
  ok('e a saudação passa a usar o nome dela (§25 do PDF)',
    /Bom dia, Marina|Boa tarde, Marina|Boa noite, Marina/.test(await pagina.textContent('main')));

  /*
   * Data de nascimento no futuro (§26 do PDF).
   *
   * A regra é testada no núcleo (`validacao.test.ts`). O que se mede AQUI é a
   * primeira barreira: o campo tem `max` no dia de hoje, e o navegador não
   * deixa passar. A primeira versão deste teste tentava provar a mensagem de
   * erro e falhava — porque o valor futuro nunca chegava ao formulário.
   */
  await pagina.goto(`${base}/#/perfil`, { waitUntil: 'networkidle' });
  await pagina.waitForTimeout(200);
  await pagina.getByRole('button', { name: 'Editar' }).click();
  await pagina.waitForSelector('.folha');
  const campoNascimento = pagina.getByLabel('Data de nascimento (opcional)');
  const hojeNoNavegador = await pagina.evaluate(() => {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  });
  ok('o campo de nascimento não aceita data futura (§26 do PDF)',
    (await campoNascimento.getAttribute('max')) === hojeNoNavegador);

  await campoNascimento.fill('1999-03-22');
  await pagina.getByRole('dialog').getByRole('button', { name: 'Salvar' }).click();
  await pagina.waitForTimeout(350);
  ok('a data de nascimento válida é guardada e mostrada por extenso',
    /22 de março de 1999/.test(await pagina.textContent('main')));

  // trocar o tema muda o atributo na raiz
  await pagina.getByRole('button', { name: 'Escuro' }).click();
  await pagina.waitForTimeout(300);
  ok('trocar o tema para escuro aplica na hora',
    (await pagina.getAttribute('html', 'data-tema')) === 'escuro');
  await pagina.reload({ waitUntil: 'networkidle' });
  await pagina.waitForTimeout(500);
  ok('e o tema escolhido sobrevive ao recarregar (defeito D2 do protótipo)',
    (await pagina.getAttribute('html', 'data-tema')) === 'escuro');

  // ── avisos: a central e o alcance honesto (ADR-003) ───────────────
  await pagina.goto(`${base}/#/notificacoes`, { waitUntil: 'networkidle' });
  await pagina.waitForSelector('main');
  await pagina.waitForTimeout(300);
  const avisos = await pagina.textContent('main');
  /*
   * A prova é de SUBSTÂNCIA, não de redação.
   *
   * A primeira versão exigia a frase "pode atrasar", e quebrou quando o texto
   * melhorou — o app passou a medir o alcance real em vez de descrevê-lo por
   * alto. Um teste preso à redação obriga a escolher entre melhorar o texto e
   * manter a bancada verde, e alguém sempre escolhe errado.
   *
   * O que não pode mudar é o compromisso: no NAVEGADOR, a tela tem de admitir
   * que com o aplicativo fechado ela não garante, e apontar o que garante.
   */
  ok('a central de avisos diz até onde o lembrete chega, sem prometer demais',
    /Com o aplicativo fechado/i.test(avisos) &&
      /quem avisa é o aplicativo instalado|não garante|pode atrasar/i.test(avisos),
    (avisos.match(/Com o aplicativo fechado[^.]*\./i) ?? [''])[0].slice(0, 90));

  // ── conquistas: sem XP, sem nível ─────────────────────────────────
  await pagina.goto(`${base}/#/conquistas`, { waitUntil: 'networkidle' });
  await pagina.waitForTimeout(300);
  const conquistas = await pagina.textContent('main');
  ok('a tela de conquistas mostra as que saíram', /A faxina aconteceu|Primeiro passo/.test(conquistas));
  ok('e não tem XP nem nível (decisão §6.3 da auditoria)',
    !/\bXP\b/i.test(conquistas) && !/\bn[íi]vel\b/i.test(conquistas));

  // ── progresso: a média não conta dia sem registro ─────────────────
  await pagina.goto(`${base}/#/estatisticas`, { waitUntil: 'networkidle' });
  await pagina.waitForTimeout(300);
  const progresso = await pagina.textContent('main');
  ok('o progresso explica que dia sem registro não conta como zero',
    /ausência de dado não é ausência de trabalho/i.test(progresso));
  ok('e nenhuma frase do progresso cobra a pessoa',
    !/falhou|perdeu|deveria|preguiç/i.test(progresso));

  // ── modo foco: o cronômetro lê o relógio, não conta ───────────────
  await pagina.goto(`${base}/#/foco`, { waitUntil: 'networkidle' });
  await pagina.waitForTimeout(300);
  await pagina.getByRole('button', { name: '15 min' }).click();
  await pagina.getByRole('button', { name: /^Começar 15 minutos$/ }).click();
  await pagina.waitForTimeout(1500);
  const relogio = await pagina.textContent('.foco-tempo');
  ok('o cronômetro começa a andar', /^1[45]:\d\d$/.test(relogio.trim()), relogio);

  // some da tela por um tempo e volta: o tempo não pode ter parado
  await pagina.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await pagina.waitForTimeout(2500);
  await pagina.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await pagina.waitForTimeout(300);
  const depoisDeSumir = await pagina.textContent('.foco-tempo');
  const segundos = (t) => {
    const [m, s] = t.trim().split(':').map(Number);
    return m * 60 + s;
  };
  ok('e continua andando com a aba escondida (§19 do prompt 02)',
    segundos(relogio) - segundos(depoisDeSumir) >= 2,
    `${relogio} → ${depoisDeSumir}`);

  await pagina.getByRole('button', { name: 'Encerrar e registrar' }).click();
  await pagina.waitForTimeout(400);
  await fecharConquistaSeAparecer(pagina);
  ok('a sessão encerrada entra no histórico',
    /sessão concluída|sessões concluídas/i.test(await pagina.textContent('main')));

  // ── projetos: progresso derivado, e nada de NaN (defeito D9) ──────
  await pagina.goto(`${base}/#/projetos`, { waitUntil: 'networkidle' });
  await pagina.waitForTimeout(300);
  await pagina.getByRole('button', { name: 'Criar projeto' }).click();
  await pagina.waitForSelector('.folha');
  await pagina.getByLabel('Nome do projeto').fill('TCC');
  await pagina.getByRole('dialog').getByRole('button', { name: 'Criar projeto' }).click();
  await pagina.waitForTimeout(400);
  const projetos = await pagina.textContent('main');
  ok('projeto sem tarefa NÃO mostra NaN (defeito D9)',
    /sem tarefas ainda/.test(projetos) && !/NaN/.test(projetos));

  // ── busca: acha sem acento, em tudo ───────────────────────────────
  await pagina.goto(`${base}/#/busca`, { waitUntil: 'networkidle' });
  await pagina.waitForTimeout(300);
  await pagina.getByLabel('Procurar').fill('netter');
  await pagina.waitForTimeout(350);
  ok('a busca acha o que foi anotado', /Comprar o Netter/.test(await pagina.textContent('main')));

  await pagina.getByLabel('Procurar').fill('fisiologia');
  await pagina.waitForTimeout(350);
  ok('e acha o concluído também, marcado como tal',
    /Estudar Fisiologia/.test(await pagina.textContent('main')));

  await pagina.getByLabel('Procurar').fill('xilofone');
  await pagina.waitForTimeout(350);
  ok('e diz claramente quando não achou nada',
    /Nada encontrado/.test(await pagina.textContent('main')));

  // ── escrever solto: o oposto do defeito D3 ────────────────────────
  await pagina.goto(`${base}/#/entender`, { waitUntil: 'networkidle' });
  await pagina.waitForTimeout(300);

  const semIA = await pagina.textContent('main');
  ok('a tela não se vende como "IA" e diz onde roda (ADR-005)',
    !/\bIA\b|intelig[êe]ncia artificial/i.test(semIA) && /no seu aparelho/i.test(semIA));

  // entrada sem sentido NÃO pode virar data inventada
  await pagina.getByLabel('Escreva do jeito que você pensa').fill('xyzzy plugh nada a ver com nada');
  await pagina.waitForTimeout(300);
  const lixo = await pagina.textContent('main');
  ok('entrada sem sentido não vira data inventada (defeito D3)',
    /só o título/i.test(lixo));

  // entrada real vira rascunho correto
  await pagina.getByLabel('Escreva do jeito que você pensa').fill('Amanhã revisar Farmacologia às 19h');
  await pagina.waitForTimeout(300);
  ok('a frase real é entendida na prévia',
    /Revisar Farmacologia/.test(await pagina.textContent('main')));

  await pagina.getByRole('button', { name: /Ver o que entendi/ }).click();
  await pagina.waitForTimeout(300);
  const conferencia = await pagina.textContent('main');
  ok('a conferência avisa que nada foi criado ainda (§31 do PDF)',
    /Nada foi criado ainda/i.test(conferencia));
  ok('e mostra o dia e o horário entendidos, por extenso',
    conferencia.includes(amanhaPorExtenso()) && /19:00/.test(conferencia),
    amanhaPorExtenso());

  await pagina.getByRole('button', { name: /^Criar 1 item$/ }).click();
  await pagina.waitForTimeout(500);
  await fecharConquistaSeAparecer(pagina);

  await pagina.goto(`${base}/#/tarefas`, { waitUntil: 'networkidle' });
  await pagina.waitForTimeout(300);
  ok('e só depois de confirmar a tarefa existe de verdade',
    /Revisar Farmacologia/.test(await pagina.textContent('main')));

  // ── lembrete: ela consegue PEDIR um, não só receber ───────────────
  await pagina.goto(`${base}/#/hoje`, { waitUntil: 'networkidle' });
  await pagina.waitForTimeout(300);
  await pagina.getByRole('button', { name: 'Adicionar', exact: true }).first().click();
  await pagina.getByRole('button', { name: 'Nova tarefa' }).click();
  await pagina.getByLabel('O que precisa fazer').fill('Prova de Bioquímica');
  await pagina.getByRole('dialog').getByRole('button', { name: 'Amanhã', exact: true }).click();
  // 21h, e não 19h: às 19h de amanhã já existe a tarefa criada pelo assistente,
  // e o app (corretamente) trava o salvar até a pessoa decidir sobre o conflito
  await pagina.getByLabel(/Horário/).fill('21:00');
  await pagina.waitForTimeout(250);

  await pagina.getByRole('dialog').getByRole('button', { name: '30 min antes' }).click();
  await pagina.getByRole('dialog').getByRole('button', { name: '1 dia antes' }).click();
  await pagina.waitForTimeout(250);
  const previaLembrete = await pagina.textContent('.folha');
  ok('o formulário diz a HORA em que cada lembrete vai tocar',
    /toca amanhã às 20:30/.test(previaLembrete) && /toca hoje às 21:00/.test(previaLembrete),
    'dois lembretes na mesma tarefa (§19 do prompt 04)');

  await pagina.getByRole('button', { name: 'Criar tarefa' }).click();
  await pagina.waitForTimeout(400);
  await fecharConquistaSeAparecer(pagina);

  await pagina.goto(`${base}/#/tarefas`, { waitUntil: 'networkidle' });
  await pagina.waitForTimeout(300);
  await pagina.locator('.item-tarefa-corpo', { hasText: 'Prova de Bioquímica' }).first().click();
  await pagina.waitForSelector('.folha');
  await pagina.waitForTimeout(250);
  ok('e o lembrete criado aparece no detalhe da tarefa',
    /amanhã às 20:30/.test(await pagina.textContent('.folha')));

  // mover a tarefa move o lembrete junto
  await pagina.getByRole('dialog').getByRole('button', { name: 'Semana que vem' }).click();
  await pagina.waitForTimeout(400);
  await pagina.locator('.item-tarefa-corpo', { hasText: 'Prova de Bioquímica' }).first().click();
  await pagina.waitForSelector('.folha');
  await pagina.waitForTimeout(250);
  const depoisDeAdiar = await pagina.textContent('.folha');
  ok('adiar a tarefa MOVE o lembrete junto, em vez de deixá-lo no dia velho',
    !/toca amanhã às 20:30/.test(depoisDeAdiar) && /às 20:30/.test(depoisDeAdiar));
  await pagina.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click();
  await pagina.waitForTimeout(250);

  // ── compromisso: agora dá para corrigir e apagar ──────────────────
  await pagina.getByRole('button', { name: 'Adicionar', exact: true }).first().click();
  await pagina.getByRole('button', { name: 'Novo compromisso' }).click();
  await pagina.getByLabel('O que é').fill('Aula de Patologia');
  await pagina.getByLabel(/Horário/).fill('08:00');
  await pagina.getByRole('button', { name: 'Criar compromisso' }).click();
  await pagina.waitForTimeout(400);
  await fecharConquistaSeAparecer(pagina);

  await pagina.goto(`${base}/#/agenda`, { waitUntil: 'networkidle' });
  await pagina.waitForTimeout(350);
  await pagina.getByRole('button', { name: 'Abrir "Aula de Patologia"' }).click();
  await pagina.waitForSelector('.folha');
  await pagina.waitForTimeout(250);
  ok('tocar num compromisso abre o detalhe, em vez de não fazer nada',
    /Aula de Patologia/.test(await pagina.textContent('.folha')));

  await pagina.getByRole('dialog').getByRole('button', { name: 'Editar' }).click();
  await pagina.waitForTimeout(250);
  await pagina.getByLabel('Começa').fill('10:30');
  await pagina.getByRole('dialog').getByRole('button', { name: 'Salvar' }).click();
  await pagina.waitForTimeout(450);
  ok('errar a hora da aula deixou de ser permanente',
    /10:30/.test(await pagina.textContent('main')));

  await pagina.getByRole('button', { name: 'Abrir "Aula de Patologia"' }).click();
  await pagina.waitForSelector('.folha');
  await pagina.getByRole('dialog').getByRole('button', { name: 'Excluir compromisso' }).click();
  await pagina.waitForTimeout(200);
  ok('e excluir pede confirmação antes',
    /Não tem volta/i.test(await pagina.textContent('.folha')));
  await pagina.getByRole('dialog').getByRole('button', { name: 'Excluir mesmo assim' }).click();
  await pagina.waitForTimeout(450);
  ok('o compromisso excluído sai da agenda',
    !/Aula de Patologia/.test(await pagina.textContent('main')));

  // ── datas importantes: a contagem regressiva (§30 do PDF) ─────────
  await pagina.goto(`${base}/#/datas`, { waitUntil: 'networkidle' });
  await pagina.waitForTimeout(300);
  await pagina.getByRole('button', { name: /Guardar a primeira|Guardar uma data/ }).first().click();
  await pagina.waitForSelector('.folha');
  await pagina.getByLabel('O que é').fill('Aniversário da mãe');
  const daquiATresDias = await pagina.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  });
  await pagina.getByLabel('Quando').fill(daquiATresDias);
  await pagina.waitForTimeout(250);
  ok('o formulário já diz quantos dias faltam antes de salvar',
    /Faltam 3 dias/.test(await pagina.textContent('.folha')));

  await pagina.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click();
  await pagina.waitForTimeout(400);
  const listaDeDatas = await pagina.textContent('main');
  ok('a data guardada aparece com a contagem regressiva',
    /Aniversário da mãe/.test(listaDeDatas) && /3\s*dias/.test(listaDeDatas));

  // ── "quanto tempo eu tenho?" (§15) ────────────────────────────────
  await pagina.goto(`${base}/#/hoje`, { waitUntil: 'networkidle' });
  await pagina.waitForTimeout(350);
  ok('a tela Hoje pergunta quanto tempo ela tem',
    /Quanto tempo você tem/.test(await pagina.textContent('main')));

  await pagina.getByRole('button', { name: '30 min', exact: true }).click();
  await pagina.waitForTimeout(300);
  const cabem = await pagina.textContent('main');
  ok('e responde com o que cabe, ou diz que não cabe nada',
    /cabe nesse tempo|cabem —|Nada que você tenha aberto cabe/.test(cabem));

  // ── notas: soltas e presas a uma tarefa ───────────────────────────
  await pagina.goto(`${base}/#/notas`, { waitUntil: 'networkidle' });
  await pagina.waitForTimeout(300);
  await pagina.getByRole('button', { name: /Escrever a primeira|Nova nota/ }).first().click();
  await pagina.waitForSelector('.folha');
  await pagina.getByLabel('Texto da nota').fill('Fisiologia renal: alça de Henle cai sempre.');
  await pagina.getByRole('dialog').getByRole('button', { name: 'Salvar' }).click();
  await pagina.waitForTimeout(400);
  ok('a nota solta aparece na tela de Notas',
    /alça de Henle/.test(await pagina.textContent('main')));

  await pagina.goto(`${base}/#/tarefas`, { waitUntil: 'networkidle' });
  await pagina.waitForTimeout(300);
  await pagina.locator('.item-tarefa-corpo').first().click();
  await pagina.waitForSelector('.folha');
  await pagina.waitForTimeout(250);
  await pagina.getByRole('dialog').getByRole('button', { name: /Escrever uma nota/ }).click();
  await pagina.waitForTimeout(400);
  // duas camadas abertas: o detalhe embaixo, a nota por cima
  ok('abrir a nota NÃO fecha o detalhe da tarefa por baixo',
    (await pagina.locator('[role=dialog]').count()) === 2);
  await pagina.getByLabel('Texto da nota').fill('Levar o resumo impresso.');
  await pagina.getByRole('dialog').last().getByRole('button', { name: 'Salvar' }).click();
  await pagina.waitForTimeout(400);
  ok('e a nota presa aparece dentro da própria tarefa',
    /Levar o resumo impresso/.test(await pagina.locator('.folha').first().textContent()));

  // ── dependência: uma tarefa espera a outra ────────────────────────
  const temDependencia = await pagina.getByRole('button', { name: /depende de outra tarefa/i }).count();
  ok('o detalhe oferece declarar que a tarefa depende de outra', temDependencia > 0);
  if (temDependencia > 0) {
    await pagina.getByRole('button', { name: /depende de outra tarefa/i }).click();
    await pagina.waitForTimeout(300);
    const opcoes = await pagina.locator('.dep-opcao').count();
    ok('e lista outras tarefas como candidatas', opcoes > 0, `${opcoes} candidatas`);
    if (opcoes > 0) {
      await pagina.locator('.dep-opcao').first().click();
      await pagina.waitForTimeout(400);
      ok('depois de escolher, o detalhe diz o que a tarefa está esperando',
        /Esta tarefa espera/.test(await pagina.textContent('.folha')));
    }
  }
  await pagina.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click();
  await pagina.waitForTimeout(250);

  // ── categoria e tag numa tarefa nova ──────────────────────────────
  await pagina.getByRole('button', { name: 'Adicionar', exact: true }).first().click();
  await pagina.getByRole('button', { name: 'Nova tarefa' }).click();
  await pagina.getByLabel('O que precisa fazer').fill('Resumir imunologia');
  await pagina.getByRole('dialog').getByRole('button', { name: 'Mais opções' }).click();
  await pagina.waitForTimeout(250);
  await pagina.getByRole('dialog').getByRole('button', { name: 'Faculdade' }).click();
  await pagina.getByLabel('Escrever uma tag').fill('imunologia');
  await pagina.getByRole('dialog').getByRole('button', { name: 'Pôr' }).click();
  await pagina.waitForTimeout(250);
  ok('a tag entra como etiqueta, e não como texto solto',
    /#imunologia/.test(await pagina.textContent('.folha')));

  await pagina.getByRole('dialog').getByRole('button', { name: 'Dias da semana' }).click();
  await pagina.waitForTimeout(250);
  ok('a repetição por dias da semana diz em português o que vai fazer',
    /Repete toda/.test(await pagina.textContent('.folha')));

  await pagina.getByRole('button', { name: 'Criar tarefa' }).click();
  await pagina.waitForTimeout(450);
  await fecharConquistaSeAparecer(pagina);

  ok('a faixa de categorias aparece quando há categoria em uso',
    /Todas as áreas/.test(await pagina.textContent('main')));

  await pagina.getByRole('button', { name: /^Faculdade/ }).click();
  await pagina.waitForTimeout(300);
  ok('e filtrar por área mostra só o que é daquela área',
    /Resumir imunologia/.test(await pagina.textContent('main')));

  // ── histórico: o que aconteceu, por dia ───────────────────────────
  await pagina.goto(`${base}/#/historico`, { waitUntil: 'networkidle' });
  await pagina.waitForTimeout(350);
  const historico = await pagina.textContent('main');
  ok('o histórico conta o que aconteceu, agrupado por dia',
    /criou/.test(historico) && /concluiu/.test(historico));
  ok('e avisa que guarda 400 dias, em vez de crescer para sempre',
    /400 dias/.test(historico));

  ok('zero erro de console no percurso', erros.length === 0, [...new Set(erros)].join(' | '));
  await ctx.close();
}

// ═══════════════════════════════════════════════════ 2. a medição ════
console.log('\n=== MEDIÇÃO: 12 larguras × 2 temas ===');
{
  const problemasDeOverflow = [];
  const alvosPequenos = new Map();
  const contrastesRuins = new Map();
  const errosDeConsole = [];

  for (const largura of LARGURAS) {
    for (const tema of ['claro', 'escuro']) {
      const ctx = await navegador.newContext({
        viewport: { width: largura, height: 800 },
        colorScheme: tema === 'escuro' ? 'dark' : 'light',
      });
      const pagina = await ctx.newPage();
      pagina.on('console', (m) => m.type() === 'error' && errosDeConsole.push(`${largura}px ${tema}: ${m.text()}`));
      pagina.on('pageerror', (e) => errosDeConsole.push(`${largura}px ${tema}: ${e.message}`));

      await pagina.goto(base, { waitUntil: 'networkidle' });
      await pagina.waitForSelector('main');

      /*
       * Cada contexto nasce com o banco vazio, então cai no onboarding. Sem
       * pular, TODA a medição seria feita numa tela só — a cobertura encolheria
       * em silêncio, que é o pior jeito de uma bancada falhar.
       */
      const pular = pagina.getByRole('button', { name: 'Pular por enquanto' });
      if (await pular.count()) {
        await pular.click();
        await pagina.waitForTimeout(350);
      }

      for (const rota of ROTAS_MEDIDAS) {
      await pagina.goto(`${base}/#/${rota}`, { waitUntil: 'domcontentloaded' });
      await pagina.waitForSelector('main');
      await pagina.evaluate(() => {
        window.scrollTo(0, 0);
      });
      await pagina.waitForTimeout(120);

      const medida = await pagina.evaluate((min) => {
        const de = document.documentElement;
        const overflow = Math.max(0, de.scrollWidth - de.clientWidth);

        const pequenos = [];
        for (const el of document.querySelectorAll('button, a[href], input, select, textarea, [role="switch"]')) {
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
          // escondido só para leitor de tela: não é alvo de toque de ninguém
          if (cs.clipPath && cs.clipPath !== 'none') continue;
          const b = el.getBoundingClientRect();
          if (b.width === 0 || b.height === 0) continue;

          /*
           * EXCEÇÃO DECLARADA — a grade do mês.
           *
           * Sete colunas de 44px exigem 308px de conteúdo. Num aparelho de
           * 320px, depois das margens, sobram 256px: 36px por coluna. A régua
           * de 44px é fisicamente impossível ali, e rolar um calendário mensal
           * de lado é pior que a célula estreita.
           *
           * Vale então o mínimo da WCAG 2.2 AA (2.5.8): 24×24. A ALTURA
           * continua nos 44px, que é a dimensão que o polegar erra.
           * Isto está aqui escrito, e não escondido num filtro — cap silencioso
           * é bancada que mente.
           */
          const naGradeDoMes = el.classList.contains('agenda-grade-dia');
          const larguraMinima = naGradeDoMes ? 24 : min;
          if (b.width < larguraMinima || b.height < min) {
            pequenos.push({
              sel: el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className
                ? '.' + el.className.trim().split(/\s+/)[0] : ''),
              w: Math.round(b.width), h: Math.round(b.height),
              txt: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 28),
            });
          }
        }

        /*
         * Leitura de cor.
         *
         * O Chrome devolve DOIS formatos: `rgb(23, 24, 18)` com canais de 0 a
         * 255, e `color(srgb 0.96 0.964 0.945 / 0.88)` com canais de 0 a 1 —
         * este último aparece sempre que a folha usa `color-mix`. A primeira
         * versão deste medidor tratava os dois como 0-255 e acusava 1,17:1
         * onde o contraste real era 16:1. Dois falsos positivos, e o defeito
         * era do medidor.
         */
        const lerCor = (texto) => {
          if (!texto) return null;
          const numeros = texto.match(/[\d.]+(?:e-?\d+)?/g);
          if (!numeros || numeros.length < 3) return null;
          const ehZeroAUm = texto.startsWith('color(');
          const escala = ehZeroAUm ? 255 : 1;
          const [r, g, b] = numeros.slice(0, 3).map((v) => Number(v) * escala);
          const a = numeros.length >= 4 ? Number(numeros[3]) : 1;
          return { r, g, b, a };
        };

        /** Cor semitransparente por cima de outra. */
        const sobrepor = (frente, fundo) => ({
          r: frente.r * frente.a + fundo.r * (1 - frente.a),
          g: frente.g * frente.a + fundo.g * (1 - frente.a),
          b: frente.b * frente.a + fundo.b * (1 - frente.a),
          a: 1,
        });

        const luminancia = (cor) => {
          const canal = (v) => {
            const c = v / 255;
            return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
          };
          return 0.2126 * canal(cor.r) + 0.7152 * canal(cor.g) + 0.0722 * canal(cor.b);
        };

        /** Sobe pelos ancestrais compondo as camadas até chegar numa opaca. */
        const fundoDe = (el) => {
          const camadas = [];
          let atual = el;
          while (atual) {
            const cor = lerCor(getComputedStyle(atual).backgroundColor);
            if (cor && cor.a > 0) {
              camadas.push(cor);
              if (cor.a >= 1) break;
            }
            atual = atual.parentElement;
          }
          if (camadas.length === 0) return { r: 255, g: 255, b: 255, a: 1 };
          let resultado = camadas[camadas.length - 1];
          for (let i = camadas.length - 2; i >= 0; i--) resultado = sobrepor(camadas[i], resultado);
          return resultado;
        };

        const paraTexto = (c) =>
          `rgb(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)})`;

        const ruins = [];
        for (const el of document.querySelectorAll('p, span, h1, h2, h3, button, a, li, strong, small, summary')) {
          if (!el.textContent?.trim()) continue;
          if (el.children.length > 0) continue; // só folhas: o texto é dele mesmo
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') continue;
          const b = el.getBoundingClientRect();
          if (b.width === 0 || b.height === 0) continue;

          const corDoTexto = lerCor(cs.color);
          if (!corDoTexto) continue;
          const corDoFundo = fundoDe(el);
          // texto semitransparente também se compõe com o que está atrás
          const textoComposto = corDoTexto.a < 1 ? sobrepor(corDoTexto, corDoFundo) : corDoTexto;

          const lt = luminancia(textoComposto);
          const lf = luminancia(corDoFundo);
          const razao = (Math.max(lt, lf) + 0.05) / (Math.min(lt, lf) + 0.05);

          const tamanho = parseFloat(cs.fontSize);
          const peso = Number(cs.fontWeight) || 400;
          const grande = tamanho >= 24 || (tamanho >= 18.66 && peso >= 700);
          const exigido = grande ? 3 : 4.5;

          if (razao < exigido) {
            ruins.push({
              sel: el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className
                ? '.' + el.className.trim().split(/\s+/)[0] : ''),
              razao: Math.round(razao * 100) / 100,
              exigido,
              txt: el.textContent.trim().slice(0, 24),
              // as cores medidas: sem elas, não dá para saber se o achado é
              // do produto ou do medidor
              cor: paraTexto(textoComposto),
              fundo: paraTexto(corDoFundo),
              tamanho: Math.round(tamanho),
              peso,
            });
          }
        }

        return { overflow, pequenos, ruins };
      }, TOQUE_MIN);

      if (medida.overflow > 0) {
        problemasDeOverflow.push(`${largura}px ${tema} ${rota}: +${medida.overflow}px`);
      }
      for (const p of medida.pequenos) {
        const chave = `${rota}|${p.sel}`;
        if (!alvosPequenos.has(chave)) alvosPequenos.set(chave, { ...p, rota, larguras: new Set() });
        alvosPequenos.get(chave).larguras.add(largura);
      }
      for (const c of medida.ruins) {
        const chave = `${rota}|${c.sel}|${tema}`;
        if (!contrastesRuins.has(chave)) {
          contrastesRuins.set(chave, { ...c, tema, rota, larguras: new Set() });
        }
        contrastesRuins.get(chave).larguras.add(largura);
      }
      }

      await ctx.close();
    }
  }

  const combinacoes = LARGURAS.length * 2 * ROTAS_MEDIDAS.length;
  console.log(`(${combinacoes} combinações: ${LARGURAS.length} larguras × 2 temas × ${ROTAS_MEDIDAS.length} telas)`);

  ok('sem rolagem horizontal em nenhuma tela, em nenhuma largura',
    problemasDeOverflow.length === 0, problemasDeOverflow.slice(0, 5).join(' | '));

  console.log(
    '  exceção declarada: a célula da grade do mês usa o mínimo 24px de largura (WCAG 2.2 AA),' +
      ' porque 7 colunas de 44px não cabem em 320px. A altura segue em 44px.',
  );
  ok(`nenhum alvo de toque abaixo de ${TOQUE_MIN}px`, alvosPequenos.size === 0);
  for (const [, a] of alvosPequenos) {
    console.log(`       [${a.rota}] ${a.sel}  ${a.w}x${a.h}px  "${a.txt}"  (${[...a.larguras].join(', ')}px)`);
  }

  ok('contraste de texto dentro do WCAG AA', contrastesRuins.size === 0);
  for (const [, c] of contrastesRuins) {
    console.log(`       [${c.rota}] ${c.sel} [${c.tema}]  ${c.razao}:1 (mínimo ${c.exigido})  "${c.txt}"`);
    console.log(`           ${c.tamanho}px/${c.peso}  texto ${c.cor}  sobre ${c.fundo}`);
  }

  ok('zero erro de console em toda a varredura',
    errosDeConsole.length === 0, [...new Set(errosDeConsole)].slice(0, 3).join(' | '));
}

await navegador.close();
await servidor.close();

console.log(`\n${falhas.length === 0 ? 'TUDO PASSOU' : `${falhas.length} FALHA(S): ${falhas.join(' · ')}`}`);
process.exit(falhas.length === 0 ? 0 : 1);
