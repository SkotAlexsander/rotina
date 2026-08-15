/**
 * Os ajustes do projeto Android que o Capacitor não faz — e que precisam
 * sobreviver a um `npx cap add android` feito de novo.
 *
 * O `cap add` recria a pasta `android/` do zero, com os padrões da ferramenta.
 * Editar aquilo à mão e esquecer é como se perde o trabalho: o próximo que
 * rodar o comando volta ao ícone do Capacitor e ao manifesto genérico. Este
 * script é o registro executável dessas decisões.
 *
 * O que ele decide, e por quê:
 *
 *  1. **`allowBackup="false"`** — o Android faz cópia automática dos dados do
 *     app no Google Drive da pessoa. O ADR-002 promete o contrário: sem
 *     servidor, sem conta, os dados moram no aparelho. Deixar ligado mandaria
 *     a agenda, as notas e o histórico dela para a nuvem sem que ninguém
 *     tivesse pedido. Quem faz cópia aqui é ela, pelo Perfil, num arquivo que
 *     ela vê.
 *  2. **`USE_EXACT_ALARM`** — do Android 14 em diante, `SCHEDULE_EXACT_ALARM`
 *     nasce NEGADA e exige que a pessoa ache um interruptor escondido nas
 *     configurações. Sem alarme exato, o lembrete das 07:00 chega "em algum
 *     momento da manhã". `USE_EXACT_ALARM` é a permissão para quem é, de fato,
 *     aplicativo de despertador e agenda — que é exatamente o caso.
 *  3. **fundo do ícone adaptativo** na cor da marca, em vez de branco.
 *  4. **tela de abertura** na cor da marca, em vez do logo da ferramenta.
 *  5. **`android:supportsRtl="false"`** — o app é só em português. Declarar
 *     suporte a escrita da direita para a esquerda sem nunca ter testado é
 *     prometer o que não se mediu.
 *
 *   node qa/montar-android.mjs
 */
import { readFile, writeFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { existsSync } from 'node:fs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const android = join(raiz, 'android', 'app', 'src', 'main');
const res = join(android, 'res');

const VERDE = '#2F6B5C';
const feito = [];

// ─────────────────────────────────────────────────── 1. o manifesto ────
{
  const caminho = join(android, 'AndroidManifest.xml');
  let m = await readFile(caminho, 'utf8');

  m = m.replace('android:allowBackup="true"', 'android:allowBackup="false"');
  m = m.replace('android:supportsRtl="true"', 'android:supportsRtl="false"');

  if (!m.includes('USE_EXACT_ALARM')) {
    m = m.replace(
      '<uses-permission android:name="android.permission.INTERNET" />',
      [
        '<!--',
        '      Alarme exato: o lembrete tem de tocar NA HORA, não "em algum momento".',
        '      Do Android 14 em diante, SCHEDULE_EXACT_ALARM (que o plugin declara)',
        '      nasce negada; USE_EXACT_ALARM é a permissão para aplicativo de agenda',
        '      e despertador, e é concedida na instalação.',
        '    -->',
        '    <uses-permission android:name="android.permission.USE_EXACT_ALARM" />',
        '',
        '    <!--',
        '      INTERNET não é pedida, de propósito.',
        '      O aplicativo não busca nada fora do aparelho: a tipografia, os ícones e',
        '      os sons são locais, e os dados nunca saem daqui (ADR-002). Sem esta',
        '      permissão, "não manda nada para lugar nenhum" deixa de ser promessa e',
        '      passa a ser algo que o sistema operacional garante.',
        '    -->',
      ].join('\n    '),
    );
  }

  await writeFile(caminho, m);
  feito.push('manifesto: sem cópia automática na nuvem, sem INTERNET, com alarme exato');
}

// ──────────────────────────────────── 2. cor do ícone adaptativo ────
{
  const caminho = join(res, 'values', 'ic_launcher_background.xml');
  await writeFile(
    caminho,
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${VERDE}</color>\n</resources>\n`,
  );
  feito.push(`ícone adaptativo com fundo ${VERDE}`);
}

// ───────────────────────────────────────── 3. tela de abertura ────
{
  /*
   * A tela de abertura vira um XML, e não uma imagem: assim ela acerta em
   * qualquer densidade e qualquer proporção, sem esticar nada. Os PNG do
   * Capacitor saem de cena.
   */
  await writeFile(
    join(res, 'drawable', 'splash.xml'),
    `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@color/splash_fundo" />
    <item>
        <bitmap
            android:gravity="center"
            android:src="@mipmap/ic_launcher" />
    </item>
</layer-list>
`,
  );

  await writeFile(
    join(res, 'values', 'splash_fundo.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="splash_fundo">${VERDE}</color>\n</resources>\n`,
  );

  // os PNG do Capacitor competem com o XML pelo mesmo nome: têm de sair
  let removidos = 0;
  for (const pasta of ['drawable', ...['', 'land-', 'port-'].flatMap((p) =>
    ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'].map((d) => `drawable-${p}${d}`),
  )]) {
    const png = join(res, pasta, 'splash.png');
    if (existsSync(png)) {
      await rm(png);
      removidos++;
    }
  }
  feito.push(`tela de abertura em XML (${removidos} PNG do Capacitor removidos)`);
}

console.log('Projeto Android ajustado:');
for (const f of feito) console.log(`  · ${f}`);
