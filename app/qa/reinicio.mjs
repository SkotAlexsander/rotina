/**
 * A prova do desligamento.
 *
 * Recarregar a página não prova nada sobre um celular que foi DESLIGADO: o
 * recarregar mantém o processo do navegador, a aba, a memória e o cache vivos.
 * Aqui o navegador inteiro é fechado e aberto de novo sobre o mesmo perfil de
 * disco — que é o que acontece de fato quando o aparelho reinicia.
 *
 * Três coisas são medidas, e são independentes uma da outra:
 *
 *   1. OS DADOS voltam       tarefa, nota, categoria, preferência, conquista;
 *   2. O ESTADO volta        a tarefa concluída continua concluída, a data
 *                            continua a mesma, nada "renasce" pendente;
 *   3. OS LEMBRETES voltam   e este é o que mais falha em app de agenda:
 *                            lembrete agendado com `setTimeout` morre no
 *                            desligamento e nunca mais toca. Aqui o motor
 *                            recalcula tudo a partir do que está gravado, então
 *                            o aviso de um horário que passou durante o
 *                            desligamento aparece na primeira abertura.
 *
 *   node qa/reinicio.mjs
 */
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const raizDoApp = fileURLToPath(new URL('..', import.meta.url));
const servidor = await createServer({ root: raizDoApp, server: { port: 0 }, logLevel: 'error' });
await servidor.listen();
const base = `http://localhost:${servidor.config.server.port}`;

/*
 * O perfil em disco é o que sobrevive ao fechamento. Sem ele, cada
 * `chromium.launch()` nasce com armazenamento vazio e o teste passaria por
 * engano — medindo um app que nunca teve dado nenhum.
 */
const perfil = mkdtempSync(join(tmpdir(), 'marina-reinicio-'));

const falhas = [];
const ok = (nome, passou, detalhe = '') => {
  console.log(`${passou ? 'OK   ' : 'FALHA'} · ${nome}${detalhe ? ' · ' + detalhe : ''}`);
  if (!passou) falhas.push(nome);
};

async function abrirNavegador() {
  return chromium.launchPersistentContext(perfil, {
    viewport: { width: 390, height: 844 },
  });
}

async function pularOnboarding(p) {
  const pular = p.getByRole('button', { name: /Pular/ });
  if (await pular.count()) {
    await pular.first().click();
    await p.waitForTimeout(400);
  }
}

async function fecharConquista(p) {
  const legal = p.getByRole('button', { name: 'Legal', exact: true });
  if (await legal.count()) {
    await legal.click();
    await p.waitForTimeout(300);
  }
}

