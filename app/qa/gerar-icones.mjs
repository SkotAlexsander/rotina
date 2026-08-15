/**
 * Gera os PNG do manifest a partir do SVG (fonte única do ícone).
 * Roda sob demanda, não no build: o ícone muda uma vez por ano.
 *
 *   node qa/gerar-icones.mjs
 */
import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const pastaIcones = join(raiz, 'public', 'icones');

const svg = await readFile(join(pastaIcones, 'icone.svg'), 'utf8');

// A versão "maskable" perde as bordas para o recorte do sistema, então vai
// sem cantos arredondados e com o conteúdo dentro da zona segura (círculo de
// 80% da largura), que é o que a especificação exige.
const svgMascara = svg
  .replace('rx="114"', 'rx="0"')
  .replace(
    '<circle cx="256"',
    '<g transform="translate(256 256) scale(0.78) translate(-256 -256)"><circle cx="256"',
  )
  .replace('</svg>', '</g></svg>');

const alvos = [
  { arquivo: 'icone-192.png', tamanho: 192, fonte: svg },
  { arquivo: 'icone-512.png', tamanho: 512, fonte: svg },
  { arquivo: 'icone-mascara.png', tamanho: 512, fonte: svgMascara },
];

const navegador = await chromium.launch();
for (const alvo of alvos) {
  const pagina = await navegador.newPage({
    viewport: { width: alvo.tamanho, height: alvo.tamanho },
    deviceScaleFactor: 1,
  });
  await pagina.setContent(
    `<style>html,body{margin:0;padding:0;background:transparent}
     svg{width:${alvo.tamanho}px;height:${alvo.tamanho}px;display:block}</style>${alvo.fonte}`,
  );
  const png = await pagina.screenshot({ omitBackground: true });
  await writeFile(join(pastaIcones, alvo.arquivo), png);
  await pagina.close();
  console.log(`${alvo.arquivo}  ${alvo.tamanho}x${alvo.tamanho}  ${(png.length / 1024).toFixed(1)} KB`);
}
await navegador.close();
