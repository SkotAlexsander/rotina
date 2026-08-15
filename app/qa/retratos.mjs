/**
 * Retratos das telas — para olhar, não para aprovar.
 *
 * Sobe o app, preenche com uma semana realista de estudante de medicina e
 * fotografa cada tela nos dois temas, na largura de celular. Serve para a
 * conversa sobre o VISUAL, que é a única coisa que bancada nenhuma decide.
 *
 *   node qa/retratos.mjs
 *
 * As imagens saem em `qa/saida/` (ignorado pelo git).
 */
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

const raizDoApp = fileURLToPath(new URL('..', import.meta.url));
const saida = join(raizDoApp, 'qa', 'saida');

const LARGURA = 390;
const ALTURA = 844;

const TELAS = [
  { rota: 'hoje', nome: '01-hoje' },
  { rota: 'tarefas', nome: '02-tarefas' },
  { rota: 'agenda', nome: '03-agenda' },
  { rota: 'inbox', nome: '04-caixa-de-entrada' },
  { rota: 'entender', nome: '05-escrever-solto' },
  { rota: 'notas', nome: '06-notas' },
  { rota: 'datas', nome: '07-datas-importantes' },
  { rota: 'projetos', nome: '08-projetos' },
  { rota: 'foco', nome: '09-modo-foco' },
  { rota: 'conquistas', nome: '10-conquistas' },
  { rota: 'estatisticas', nome: '11-progresso' },
  { rota: 'historico', nome: '12-historico' },
  { rota: 'notificacoes', nome: '13-avisos' },
  { rota: 'busca', nome: '14-busca' },
  { rota: 'perfil', nome: '15-perfil' },
];

await rm(saida, { recursive: true, force: true });
await mkdir(saida, { recursive: true });

const servidor = await createServer({ root: raizDoApp, server: { port: 0 }, logLevel: 'error' });
await servidor.listen();
const base = `http://localhost:${servidor.config.server.port}`;

const navegador = await chromium.launch();

for (const tema of ['claro', 'escuro']) {
  const ctx = await navegador.newContext({
    viewport: { width: LARGURA, height: ALTURA },
    colorScheme: tema === 'escuro' ? 'dark' : 'light',
    deviceScaleFactor: 2, // retina: o texto fica legível na imagem
  });
  const pagina = await ctx.newPage();

  await pagina.goto(base, { waitUntil: 'networkidle' });
  await pagina.waitForSelector('main');

  // ── onboarding ─────────────────────────────────────────────────────
  await pagina.screenshot({ path: join(saida, `${tema}-00-primeira-abertura.png`) });

  await pagina.getByRole('button', { name: 'Continuar' }).click();
  await pagina.getByRole('button', { name: 'Continuar' }).click();
  await pagina.getByRole('button', { name: 'Continuar' }).click();
  await pagina.getByRole('button', { name: 'Personalizar' }).click();
  await pagina.getByLabel('Como você quer ser chamada').fill('Marina');
  await pagina.getByLabel('O que você faz (opcional)').fill('Estudante de medicina');
  await pagina.getByRole('button', { name: 'Começar' }).click();
  await pagina.waitForTimeout(500);

  // ── uma semana de verdade ──────────────────────────────────────────
  await semear(pagina);
  await pagina.waitForTimeout(700);

  for (const t of TELAS) {
    await pagina.goto(`${base}/#/${t.rota}`, { waitUntil: 'domcontentloaded' });
    await pagina.waitForSelector('main');
    await pagina.waitForTimeout(450);
    await fecharComemoracao(pagina);
    /*
     * Dispensa os avisos flutuantes antes de fotografar.
     *
     * Não é maquiagem: eles têm `position: fixed`, e numa captura de página
     * inteira o Chromium os desenha na posição da JANELA — o que no retrato
     * aparece como se estivessem por cima do meio do calendário. O que a
     * pessoa vê no app é diferente do que a foto mostraria.
     */
    await dispensarAvisos(pagina);
    await pagina.screenshot({ path: join(saida, `${tema}-${t.nome}.png`), fullPage: true });
    console.log(`${tema}/${t.nome}`);
  }

  await ctx.close();
}

