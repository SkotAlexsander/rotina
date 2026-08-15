/**
 * Os ícones do aplicativo Android, a partir do MESMO SVG do app web.
 *
 * O Capacitor entrega o projeto com o logo dele nos `mipmap`. Publicar assim
 * põe a marca de uma ferramenta de build na tela inicial do celular dela.
 *
 * Gera três coisas, e cada uma existe por um motivo diferente:
 *
 *  1. `ic_launcher` / `ic_launcher_round` — o ícone clássico, em 5 densidades.
 *  2. `ic_launcher_foreground` — a camada de frente do **ícone adaptativo**
 *     (Android 8+), que o sistema recorta no formato da marca do fabricante.
 *     O conteúdo precisa caber na zona segura: o recorte come até 1/3 da
 *     largura, e um ícone desenhado até a borda perde pedaço.
 *  3. `ic_stat_icone` — o **ícone da barra de status**, que o Android desenha
 *     como SILHUETA: tudo que não é transparente vira branco. Um ícone
 *     colorido vira um quadrado branco sólido na barra — por isso este é
 *     desenhado à parte, só com o traço.
 *
 *   node qa/gerar-icones-android.mjs
 */
import { chromium } from 'playwright';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const res = join(raiz, 'android', 'app', 'src', 'main', 'res');
const svg = await readFile(join(raiz, 'public', 'icones', 'icone.svg'), 'utf8');

/** As 5 densidades do Android e o lado do ícone em cada uma. */
const DENSIDADES = [
  ['mdpi', 48],
  ['hdpi', 72],
  ['xhdpi', 96],
  ['xxhdpi', 144],
  ['xxxhdpi', 192],
];

/*
 * A camada de frente do ícone adaptativo mede 108dp, mas só os 72dp do meio
 * são garantidos: o resto é margem de recorte. Daí a escala de 0,58 — o
 * desenho inteiro cabe no círculo seguro em qualquer formato de máscara.
 */
const frente = svg
  .replace('<rect width="512" height="512" rx="114" fill="#2F6B5C"/>', '')
  .replace(
    '<circle cx="256"',
    '<g transform="translate(256 256) scale(0.58) translate(-256 -256)"><circle cx="256"',
  )
  .replace('</svg>', '</g></svg>');

/*
 * O ícone da barra de status: só o traço, em branco, sem fundo. O Android
 * ignora a cor e usa a forma — o que importa é o que é transparente.
 */
const statusBar = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <g transform="translate(256 256) scale(0.86) translate(-256 -256)">
    <circle cx="256" cy="256" r="132" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="30"/>
    <path d="M256 124a132 132 0 0 1 122.9 83.2" fill="none" stroke="#fff" stroke-width="30" stroke-linecap="round"/>
    <path d="M196 260l42 42 82-92" fill="none" stroke="#fff" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`;

const navegador = await chromium.launch();

async function desenhar(fonte, lado) {
  const pagina = await navegador.newPage({
    viewport: { width: lado, height: lado },
    deviceScaleFactor: 1,
  });
  await pagina.setContent(
    `<style>html,body{margin:0;padding:0;background:transparent}
     svg{width:${lado}px;height:${lado}px;display:block}</style>${fonte}`,
  );
  const png = await pagina.screenshot({ omitBackground: true });
  await pagina.close();
  return png;
}

for (const [densidade, lado] of DENSIDADES) {
  const pasta = join(res, `mipmap-${densidade}`);
  await mkdir(pasta, { recursive: true });

  const cheio = await desenhar(svg, lado);
  await writeFile(join(pasta, 'ic_launcher.png'), cheio);
  await writeFile(join(pasta, 'ic_launcher_round.png'), cheio);

  // a camada de frente é desenhada em 108/48 do lado nominal
  const ladoAdaptativo = Math.round((lado * 108) / 48);
  await writeFile(join(pasta, 'ic_launcher_foreground.png'), await desenhar(frente, ladoAdaptativo));

  const pastaDrawable = join(res, `drawable-${densidade}`);
  await mkdir(pastaDrawable, { recursive: true });
  // o da barra de status é menor por convenção do sistema: 24dp
  await writeFile(join(pastaDrawable, 'ic_stat_icone.png'), await desenhar(statusBar, Math.round(lado / 2)));

  console.log(`${densidade.padEnd(8)} launcher ${lado}px · adaptativo ${ladoAdaptativo}px · status ${Math.round(lado / 2)}px`);
}

await navegador.close();
console.log('\nÍcones do Android gerados a partir de public/icones/icone.svg');
