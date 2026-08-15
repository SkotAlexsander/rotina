/* eslint-env serviceworker */
/**
 * Service worker da Central Pessoal.
 *
 * Faz duas coisas, e só essas duas:
 *
 *   1. **abrir sem rede** — a casca do app fica em cache, então o aplicativo
 *      carrega no metrô, no corredor da faculdade e no avião. Os dados já eram
 *      locais (ADR-002); faltava a casca ser.
 *
 *   2. **entregar notificação em segundo plano** — no Android, `new
 *      Notification()` é PROIBIDA. A única forma que o navegador aceita é
 *      `registration.showNotification()`, e ela só existe aqui dentro. Ver
 *      ADR-003.
 *
 * O que ele NÃO faz, de propósito: nada com os dados da Marina. Não lê o
 * IndexedDB, não sincroniza, não manda nada para lugar nenhum. Um service
 * worker é o código com mais alcance de um app web — quanto menos ele puder
 * fazer, melhor.
 *
 * Este arquivo é servido como está (mora em `public/`), então é JavaScript
 * puro: sem TypeScript, sem import de módulo do projeto.
 */

/*
 * A VERSÃO é o botão de publicar.
 *
 * Trocar este número é o que faz o navegador buscar a casca nova. Sem trocar,
 * quem já usou o app continua vendo a versão antiga por tempo indeterminado —
 * o erro clássico, e um que este repositório já pagou no app Vitrola.
 */
const VERSAO = 'cpi-v1';
const CACHE_CASCA = `${VERSAO}-casca`;

/** O mínimo para a tela abrir. O resto entra sozinho conforme for usado. */
const ESSENCIAIS = ['./', './index.html', './manifest.webmanifest', './icones/icone.svg'];

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_CASCA);
      /*
       * `addAll` falha inteiro se UM arquivo falhar. Um por um, com falha
       * tolerada: é melhor instalar parcialmente do que não instalar.
       */
      await Promise.all(
        ESSENCIAIS.map((url) => cache.add(url).catch(() => undefined)),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    (async () => {
      // limpa as versões antigas: cache velho ocupa cota e serve arquivo morto
      const nomes = await caches.keys();
      await Promise.all(
        nomes.filter((n) => !n.startsWith(VERSAO)).map((n) => caches.delete(n)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;

  if (pedido.method !== 'GET') return;

  const url = new URL(pedido.url);
  if (url.origin !== self.location.origin) return; // nada de fora é cacheado

  /*
   * NAVEGAÇÃO: rede primeiro, cache como rede de segurança.
   *
   * Ao contrário do resto, o HTML muda a cada publicação. Servir do cache
   * primeiro entregaria a versão antiga a quem está com internet — e é
   * justamente o que se quer evitar.
   */
  if (pedido.mode === 'navigate') {
    evento.respondWith(
      (async () => {
        try {
          const daRede = await fetch(pedido);
          const cache = await caches.open(CACHE_CASCA);
          cache.put('./index.html', daRede.clone());
          return daRede;
        } catch {
          const doCache = await caches.match('./index.html');
          return doCache ?? new Response('Sem conexão e sem cópia local.', { status: 503 });
        }
      })(),
    );
    return;
  }

  /*
   * ASSETS: cache primeiro.
   *
   * O Vite põe o hash do conteúdo no nome do arquivo, então um `index-abc123.js`
   * nunca muda de conteúdo. Cachear para sempre é seguro, e é o que faz o app
   * abrir instantâneo na segunda vez.
   */
  evento.respondWith(
    (async () => {
      const doCache = await caches.match(pedido);
      if (doCache) return doCache;
      try {
        const daRede = await fetch(pedido);
        if (daRede.ok && daRede.type === 'basic') {
          const cache = await caches.open(CACHE_CASCA);
          cache.put(pedido, daRede.clone());
        }
        return daRede;
      } catch (erro) {
        return new Response('Sem conexão.', { status: 503 });
      }
    })(),
  );
});

/**
 * Mostrar um aviso, a pedido da página.
 *
 * A página manda `{tipo: 'mostrar-aviso', ...}`; quem chama `showNotification`
 * é este arquivo, porque no Android é o único que pode.
 */
self.addEventListener('message', (evento) => {
  const dados = evento.data;
  if (!dados || dados.tipo !== 'mostrar-aviso') return;

  evento.waitUntil(
    self.registration.showNotification(dados.titulo ?? 'Central Pessoal', {
      body: dados.mensagem ?? '',
      icon: './icones/icone-192.png',
      badge: './icones/icone-192.png',
      lang: 'pt-BR',
      /*
       * `tag` faz o aviso novo SUBSTITUIR o de mesma chave em vez de empilhar.
       * É a mesma ideia da chave anti-duplicata do motor: o §20.13 proíbe a
       * sequência de alertas sobre o mesmo item.
       */
      tag: dados.chave ?? undefined,
      renotify: false,
      requireInteraction: false,
      data: { tela: dados.tela ?? 'notificacoes' },
    }),
  );
});

/** Tocar no aviso traz o app para a frente, na tela certa. */
self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  const tela = evento.notification.data?.tela ?? 'notificacoes';

  evento.waitUntil(
    (async () => {
      const janelas = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      // se já existe uma janela aberta, usa ela em vez de abrir outra
      for (const janela of janelas) {
        if ('focus' in janela) {
          await janela.focus();
          if ('navigate' in janela) {
            await janela.navigate(`./#/${tela}`).catch(() => undefined);
          }
          return;
        }
      }
      await self.clients.openWindow(`./#/${tela}`);
    })(),
  );
});
