// Prova COMPORTAMENTAL dos defeitos do protótipo (não leitura de código).
import { chromium } from 'playwright';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

/*
 * O protótipo é material de trabalho do autor e não está no repositório.
 * Sem ele, o script diz isso e sai — em vez de estourar num `page.goto` de
 * arquivo inexistente, que dá um erro de rede sobre uma coisa que não é rede.
 */
const RAIZ = join(fileURLToPath(new URL('../../..', import.meta.url)));
const CAMINHO = join(RAIZ, 'central-pessoal-inteligente.html');
if (!existsSync(CAMINHO)) {
  console.log('NÃO FOI POSSÍVEL VALIDAR: o protótipo original não está neste repositório.');
  console.log(`Esperado em: ${CAMINHO}`);
  console.log('Ver qa/auditoria-prototipo/LEIA.md.');
  process.exit(3);
}

const ALVO = pathToFileURL(CAMINHO).href;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const linha = (nome, resultado, detalhe) => console.log(`${resultado ? 'CONFIRMADO' : 'nao reproduz'} · ${nome}${detalhe ? ' · ' + detalhe : ''}`);

await page.goto(ALVO, { waitUntil: 'load' });

// 1. Persistência: cria tarefa, recarrega, procura
await page.evaluate(() => window.addTaskFinal('PROVA-PERSISTENCIA', 'hoje', '', 'normal'));
const antes = await page.evaluate(() => state.tasks.some(t => t.title === 'PROVA-PERSISTENCIA'));
await page.reload({ waitUntil: 'load' });
const depois = await page.evaluate(() => state.tasks.some(t => t.title === 'PROVA-PERSISTENCIA'));
linha('nada é salvo: recarregar apaga o que foi criado', antes && !depois, `antes=${antes} depois=${depois}`);

// 2. Tema não sobrevive ao reload
await page.evaluate(() => window.setTheme('dark'));
const temaAntes = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
await page.reload({ waitUntil: 'load' });
const temaDepois = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
linha('a escolha de tema não sobrevive ao reload', temaAntes === 'dark' && temaDepois !== 'dark', `${temaAntes} -> ${temaDepois}`);

// 3. Assistente devolve o mesmo resultado para qualquer entrada
await page.evaluate(() => { window.switchView('ia'); document.querySelector('#iaInput').value = 'xyzzy plugh nada a ver com nada'; window.runAssistant(); });
await page.waitForTimeout(900);
const respostaIa = await page.evaluate(() => document.querySelector('#iaResult').innerText.replace(/\s+/g, ' ').trim());
linha('o Assistente ignora a entrada e devolve resposta fixa', /Encontrei 3 atividades/.test(respostaIa) && /Academia/.test(respostaIa), respostaIa.slice(0, 80));

// 4. Progresso descolado dos dados
await page.reload({ waitUntil: 'load' });
const prog = await page.evaluate(() => {
  const concl = state.tasks.filter(t => t.status === 'done').length, tot = state.tasks.length;
  return { mostrado: state.progress, real: Math.round(concl / tot * 100), concl, tot };
});
linha('o "Progresso do dia" não vem das tarefas', prog.mostrado !== prog.real, `mostra ${prog.mostrado}% · real ${prog.concl}/${prog.tot} = ${prog.real}%`);

// 5. A saudação sorteia a cada render: concluir tarefa troca o texto do cabeçalho
const saud1 = await page.evaluate(() => document.querySelector('#heroGreet').textContent);
let trocou = false;
for (let i = 0; i < 12 && !trocou; i++) {
  await page.evaluate(() => window.toggleTask(3));
  const s = await page.evaluate(() => document.querySelector('#heroGreet').textContent);
  if (s !== saud1) trocou = true;
}
linha('concluir/reabrir tarefa re-sorteia a saudação do topo', trocou, `"${saud1}"`);

// 6. Conflito só pega horário idêntico (não pega sobreposição)
await page.reload({ waitUntil: 'load' });
const conflito = await page.evaluate(() => ({ igual: !!window.findClash('08:00'), sobreposto: !!window.findClash('08:30') }));
linha('conflito só detecta horário exatamente igual', conflito.igual && !conflito.sobreposto, `08:00 -> ${conflito.igual} · 08:30 (durante a aula) -> ${conflito.sobreposto}`);

// 7. Calendário: outro dia sempre vazio, e o mês não mostra nada
const outroDia = await page.evaluate(() => { window.switchView('calendario'); window.selectDay(1); return document.querySelector('#dayAgenda').innerText.replace(/\s+/g, ' ').trim(); });
linha('qualquer outro dia do calendário mostra estado vazio fixo', /livre/i.test(outroDia), outroDia.slice(0, 60));
const mesInterativo = await page.evaluate(() => document.querySelectorAll('#monthGrid button, #monthGrid [onclick]').length);
linha('nenhum dia do calendário mensal é clicável', mesInterativo === 0, `${mesInterativo} elementos clicáveis na grade do mês`);

// 8. Projeto sem tarefas -> NaN%
const nan = await page.evaluate(() => {
  state.projetos.push({ id: 99, name: 'Projeto vazio', desc: 'sem tarefas', deadline: 'sem prazo', tasks: [] });
  window.renderProjetos();
  return document.querySelector('#projetosList').innerText.includes('NaN');
});
linha('projeto sem tarefas mostra "NaN%"', nan);

// 9. Faixas roláveis horizontalmente (confirma que o "overflow" medido é scroll de propósito)
const scrollX = await page.evaluate(() => {
  const t = document.querySelector('.tabs'), w = document.querySelector('.week-strip');
  const g = el => el ? getComputedStyle(el).overflowX : 'sem elemento';
  return { tabs: g(t), week: g(w) };
});
console.log(`contexto · overflow-x das faixas: .tabs=${scrollX.tabs} .week-strip=${scrollX.week}`);

// 10. Contagens do Perfil são fixas
const perfil = await page.evaluate(() => { window.switchView('perfil'); return document.querySelector('.profile-stats').innerText.replace(/\s+/g, ' ').trim(); });
linha('o Perfil mostra números fixos e o nome errado', /124/.test(perfil), perfil.slice(0, 70));

await browser.close();
