// Mede o protótipo atual da Central Pessoal Inteligente num Chromium real.
// Roda de dentro do repo mestre (que tem o playwright instalado).
import { chromium } from 'playwright';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

// o protótipo não está no repositório — ver qa/auditoria-prototipo/LEIA.md
const CAMINHO = join(fileURLToPath(new URL('../../..', import.meta.url)), 'central-pessoal-inteligente.html');
if (!existsSync(CAMINHO)) {
  console.log('NÃO FOI POSSÍVEL VALIDAR: o protótipo original não está neste repositório.');
  console.log(`Esperado em: ${CAMINHO}`);
  process.exit(3);
}

const ALVO = pathToFileURL(CAMINHO).href;
const LARGURAS = [320, 360, 375, 390, 414, 480, 768, 834, 1024, 1280, 1440, 1920];
const VIEWS = ['dashboard', 'meudia', 'inbox', 'tarefas', 'calendario', 'projetos', 'foco', 'conquistas', 'ia', 'perfil'];
const TEMAS = ['light', 'dark'];

const browser = await chromium.launch();
const achados = [];
const erros = [];

for (const w of LARGURAS) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') erros.push(`${w}px · console: ${m.text()}`); });
  page.on('pageerror', e => erros.push(`${w}px · pageerror: ${e.message}`));
  await page.goto(ALVO, { waitUntil: 'load' });

  for (const tema of TEMAS) {
    await page.evaluate(t => window.setTheme(t), tema);
    for (const v of VIEWS) {
      await page.evaluate(view => window.switchView(view), v);
      await page.waitForTimeout(40);

      const r = await page.evaluate((largura) => {
        const out = { overflowDoc: 0, culpados: [], alvosPequenos: [], contraste: [] };
        const de = document.documentElement;
        out.overflowDoc = Math.max(0, de.scrollWidth - de.clientWidth);

        // elementos que passam da borda direita da viewport
        for (const el of document.querySelectorAll('body *')) {
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed') continue;
          const b = el.getBoundingClientRect();
          if (b.width === 0 && b.height === 0) continue;
          const excesso = Math.round(b.right - largura);
          if (excesso > 1) {
            out.culpados.push({ sel: el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''), excesso });
          }
        }
        // alvos de toque abaixo de 44x44 (WCAG 2.5.5 / iOS HIG)
        for (const el of document.querySelectorAll('button, a, input, [role="button"]')) {
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') continue;
          const b = el.getBoundingClientRect();
          if (b.width === 0 || b.height === 0) continue;
          if (b.width < 44 || b.height < 44) {
            out.alvosPequenos.push({
              sel: el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/)[0] : ''),
              w: Math.round(b.width), h: Math.round(b.height),
              txt: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 24),
            });
          }
        }
        return out;
      }, w);

      if (r.overflowDoc > 0 || r.culpados.length) {
        achados.push({ w, tema, view: v, overflow: r.overflowDoc, culpados: r.culpados.slice(0, 6) });
      }
      if (r.alvosPequenos.length && w <= 480) {
        // só reporta alvo pequeno em largura de celular, e deduplicado por seletor
        const dedup = new Map();
        for (const a of r.alvosPequenos) if (!dedup.has(a.sel)) dedup.set(a.sel, a);
        achados.push({ w, tema, view: v, alvos: [...dedup.values()] });
      }
    }
  }
  await ctx.close();
}

await browser.close();

// ---- relatório ----
const overflow = achados.filter(a => a.overflow !== undefined);
const alvos = achados.filter(a => a.alvos);

console.log('=== OVERFLOW HORIZONTAL ===');
if (!overflow.length) console.log('nenhum · 0px em todas as larguras/telas/temas');
for (const a of overflow) {
  console.log(`${a.w}px · ${a.tema} · ${a.view} · doc +${a.overflow}px`);
  for (const c of a.culpados) console.log(`    ${c.sel}  (+${c.excesso}px)`);
}

console.log('\n=== ALVOS DE TOQUE < 44px (só <=480px) ===');
const porSel = new Map();
for (const a of alvos) for (const t of a.alvos) {
  const k = t.sel;
  if (!porSel.has(k)) porSel.set(k, { ...t, telas: new Set() });
  porSel.get(k).telas.add(`${a.w}/${a.view}`);
}
if (!porSel.size) console.log('nenhum');
for (const [sel, t] of porSel) console.log(`${sel}  ${t.w}x${t.h}px  "${t.txt}"  (${t.telas.size} ocorrências)`);

console.log('\n=== ERROS DE CONSOLE ===');
console.log(erros.length ? [...new Set(erros)].join('\n') : 'nenhum');
