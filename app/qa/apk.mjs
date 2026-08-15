/**
 * Monta os dois APK, e deixa claro qual é qual.
 *
 *   node qa/apk.mjs entrega     APK assinado, é o que vai para o celular dela
 *   node qa/apk.mjs bancada     APK de teste, com a WebView aberta para inspeção
 *
 * ─── por que são dois ────────────────────────────────────────────────────
 *
 * Para a bancada de aparelho poder criar uma tarefa e conferir o alarme, ela
 * precisa conversar com a tela de dentro do aplicativo — e isso só é possível
 * com `webContentsDebuggingEnabled`. Essa chave abre a WebView para qualquer
 * programa no computador que estiver ligado no cabo.
 *
 * **Num aplicativo entregue isso não pode ficar ligado.** Então o valor é
 * trocado, o APK é montado, e o valor volta ao que era — sempre, inclusive se
 * o build falhar no meio. O que sai da porta é o mesmo código, com a porta de
 * inspeção fechada.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ondeMoraONode = dirname(process.execPath);
const NPM = join(ondeMoraONode, 'npm.cmd');
const NPX = join(ondeMoraONode, 'npx.cmd');

const raiz = fileURLToPath(new URL('..', import.meta.url));
const configuracao = join(raiz, 'capacitor.config.json');

const alvo = process.argv[2];
if (alvo !== 'entrega' && alvo !== 'bancada') {
  console.log('uso: node qa/apk.mjs <entrega|bancada>');
  process.exit(2);
}

const AMBIENTE = {
  ...process.env,
  JAVA_HOME: process.env.CP_JAVA ?? 'C:\\Program Files\\Microsoft\\jdk-21.0.12.8-hotspot',
  ANDROID_HOME: process.env.ANDROID_HOME ?? 'A:\\Dev\\Android\\Sdk',
  ANDROID_SDK_ROOT: process.env.ANDROID_SDK_ROOT ?? 'A:\\Dev\\Android\\Sdk',
};

/*
 * No Windows, `.cmd` e `.bat` SÓ rodam com `shell: true` — o Node passou a
 * recusá-los sem shell desde a correção do CVE-2024-27980. E, com shell, um
 * caminho com espaço no meio parte o comando em dois.
 *
 * As duas coisas juntas obrigam a mesma resposta: shell ligado e o caminho
 * entre aspas. Nenhuma das duas sozinha funciona, e cada uma falha de um jeito
 * diferente — sem shell dá `EINVAL`, com shell e sem aspas dá "arquivo não
 * encontrado" apontando para metade do caminho.
 */
const rodar = (comando, args, cwd = raiz) =>
  execFileSync(`"${comando}"`, args, { cwd, env: AMBIENTE, stdio: 'inherit', shell: true });

const original = await readFile(configuracao, 'utf8');

try {
  if (alvo === 'bancada') {
    const cfg = JSON.parse(original);
    cfg.android = { ...cfg.android, webContentsDebuggingEnabled: true };
    await writeFile(configuracao, JSON.stringify(cfg, null, 2) + '\n');
  }

  /*
   * `npm` e `npx` vão pelo caminho absoluto, ao lado do próprio Node que está
   * rodando este arquivo. Chamar pelo nome curto, entre aspas, fez o cmd.exe
   * resolver para um atalho dentro de `node_modules` e procurar o `npm-cli.js`
   * onde ele não está. Nesta máquina o Node também não está no PATH do Bash —
   * é o mesmo problema, registrado em APRENDIZADOS.md.
   */
  rodar(NPM, ['run', 'build']);
  rodar(NPX, ['cap', 'sync', 'android']);
  rodar(
    join(raiz, 'android', 'gradlew.bat'),
    [alvo === 'entrega' ? 'assembleRelease' : 'assembleDebug', '--console=plain'],
    join(raiz, 'android'),
  );
} finally {
  // volta SEMPRE, inclusive se o build estourou no meio
  await writeFile(configuracao, original);
}

const caminho =
  alvo === 'entrega'
    ? 'android/app/build/outputs/apk/release/app-release.apk'
    : 'android/app/build/outputs/apk/debug/app-debug.apk';
console.log(`\nPronto: ${caminho}`);