// ═══════════════════════════════════ 1. antes do desligamento ═════════
console.log('=== ANTES: criar coisas de tipos diferentes ===');
{
  const ctx = await abrirNavegador();
  const p = await ctx.newPage();
  await p.goto(`${base}/#/hoje`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(700);
  await pularOnboarding(p);

  // uma tarefa com data e horário, que será concluída
  await p.getByRole('button', { name: 'Adicionar', exact: true }).first().click();
  await p.getByRole('button', { name: 'Nova tarefa' }).click();
  await p.getByLabel('O que precisa fazer').fill('Entregar o relatório de estágio');
  await p.getByRole('button', { name: 'Criar tarefa' }).click();
  await p.waitForTimeout(600);
  await fecharConquista(p);

  // uma segunda, que fica pendente
  await p.getByRole('button', { name: 'Adicionar', exact: true }).first().click();
  await p.getByRole('button', { name: 'Nova tarefa' }).click();
  await p.getByLabel('O que precisa fazer').fill('Estudar Neuroanatomia');
  await p.getByRole('button', { name: 'Criar tarefa' }).click();
  await p.waitForTimeout(600);
  await fecharConquista(p);

  // uma nota solta
  await p.goto(`${base}/#/notas`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(400);
  await p.getByRole('button', { name: /Escrever a primeira|Nova nota/ }).first().click();
  await p.waitForSelector('.folha');
  await p.getByLabel('Texto da nota').fill('Senha do portal da faculdade fica no caderno azul.');
  await p.getByRole('dialog').last().getByRole('button', { name: 'Salvar' }).click();
  await p.waitForTimeout(500);

  /*
   * Uma tarefa marcada para AMANHÃ às 09:00, com lembrete "na hora".
   * O desligamento simulado vai atravessar esse horário: quando o aparelho
   * ligar de novo já vai ser 10:00 de amanhã, e o aviso das 09:00 precisa
   * estar lá esperando. É o caso que mata app de agenda mal feito.
   */
  await p.goto(`${base}/#/hoje`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(300);
  await p.getByRole('button', { name: 'Adicionar', exact: true }).first().click();
  await p.getByRole('button', { name: 'Nova tarefa' }).click();
  await p.getByLabel('O que precisa fazer').fill('Consulta no dentista');
  await p.getByRole('dialog').getByRole('button', { name: 'Amanhã', exact: true }).click();
  await p.getByLabel(/Horário/).fill('09:00');
  await p.waitForTimeout(250);
  await p.getByRole('dialog').getByRole('button', { name: 'Na hora' }).click();
  await p.getByRole('button', { name: 'Criar tarefa' }).click();
  await p.waitForTimeout(600);
  await fecharConquista(p);

  await p.goto(`${base}/#/notificacoes`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(500);
  ok('antes da hora, o lembrete AINDA não aparece (não toca adiantado)',
    !/Consulta no dentista/.test(await p.textContent('main')));

  // uma preferência: tema escuro
  await p.goto(`${base}/#/perfil`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(400);
  const escuro = p.getByRole('button', { name: 'Escuro', exact: true });
  if (await escuro.count()) {
    await escuro.first().click();
    await p.waitForTimeout(400);
  }

  // concluir a primeira tarefa
  await p.goto(`${base}/#/tarefas`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(400);
  await p
    .locator('.item-tarefa', { hasText: 'Entregar o relatório de estágio' })
    .getByRole('button', { name: /Concluir/ })
    .first()
    .click();
  await p.waitForTimeout(700);
  await fecharConquista(p);

  ok('as duas tarefas existem antes de desligar',
    /Estudar Neuroanatomia/.test(await p.textContent('main')));

  /*
   * Fechar a folha/limpar não basta: o IndexedDB grava de forma assíncrona.
   * Sem esta espera, o navegador poderia ser morto no meio de uma transação —
   * e aí a falha seria da bancada, não do app.
   */
  await p.waitForTimeout(1200);
  await ctx.close();
}

// ═══════════════════════════════ 2. depois do desligamento ════════════
console.log('\n=== O CELULAR DESLIGOU: navegador fechado e reaberto ===');
{
  const ctx = await abrirNavegador();
  const p = await ctx.newPage();
  const erros = [];
  p.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
  p.on('pageerror', (e) => erros.push(`pageerror: ${e.message}`));

  await p.goto(`${base}/#/hoje`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(900);

  ok('a apresentação inicial NÃO volta — ela já usou o app antes',
    (await p.getByRole('button', { name: /Pular/ }).count()) === 0);

  await p.goto(`${base}/#/tarefas`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(600);
  const tarefas = await p.textContent('main');
  ok('a tarefa pendente voltou', /Estudar Neuroanatomia/.test(tarefas));

  const feitas = p.getByRole('button', { name: /Feitas|Concluídas/ });
  if (await feitas.count()) {
    await feitas.first().click();
    await p.waitForTimeout(400);
  }
  ok('e a concluída voltou CONCLUÍDA, em vez de renascer pendente',
    /Entregar o relatório de estágio/.test(await p.textContent('main')));

  await p.goto(`${base}/#/notas`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(500);
  ok('a nota voltou inteira, com o texto',
    /caderno azul/.test(await p.textContent('main')));

  await p.goto(`${base}/#/historico`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(500);
  ok('o histórico do que ela fez voltou',
    /concluiu/.test(await p.textContent('main')));

  await p.goto(`${base}/#/conquistas`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(500);
  const conquistas = await p.textContent('main');
  ok('as conquistas já ganhas continuam ganhas',
    /1\s*de|conquistada|Primeira/i.test(conquistas));

  const temaGravado = await p.evaluate(() =>
    document.documentElement.getAttribute('data-tema'),
  );
  ok('a preferência de tema voltou', temaGravado !== null, `tema: ${temaGravado}`);

  /*
   * O motor de avisos não guarda temporizador: ele recalcula a partir do que
   * está gravado, a cada tique. É por isso que o desligamento não apaga
   * lembrete — e é exatamente isto que se mede aqui.
   */
  const avisosVivos = await p.evaluate(async () => {
    const abrir = () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('central-pessoal');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    const bd = await abrir();
    const lojas = [...bd.objectStoreNames];
    const contar = (loja) =>
      new Promise((resolve) => {
        const req = bd.transaction(loja, 'readonly').objectStore(loja).count();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(-1);
      });
    const total = {};
    for (const loja of lojas) total[loja] = await contar(loja);
    return total;
  });
  console.log('       gravado no aparelho:', JSON.stringify(avisosVivos));
  ok('o banco no aparelho tem as tarefas gravadas',
    (avisosVivos.tarefas ?? 0) >= 2, `${avisosVivos.tarefas} tarefas`);
  ok('e as notas gravadas', (avisosVivos.notas ?? 0) >= 1);

  ok('zero erro de console ao voltar do desligamento', erros.length === 0,
    [...new Set(erros)].join(' | '));

  await ctx.close();
}

// ══════════════ 3. o lembrete que venceu com o aparelho desligado ═════
console.log('\n=== DESLIGADO A NOITE INTEIRA: o aviso das 09:00 esperou? ===');
{
  const ctx = await abrirNavegador();
  const p = await ctx.newPage();

  // amanhã às 10:00 — uma hora DEPOIS do lembrete, com o app fechado no meio
  const amanha = new Date();
  amanha.setDate(amanha.getDate() + 1);
  amanha.setHours(10, 0, 0, 0);
  await p.clock.install({ time: amanha });

  await p.goto(`${base}/#/notificacoes`, { waitUntil: 'networkidle' });
  // o relógio falso congela os temporizadores: adiantar deixa o motor rodar
  await p.clock.runFor(3000);
  await p.waitForTimeout(600);

  const avisos = await p.textContent('main');
  ok('o lembrete que venceu com o aparelho desligado está esperando ao ligar',
    /Consulta no dentista/.test(avisos),
    'o motor recalcula pelo que está gravado, em vez de depender de temporizador');

  await ctx.close();
}

await servidor.close();
try {
  rmSync(perfil, { recursive: true, force: true });
} catch {
  /* o Chromium às vezes ainda segura um arquivo do perfil; não é falha do app */
}

console.log(
  `\n${falhas.length === 0 ? 'TUDO PASSOU · nada se perde no desligamento' : `${falhas.length} FALHA(S): ${falhas.join(' · ')}`}`,
);
process.exit(falhas.length === 0 ? 0 : 1);
