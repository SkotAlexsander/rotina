/**
 * Verificação de fumaça: o que foi construído abre mesmo?
 *
 * Sobe o `dist/` num servidor local e confere, em Chromium real:
 *   - a página monta e mostra conteúdo
 *   - zero erro de console e zero erro de página
 *   - nenhuma requisição sai para fora da máquina (tipografia é local)
 *   - o tema escuro entra antes da primeira pintura, sem lampejo branco
 *   - o manifest e os ícones respondem 200
 *
 *   node qa/fumaca.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.map': 'application/json',
};

const servidor = createServer(async (req, res) => {
  const caminho = decodeURIComponent((req.url ?? '/').split('?')[0]);
  const arquivo = join(raiz, normalize(caminho === '/' ? '/index.html' : caminho));
  if (!arquivo.startsWith(raiz)) {
    res.writeHead(403).end();
    return;
  }
  try {
    const dados = await readFile(arquivo);
    res.writeHead(200, { 'content-type': TIPOS[extname(arquivo)] ?? 'application/octet-stream' });
    res.end(dados);
  } catch {
    res.writeHead(404).end('nao encontrado');
  }
});

await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
const porta = servidor.address().port;
const base = `http://127.0.0.1:${porta}`;

const falhas = [];
const ok = (nome, condicao, detalhe = '') => {
  console.log(`${condicao ? 'OK  ' : 'FALHA'} · ${nome}${detalhe ? ' · ' + detalhe : ''}`);
  if (!condicao) falhas.push(nome);
};

const navegador = await chromium.launch();

// ── 1. carrega limpo? ──────────────────────────────────────────────────────
{
  const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 } });
  const pagina = await ctx.newPage();
  const errosConsole = [];
  const requisicoesExternas = [];
  pagina.on('console', (m) => m.type() === 'error' && errosConsole.push(m.text()));
  pagina.on('pageerror', (e) => errosConsole.push(`pageerror: ${e.message}`));
  pagina.on('request', (r) => {
    if (!r.url().startsWith(base) && !r.url().startsWith('data:')) requisicoesExternas.push(r.url());
  });

  await pagina.goto(base, { waitUntil: 'networkidle' });

  const texto = (await pagina.textContent('body'))?.trim() ?? '';
  ok('a página monta e mostra conteúdo', texto.length > 20, `${texto.length} caracteres`);
  ok('zero erro de console', errosConsole.length === 0, errosConsole.join(' | '));
  ok('nada é buscado fora da máquina', requisicoesExternas.length === 0, requisicoesExternas.join(' | '));

  const overflow = await pagina.evaluate(() => {
    const de = document.documentElement;
    return Math.max(0, de.scrollWidth - de.clientWidth);
  });
  ok('sem rolagem horizontal em 390px', overflow === 0, `${overflow}px`);

  const fonte = await pagina.evaluate(() =>
    getComputedStyle(document.body).fontFamily.includes('Plus Jakarta Sans'));
  ok('a tipografia local está aplicada', fonte);

  await ctx.close();
}

// ── 2. o tema escuro entra antes da primeira pintura? ──────────────────────
for (const esquema of ['dark', 'light']) {
  const ctx = await navegador.newContext({ colorScheme: esquema });
  const pagina = await ctx.newPage();
  await pagina.goto(base, { waitUntil: 'domcontentloaded' });
  const tema = await pagina.getAttribute('html', 'data-tema');
  const esperado = esquema === 'dark' ? 'escuro' : 'claro';
  ok(`tema do sistema "${esquema}" vira "${esperado}" já no HTML`, tema === esperado, `data-tema=${tema}`);

  const fundo = await pagina.evaluate(() => getComputedStyle(document.body).backgroundColor);
  ok(`o fundo do tema ${esperado} não é transparente`, fundo !== 'rgba(0, 0, 0, 0)', fundo);
  await ctx.close();
}

// ── 3. o service worker abre o app SEM REDE? ───────────────────────────────
{
  const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 } });
  const pagina = await ctx.newPage();

  await pagina.goto(base, { waitUntil: 'networkidle' });

  const registrou = await pagina.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return 'sem suporte';
    try {
      const r = await navigator.serviceWorker.ready;
      return r.active ? 'ativo' : 'registrado sem ativar';
    } catch (e) {
      return `falhou: ${String(e)}`;
    }
  });
  ok('o service worker registra e ativa', registrou === 'ativo', registrou);

  // dá uma volta para a casca entrar no cache antes de cortar a rede
  await pagina.reload({ waitUntil: 'networkidle' });
  await pagina.waitForTimeout(500);

  await ctx.setOffline(true);
  let abriuSemRede = false;
  let textoOffline = '';
  try {
    await pagina.reload({ waitUntil: 'domcontentloaded' });
    await pagina.waitForSelector('#raiz', { timeout: 8000 });
    await pagina.waitForTimeout(600);
    textoOffline = (await pagina.textContent('body'))?.trim() ?? '';
    abriuSemRede = textoOffline.length > 20;
  } catch (e) {
    textoOffline = String(e).slice(0, 80);
  }
  ok('o aplicativo abre SEM REDE', abriuSemRede, `${textoOffline.length} caracteres`);

  await ctx.setOffline(false);
  await ctx.close();
}

// ── 4. manifest e ícones respondem? ────────────────────────────────────────
{
  const ctx = await navegador.newContext();
  const pagina = await ctx.newPage();
  await pagina.goto(base);
  const manifest = await pagina.evaluate(async (b) => {
    const r = await fetch(`${b}/manifest.webmanifest`);
    return { status: r.status, corpo: r.ok ? await r.json() : null };
  }, base);
  ok('o manifest responde 200 e é JSON válido', manifest.status === 200 && manifest.corpo !== null);

  const icones = manifest.corpo?.icons?.map((i) => i.src) ?? [];
  for (const src of icones) {
    const status = await pagina.evaluate(async (u) => (await fetch(u)).status, `${base}/${src.replace('./', '')}`);
    ok(`ícone ${src} responde 200`, status === 200, `HTTP ${status}`);
  }
  await ctx.close();
}

await navegador.close();
servidor.close();

console.log(`\n${falhas.length === 0 ? 'TUDO PASSOU' : `${falhas.length} FALHA(S): ${falhas.join(', ')}`}`);
process.exit(falhas.length === 0 ? 0 : 1);
