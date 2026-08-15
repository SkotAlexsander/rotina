/**
 * A BANCADA DE APARELHO — o teste que este repositório nunca tinha feito.
 *
 * Vitrola, Acervo e Prato foram entregues com bancada completa no navegador e
 * ZERO no aparelho. A lei que ficou escrita depois disso é curta:
 *
 *     aplicativo que nunca rodou num aparelho não está testado.
 *
 * Este arquivo é o cumprimento dela. Roda contra um Android de verdade (ou um
 * emulador, que é um Android de verdade rodando em cima de outro) e prova as
 * três coisas que só existem lá:
 *
 *   1. **O aplicativo ABRE.** Parece bobo até a primeira tela branca. Este APK
 *      é montado SEM a permissão de INTERNET de propósito — se algo no caminho
 *      precisar de rede, o app não abre, e o único jeito de saber é abrindo.
 *
 *   2. **O alarme é registrado NO SISTEMA.** Não no app: no `AlarmManager` do
 *      Android. É a diferença entre "o lembrete toca" e "o lembrete toca com o
 *      aplicativo fechado", e é verificável — `dumpsys alarm` lista quem pediu.
 *
 *   3. **O alarme SOBREVIVE ao aplicativo morrer.** Depois de um
 *      `force-stop` — que é o que o Android faz quando a pessoa arrasta o app
 *      para fora dos recentes — o alarme continua na lista do sistema.
 *
 *   node qa/aparelho.mjs            # ciclo completo
 *   node qa/aparelho.mjs --so-abre  # só a prova nº 1, mais rápida
 */
import { chromium } from 'playwright';
import { execFileSync, execFile } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const raiz = fileURLToPath(new URL('..', import.meta.url));
const saida = join(raiz, 'qa', 'saida-aparelho');
const ADB = process.env.ADB ?? 'A:\\Dev\\Android\\Sdk\\platform-tools\\adb.exe';
const PACOTE = 'com.pixelmartins.rotina';
const ATIVIDADE = `${PACOTE}/.MainActivity`;

const falhas = [];
const ok = (nome, passou, detalhe = '') => {
  console.log(`${passou ? 'OK   ' : 'FALHA'} · ${nome}${detalhe ? ' · ' + detalhe : ''}`);
  if (!passou) falhas.push(nome);
};

const adb = (...args) =>
  execFileSync(ADB, args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }).trim();
const shell = (cmd) => adb('shell', cmd);

/**
 * O pid do aplicativo, ou vazio se ele não estiver de pé.
 *
 * Precisa ser tolerante: `pidof` sai com código 1 quando não acha o processo,
 * e "não achou" é justamente o resultado que a prova nº 3 procura. Tratar isso
 * como erro derrubava a bancada no instante em que ela ia provar o que
 * importa.
 */
function pidDoApp() {
  try {
    return shell(`pidof ${PACOTE}`).split(/\s+/)[0] ?? '';
  } catch {
    return '';
  }
}
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

mkdirSync(saida, { recursive: true });

// ═════════════════════════════════════════════ o aparelho responde? ════
let aparelho;
try {
  aparelho = adb('devices')
    .split('\n')
    .slice(1)
    .map((l) => l.trim())
    .find((l) => l.endsWith('device'));
} catch {
  aparelho = undefined;
}

if (!aparelho) {
  console.log('NÃO FOI POSSÍVEL VALIDAR: nenhum aparelho Android conectado.');
  console.log('Ligue um celular com depuração USB, ou suba o emulador:');
  console.log('  A:\\Dev\\Android\\Sdk\\emulator\\emulator.exe -avd Flutter_API36');
  process.exit(3);
}

const versao = shell('getprop ro.build.version.release');
const api = shell('getprop ro.build.version.sdk');
const modelo = shell('getprop ro.product.model');
console.log(`Aparelho: ${modelo} · Android ${versao} (API ${api})\n`);