await navegador.close();
await servidor.close();
console.log(`\n${TELAS.length * 2 + 2} imagens em ${saida}`);

/**
 * Preenche o app pela própria interface, e não escrevendo no banco por baixo.
 * Passar por onde a pessoa passa é o que faz o retrato ser do produto, e não
 * de um estado que só o teste sabe montar.
 */
async function semear(pagina) {
  const hoje = await pagina.evaluate(() => {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  });

  const frases = [
    'Amanhã revisar Fisiologia Renal às 19h por 2 horas',
    'Toda segunda tenho aula de Anatomia às 8',
    'Me lembre de entregar o relatório do estágio quinta',
    'Estudar para a prova de Farmacologia',
    'Comprar o Netter',
  ];

  await pagina.goto(`${pagina.url().split('#')[0]}#/entender`, { waitUntil: 'domcontentloaded' });
  await pagina.waitForSelector('main');
  await pagina.getByLabel('Escreva do jeito que você pensa').fill(frases.join('. '));
  await pagina.waitForTimeout(400);
  await pagina.getByRole('button', { name: /Ver as \d+ atividades/ }).click();
  await pagina.waitForTimeout(300);
  await pagina.getByRole('button', { name: /^Criar \d+ ite/ }).click();
  await pagina.waitForTimeout(600);

  // duas coisas de hoje, para o progresso não ficar em zero
  await pagina.goto(`${pagina.url().split('#')[0]}#/hoje`, { waitUntil: 'domcontentloaded' });
  await criarTarefa(pagina, 'Resumo do capítulo 12', hoje);
  await criarTarefa(pagina, 'Responder a monitora', hoje);
  await fecharComemoracao(pagina);

  // conclui uma, para o progresso e a conquista aparecerem
  const marcar = pagina.getByRole('button', { name: /^Concluir "Responder a monitora"/ });
  if (await marcar.count()) {
    await marcar.click();
    await pagina.waitForTimeout(500);
    await fecharComemoracao(pagina);
  }

  // um projeto com prazo
  await pagina.goto(`${pagina.url().split('#')[0]}#/projetos`, { waitUntil: 'domcontentloaded' });
  await pagina.waitForSelector('main');
  const criar = pagina.getByRole('button', { name: /Criar projeto|Novo projeto/ }).first();
  await criar.click();
  await pagina.waitForSelector('.folha');
  await pagina.getByLabel('Nome do projeto').fill('TCC — Cardiologia');
  await pagina.getByLabel('Do que se trata (opcional)').fill('Revisão sistemática sobre insuficiência cardíaca.');
  await pagina.getByRole('dialog').getByRole('button', { name: 'Criar projeto' }).click();
  await pagina.waitForTimeout(500);
  await fecharComemoracao(pagina);

  // uma anotação solta na caixa de entrada
  await pagina.goto(`${pagina.url().split('#')[0]}#/inbox`, { waitUntil: 'domcontentloaded' });
  await pagina.waitForSelector('main');
  await pagina.getByLabel('O que você não quer esquecer').fill('Ver o vídeo do professor sobre ECG');
  await pagina.getByRole('button', { name: 'Anotar' }).click();
  await pagina.waitForTimeout(400);
}

async function criarTarefa(pagina, titulo, data) {
  await pagina.waitForSelector('main');
  const adicionar = pagina.getByRole('button', { name: 'Adicionar', exact: true }).first();
  await adicionar.click();
  await pagina.getByRole('button', { name: 'Nova tarefa' }).click();
  await pagina.getByLabel('O que precisa fazer').fill(titulo);
  await pagina.getByRole('button', { name: 'Criar tarefa' }).click();
  await pagina.waitForTimeout(400);
  void data;
}

async function fecharComemoracao(pagina) {
  const legal = pagina.getByRole('button', { name: 'Legal', exact: true });
  if (await legal.count()) {
    await legal.click();
    await pagina.waitForTimeout(250);
  }
}

async function dispensarAvisos(pagina) {
  for (let i = 0; i < 6; i++) {
    const x = pagina.getByRole('button', { name: 'Dispensar aviso' });
    if ((await x.count()) === 0) break;
    await x.first().click();
    await pagina.waitForTimeout(120);
  }
  await pagina.waitForTimeout(200);
}
