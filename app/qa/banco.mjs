/**
 * Roda o contrato do repositório contra o IndexedDB de verdade.
 *
 * Sobe o Vite (que já é dependência do projeto), abre a página de prova num
 * Chromium e lê o resultado. É a diferença entre "as regras estão certas" —
 * que o Vitest prova em memória — e "a implementação que ela vai usar
 * funciona".
 *
 *   node qa/banco.mjs
 */
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';

// fileURLToPath, e não `.pathname`: o caminho tem espaço ("central-pessoal"), e
// `.pathname` devolve %20, que o esbuild não resolve.
const raizDoApp = fileURLToPath(new URL('..', import.meta.url));

const servidor = await createServer({
  root: raizDoApp,
  server: { port: 0 },
  logLevel: 'error',
});
await servidor.listen();

const porta = servidor.config.server.port ?? servidor.httpServer?.address()?.port;
const endereco = `http://localhost:${porta}/qa/banco/index.html`;

const navegador = await chromium.launch();
const pagina = await navegador.newPage();

const errosDeConsole = [];
pagina.on('console', (m) => m.type() === 'error' && errosDeConsole.push(m.text()));
pagina.on('pageerror', (e) => errosDeConsole.push(`pageerror: ${e.message}`));

await pagina.goto(endereco, { waitUntil: 'load' });
await pagina.waitForFunction(() => window.__resultado !== undefined, { timeout: 30_000 });

const resultado = await pagina.evaluate(() => window.__resultado);
console.log(resultado.texto);

if (errosDeConsole.length) {
  console.log('\n=== ERROS DE CONSOLE ===');
  console.log([...new Set(errosDeConsole)].join('\n'));
}

await navegador.close();
await servidor.close();

const total = resultado.achados.length;
const falhas = resultado.falhas + (errosDeConsole.length > 0 ? 1 : 0);
console.log(`\n${falhas === 0 ? `TUDO PASSOU · ${total} verificações` : `${falhas} FALHA(S) de ${total}`}`);
process.exit(falhas === 0 ? 0 : 1);