// ═══════════════════════════════ 1. o APK de release abre e desenha ════
console.log('=== 1. O APLICATIVO DE ENTREGA ABRE (sem permissão de internet) ===');
{
  const apk = join(raiz, 'android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
  try {
    shell(`pm uninstall ${PACOTE}`);
  } catch {
    /* não estava instalado */
  }
  adb('install', '-r', apk);
  ok('o APK assinado instala no aparelho', true);

  // logcat limpo, para o que aparecer ser desta abertura
  adb('logcat', '-c');
  shell(`am start -n ${ATIVIDADE}`);
  await espera(9000);

  const emExecucao = pidDoApp().length > 0;
  ok('o aplicativo continua de pé 9 segundos depois de abrir', emExecucao,
    emExecucao ? '' : 'fechou sozinho');

  /*
   * A tela branca é o defeito clássico de app empacotado: o processo vive, a
   * WebView não carregou nada, e nenhum log denuncia. A prova é o pixel.
   */
  const png = execFileSync(ADB, ['exec-out', 'screencap', '-p'], { maxBuffer: 64 * 1024 * 1024 });
  writeFileSync(join(saida, '01-abertura.png'), png);

  const cores = await coresDaImagem(png);
  ok('a tela NÃO está em branco — alguma coisa foi desenhada', cores.distintas > 12,
    `${cores.distintas} cores distintas amostradas`);

  /*
   * Contar cor era um medidor fraco, e o primeiro retrato provou: passou com
   * folga numa tela onde o que aparecia era uma caixa de diálogo do EMULADOR
   * ("System UI isn't responding") por cima do aplicativo. Trinta e nove cores
   * distintas, e nenhuma delas era do produto.
   *
   * O que fecha a pergunta é a árvore de interface: o texto que está na tela
   * pertence ao aplicativo, ou é do sistema? `uiautomator` responde em texto,
   * e o app é todo escrito em português — não há como confundir.
   */
  await dispensarCaixaDoSistema();
  shell(`am start -n ${ATIVIDADE}`);
  await espera(3000);

  const arvore = arvoreDaTela();
  writeFileSync(join(saida, '01-arvore.xml'), arvore);
  writeFileSync(join(saida, '01-abertura.png'), execFileSync(ADB, ['exec-out', 'screencap', '-p'], { maxBuffer: 64 * 1024 * 1024 }));

  const textos = [...arvore.matchAll(/text="([^"]+)"/g)].map((m) => m[1]);
  const temTextoDeApp = textos.some((t) =>
    /Rotina|Pular por enquanto|Come[çc]ar|Hoje|Tarefas|Agenda|Adicionar/i.test(t),
  );
  ok('o que está na tela é interface de aplicativo, não uma caixa do sistema',
    temTextoDeApp,
    temTextoDeApp ? textos.slice(0, 4).join(' · ') : `só encontrei: ${textos.slice(0, 5).join(' · ')}`);

  /*
   * E é ESTE aplicativo, não um homônimo.
   *
   * A verificação acima quase deixou passar uma troca de identidade: quando o
   * `appId` mudou, a versão ANTIGA continuou instalada no emulador — mesmo
   * nome, mesma tela, mesmo texto em português. A árvore de interface dizia
   * "é um aplicativo" e estava certa; não dizia **qual**.
   *
   * O que responde isso é o pacote em primeiro plano, que é a identidade que o
   * sistema operacional usa e a única que não dá para confundir.
   */
  const emFoco = pacoteEmPrimeiroPlano();
  ok('e é ESTE aplicativo em primeiro plano, não um homônimo instalado antes',
    emFoco === PACOTE, `em foco: ${emFoco || 'não identificado'}`);

  /*
   * Erro do APLICATIVO e ruído do MOTOR são coisas diferentes, e misturar os
   * dois transforma a verificação em algo que ninguém lê.
   *
   * O que está declarado abaixo é ruído conhecido, e cada linha tem um motivo:
   *
   *   · `EGL_emulation` / `OpenGLRenderer` — placa de vídeo simulada do
   *     emulador. Não existe em aparelho de verdade.
   *   · `disk_cache` / `simple_index_file` / `Code Cache` — o **cache HTTP**
   *     da WebView, que este aplicativo não usa para absolutamente nada: não
   *     há tráfego HTTP nenhum, porque não há nem permissão de internet. O
   *     Chromium tenta criar a pasta do cache no arranque, não consegue nesta
   *     imagem do emulador, e reclama. É reclamação sobre uma engrenagem
   *     desligada.
   *
   * O ruído continua sendo IMPRESSO. Filtro que esconde é filtro que um dia
   * engole um defeito de verdade — e ninguém descobre, porque o placar diz
   * "passou".
   */
  /*
   *   · `ActivityManager: NN% pid/pacote:` — não é erro, é o **relatório de uso
   *     de CPU** que o Android despeja quando a máquina está lenta. Ele cita o
   *     pacote de todo mundo que estava rodando, então casa com o filtro por
   *     nome do aplicativo sem ter nada a ver com defeito. Num emulador com
   *     vídeo por software ele aparece o tempo todo.
   */
  const RUIDO_CONHECIDO =
    /EGL_emulation|eglMakeCurrent|OpenGLRenderer|disk_cache|simple_index_file|simple_backend_impl|Code Cache|Unable to create cache|ActivityManager:\s+\d+% \d+\//;

  const doAplicativo = adb('logcat', '-d', '-t', '400', '*:E')
    .split('\n')
    .filter((l) => l.includes(PACOTE) || l.includes('chromium') || l.includes('Capacitor'));

  const erros = doAplicativo.filter((l) => !RUIDO_CONHECIDO.test(l));
  const ruido = doAplicativo.filter((l) => RUIDO_CONHECIDO.test(l));

  ok('sem erro do aplicativo no log do sistema', erros.length === 0,
    erros.slice(0, 2).join(' | '));
  if (ruido.length > 0) {
    console.log(`       (${ruido.length} linhas de ruído conhecido do Chromium — cache HTTP que este app não usa)`);
  }

  writeFileSync(join(saida, 'logcat-abertura.txt'), adb('logcat', '-d', '-t', '600'));
}

if (process.argv.includes('--so-abre')) {
  await encerrar();
}

// ══════════════════════ 2 e 3. o alarme no sistema, e sem o app vivo ════
console.log('\n=== 2. O ALARME É REGISTRADO NO ANDROID, NÃO NO APLICATIVO ===');
{
  /*
   * O APK de depuração serve só para esta parte: nele a WebView aceita ser
   * dirigida de fora (o de release não aceita, e é assim que tem de ser). O
   * CÓDIGO que agenda é o mesmo nos dois — o que muda é poder conversar com a
   * tela para criar a tarefa sem tocar no aparelho com o dedo.
   */
  const apkDebug = join(raiz, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
  /*
   * Desinstalar antes é obrigatório, e não higiene: o de entrega e o de bancada
   * são assinados por chaves diferentes, e o Android recusa substituir um
   * aplicativo por outro de assinatura diferente. A recusa vem sem motivo
   * escrito — só "failed to install" e uma linha em branco.
   */
  try {
    shell(`pm uninstall ${PACOTE}`);
  } catch {
    /* não estava instalado */
  }
  adb('install', '-r', apkDebug);

  // no Android 13+ a permissão de notificação nasce negada
  try {
    shell(`pm grant ${PACOTE} android.permission.POST_NOTIFICATIONS`);
  } catch {
    /* Android antigo: já vem concedida */
  }

  shell(`am start -n ${ATIVIDADE}`);

  /*
   * Espera ATÉ o socket aparecer, em vez de dormir um tempo fixo.
   *
   * A primeira versão dormia 8 segundos e falhava sozinha: numa instalação
   * fria o Android leva mais que isso para levantar a WebView. Um teste que
   * depende de o computador estar num bom dia não mede nada — quando falha,
   * ninguém sabe se foi o app ou a máquina.
   */
  let socket;
  let pid = '';
  for (let tentativa = 0; tentativa < 30 && !socket; tentativa++) {
    await espera(1500);
    pid = pidDoApp();
    if (!pid) continue;
    socket = shell('cat /proc/net/unix')
      .split('\n')
      .map((l) => l.trim().split(/\s+/).pop())
      .find((n) => n && n.includes(`webview_devtools_remote_${pid}`));
  }

  if (!socket) {
    ok('a WebView de depuração respondeu', false,
      'socket do DevTools não apareceu em 45s — o APK foi montado com `node qa/apk.mjs bancada`?');
    await encerrar();
  }

  adb('forward', 'tcp:9333', `localabstract:${socket.replace(/^@/, '')}`);

  /*
   * A conversa com a tela é por CDP cru, e não pelo Playwright.
   *
   * `connectOverCDP` chama `Browser.setDownloadBehavior` no aperto de mão, e a
   * WebView do Android responde "não suportado" e derruba a conexão. Não é
   * defeito do app nem do Playwright: uma WebView não é um navegador, não tem
   * gerenciamento de contexto nem pasta de downloads. O protocolo de página,
   * que é o que interessa aqui, funciona liso.
   */
  const tela = await abrirTela('http://127.0.0.1:9333');
  ok('a interface do aplicativo respondeu dentro do aparelho', await tela.esperarPor('main'));

  if (await tela.temTexto(/Pular/)) {
    await tela.clicar('Pular');
    await espera(1500);
  }

  /*
   * Uma tarefa para AMANHÃ às 09:00, com lembrete "na hora". É um instante no
   * futuro — exatamente o caso que precisa virar alarme do sistema.
   */
  await tela.clicar('Adicionar');
  await espera(700);
  await tela.clicar('Nova tarefa');
  await espera(700);
  await tela.preencher('O que precisa fazer', 'Prova de Farmacologia');
  await tela.clicar('Amanhã');
  await tela.preencherPorTipo('time', '09:00');
  await espera(700);
  await tela.clicar('Na hora');
  await espera(400);
  await tela.clicar('Criar tarefa');
  await espera(3000);

  if (await tela.temTexto(/^Legal$/)) {
    await tela.clicar('Legal');
    await espera(1000);
  }

  // a própria tela precisa afirmar o que o sistema vai confirmar
  await tela.avaliar(`location.hash = '#/notificacoes'`);
  await espera(2500);
  const textoDaTela = await tela.avaliar(`document.querySelector('main')?.innerText ?? ''`);
  ok('a tela afirma que o lembrete está registrado no aparelho',
    /registrad\w+ no aparelho/i.test(textoDaTela),
    (textoDaTela.match(/\d+ lembretes? registrados? no aparelho/i) ?? [''])[0]);

  const alarmesComApp = contarAlarmes();
  ok('o Android tem alarme registrado em nome do aplicativo', alarmesComApp > 0,
    `${alarmesComApp} linhas no dumpsys alarm`);

  console.log('\n=== 3. E ELE SOBREVIVE AO APLICATIVO SER FECHADO ===');
  tela.fechar();

  /*
   * `force-stop` é mais duro que arrastar o app para fora dos recentes: mata o
   * processo e não deixa nada rodando. Se o alarme continuar na lista do
   * sistema depois disso, ele não depende mais do aplicativo para tocar.
   */
  shell(`am force-stop ${PACOTE}`);
  await espera(3000);
  ok('o aplicativo está morto', pidDoApp().length === 0);

  const alarmesSemApp = contarAlarmes();
  ok('o alarme CONTINUA registrado no sistema com o aplicativo morto',
    alarmesSemApp > 0, `${alarmesSemApp} no dumpsys alarm`);

  writeFileSync(join(saida, 'dumpsys-alarm.txt'), dumpAlarme());
}

await encerrar();

// ─────────────────────────────────────────────────────── ajudantes ────

/**
 * Um controle remoto mínimo da tela, por CDP.
 *
 * Tudo passa por `Runtime.evaluate` — é a única coisa que uma WebView do
 * Android garante. Sem locators, sem espera automática: cada ajudante devolve
 * se achou o que procurava, e quem chama decide o que fazer.
 */
async function abrirTela(endereco) {
  const alvos = await (await fetch(`${endereco}/json/list`)).json();
  const pagina = alvos.find((a) => a.type === 'page' && a.webSocketDebuggerUrl);
  if (!pagina) throw new Error('nenhuma página aberta na WebView');

  const ws = new WebSocket(pagina.webSocketDebuggerUrl);
  await new Promise((r, x) => {
    ws.addEventListener('open', r, { once: true });
    ws.addEventListener('error', x, { once: true });
  });

  let sequencia = 0;
  const pendentes = new Map();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    const espera = pendentes.get(m.id);
    if (!espera) return;
    pendentes.delete(m.id);
    if (m.error) espera.rejeitar(new Error(m.error.message));
    else espera.resolver(m.result);
  });

  const enviar = (method, params = {}) =>
    new Promise((resolver, rejeitar) => {
      const id = ++sequencia;
      pendentes.set(id, { resolver, rejeitar });
      ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (pendentes.delete(id)) rejeitar(new Error(`${method} não respondeu`));
      }, 20_000);
    });

  const avaliar = async (js) => {
    const r = await enviar('Runtime.evaluate', {
      expression: `(function(){ ${js.includes('return') ? js : 'return (' + js + ')'} })()`,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result?.value;
  };

  /*
   * Clicar por TEXTO, não por seletor. A tela é escrita em português e os
   * rótulos são estáveis; nomes de classe não são. E o `aria-label` entra na
   * busca porque metade dos botões do app é ícone com rótulo acessível.
   */
  const clicar = (texto) =>
    avaliar(`
      var alvo = [...document.querySelectorAll('button, a, [role=button]')]
        .filter(function (e) { return e.offsetParent !== null; })
        .find(function (e) {
          var t = (e.textContent || '').trim();
          var r = e.getAttribute('aria-label') || '';
          return t === ${JSON.stringify(texto)} || r === ${JSON.stringify(texto)} ||
                 t.indexOf(${JSON.stringify(texto)}) === 0;
        });
      if (alvo) { alvo.click(); return true; }
      return false;
    `);

  /*
   * Escrever num campo controlado pelo React.
   *
   * Trocar `.value` direto NÃO avisa o React: ele guarda o valor anterior no
   * nó e engole o evento por achar que nada mudou. O caminho é o setter
   * nativo do protótipo — é o mesmo truque que o próprio React usa por dentro.
   */
  const escreverEm = (seletorJs, valor) =>
    avaliar(`
      var campo = ${seletorJs};
      if (!campo) return false;
      var proto = campo.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement;
      var setter = Object.getOwnPropertyDescriptor(proto.prototype, 'value').set;
      setter.call(campo, ${JSON.stringify(valor)});
      campo.dispatchEvent(new Event('input', { bubbles: true }));
      campo.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    `);

  return {
    avaliar,
    clicar,
    preencher: (rotulo, valor) =>
      escreverEm(
        `[...document.querySelectorAll('label')]
           .filter(function(l){ return (l.textContent||'').indexOf(${JSON.stringify(rotulo)}) === 0; })
           .map(function(l){ return document.getElementById(l.htmlFor) || l.querySelector('input,textarea'); })
           .filter(Boolean)[0]`,
        valor,
      ),
    preencherPorTipo: (tipo, valor) =>
      escreverEm(
        `[...document.querySelectorAll('input[type=${tipo}]')].filter(function(e){ return e.offsetParent !== null; })[0]`,
        valor,
      ),
    temTexto: async (padrao) =>
      Boolean(
        await avaliar(`
          var re = ${padrao.toString()};
          return [...document.querySelectorAll('button')]
            .some(function (e) { return e.offsetParent !== null && re.test((e.textContent || '').trim()); });
        `),
      ),
    esperarPor: async (seletor) => {
      for (let i = 0; i < 20; i++) {
        if (await avaliar(`document.querySelector(${JSON.stringify(seletor)}) !== null`)) return true;
        await espera(1000);
      }
      return false;
    },
    fechar: () => ws.close(),
  };
}

/**
 * Qual pacote está em primeiro plano agora.
 *
 * É a identidade que o sistema operacional usa — imune a dois aplicativos com
 * o mesmo nome, o mesmo ícone e a mesma tela, que foi exatamente o caso quando
 * o `appId` mudou e a versão anterior continuou instalada.
 */
function pacoteEmPrimeiroPlano() {
  try {
    const dump = shell('dumpsys activity activities | grep -m1 mResumedActivity');
    const achado = dump.match(/\s([a-z][\w.]+)\/[\w.]+/i);
    return achado ? achado[1] : '';
  } catch {
    return '';
  }
}

/** A árvore de interface do que está na tela agora, em XML. */
function arvoreDaTela() {
  try {
    shell('uiautomator dump /sdcard/tela.xml');
    return shell('cat /sdcard/tela.xml');
  } catch {
    return '';
  }
}

/**
 * Tira da frente o que é do EMULADOR, não do aplicativo.
 *
 * Num emulador com vídeo por software, o próprio Android costuma engasgar e
 * mostrar *"System UI isn't responding"* por cima de tudo. Isso não diz nada
 * sobre o produto — mas cobre a tela, e a medição de "o que apareceu?" passa a
 * medir a caixa de diálogo.
 *
 * Dispensar é legítimo; **fingir que não estava lá não é**. Por isso o toque é
 * relatado, e o que se mede depois é a tela de verdade.
 */
async function dispensarCaixaDoSistema() {
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const arvore = arvoreDaTela();
    if (!/isn.t responding|não está respondendo/i.test(arvore)) return tentativa > 0;

    const botao = [...arvore.matchAll(/text="(Wait|Aguardar)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g)][0];
    if (!botao) return false;

    const x = Math.round((Number(botao[2]) + Number(botao[4])) / 2);
    const y = Math.round((Number(botao[3]) + Number(botao[5])) / 2);
    console.log(`       (caixa do emulador "System UI isn't responding" dispensada em ${x},${y})`);
    shell(`input tap ${x} ${y}`);
    await espera(2500);
  }
  return false;
}

function dumpAlarme() {
  try {
    return shell('dumpsys alarm');
  } catch {
    return '';
  }
}

function contarAlarmes() {
  const texto = dumpAlarme();
  return texto.split('\n').filter((l) => l.includes(PACOTE)).length;
}

/**
 * Quantas cores distintas há na tela, e qual domina.
 *
 * Amostra uma grade de pontos em vez de ler o PNG inteiro: não precisa de
 * biblioteca de imagem, e o que se quer saber é grosseiro — "tem interface
 * desenhada aqui ou é um retângulo liso?".
 */
async function coresDaImagem(png) {
  const navegador = await chromium.launch();
  const pagina = await navegador.newPage();
  const base64 = png.toString('base64');
  const resultado = await pagina.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const contagem = new Map();
    for (let y = 0; y < img.height; y += Math.max(1, Math.floor(img.height / 60))) {
      for (let x = 0; x < img.width; x += Math.max(1, Math.floor(img.width / 40))) {
        const [r, g, b] = ctx.getImageData(x, y, 1, 1).data;
        const cor =
          '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
        contagem.set(cor, (contagem.get(cor) ?? 0) + 1);
      }
    }
    const ordenadas = [...contagem.entries()].sort((a, b) => b[1] - a[1]);
    return { distintas: ordenadas.length, dominante: ordenadas[0][0] };
  }, base64);
  await navegador.close();
  return resultado;
}

async function encerrar() {
  try {
    await execFileAsync(ADB, ['forward', '--remove', 'tcp:9333']);
  } catch {
    /* não havia encaminhamento */
  }
  console.log(
    `\n${falhas.length === 0 ? 'TUDO PASSOU · o aplicativo foi verificado NUM ANDROID' : `${falhas.length} FALHA(S): ${falhas.join(' · ')}`}`,
  );
  console.log(`Retratos e logs em ${saida}`);
  process.exit(falhas.length === 0 ? 0 : 1);
}
