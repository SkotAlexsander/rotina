/**
 * A porta de ENTREGA de notificação — o outro lado do motor.
 *
 * O motor (`nucleo/notificacoes.ts`) decide **o que deveria existir**. Este
 * arquivo decide **como aquilo chega até a Marina**, e o ADR-003 define três
 * níveis:
 *
 *   1. dentro do app       sempre funciona
 *   2. segundo plano       service worker + permissão concedida
 *   3. app fechado         só no APK — o navegador não garante
 *
 * A regra que vale mais que o código daqui: **o app relata o nível real deste
 * aparelho, e não promete o nível 3 enquanto for web.**
 */

export type NivelDeEntrega = 'no-app' | 'segundo-plano' | 'sistema';

export interface Capacidade {
  nivel: NivelDeEntrega;
  suportaServiceWorker: boolean;
  permissao: NotificationPermission | 'indisponivel';
  /** frase pronta, em português, para a tela mostrar sem inventar nada */
  explicacao: string;
}

/**
 * Contexto seguro.
 *
 * Service worker e notificação exigem HTTPS ou `localhost`. Servir o app pelo
 * IP da rede local (`http://192.168.x.x`) — que é como se testa no celular —
 * **não é contexto seguro**: não instala, não fica offline e não notifica.
 * Isso não é defeito do app, e a tela precisa saber diferenciar.
 */
export function ehContextoSeguro(): boolean {
  if (typeof window === 'undefined') return false;
  return window.isSecureContext === true;
}

export function medirCapacidade(): Capacidade {
  const temNotificacao = typeof Notification !== 'undefined';
  const temServiceWorker =
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator && ehContextoSeguro();
  const permissao: NotificationPermission | 'indisponivel' = temNotificacao
    ? Notification.permission
    : 'indisponivel';

  if (!temServiceWorker) {
    return {
      nivel: 'no-app',
      suportaServiceWorker: false,
      permissao,
      explicacao: ehContextoSeguro()
        ? 'Este navegador não entrega avisos fora do aplicativo.'
        : 'Abrindo por um endereço sem HTTPS, o navegador bloqueia aviso e uso offline.',
    };
  }

  if (permissao !== 'granted') {
    return {
      nivel: 'no-app',
      suportaServiceWorker: true,
      permissao,
      explicacao:
        permissao === 'denied'
          ? 'As notificações estão bloqueadas nas configurações do navegador.'
          : 'Falta você permitir as notificações do navegador.',
    };
  }

  return {
    nivel: 'segundo-plano',
    suportaServiceWorker: true,
    permissao,
    explicacao:
      'Os avisos chegam com o aplicativo aberto ou em segundo plano. Com ele fechado, ' +
      'o navegador não garante — pode atrasar até a próxima vez que você abrir.',
  };
}

/** Registra o service worker. Silencioso: falhar aqui não pode derrubar o app. */
export async function registrarServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  if (!ehContextoSeguro()) return null;
  try {
    return await navigator.serviceWorker.register('./sw.js', { scope: './' });
  } catch {
    return null;
  }
}

export async function pedirPermissao(): Promise<NotificationPermission> {
  if (typeof Notification === 'undefined') return 'denied';
  if (Notification.permission !== 'default') return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export interface AvisoParaEntregar {
  chave: string;
  titulo: string;
  mensagem: string;
  tela?: string;
}

/**
 * Entrega pelo sistema operacional.
 *
 * Passa pelo service worker, **nunca** por `new Notification()`. O construtor
 * direto é proibido no Android: funciona no computador e falha em silêncio no
 * celular, que é onde o app vive.
 */
export async function entregarPeloSistema(aviso: AvisoParaEntregar): Promise<boolean> {
  if (medirCapacidade().nivel === 'no-app') return false;
  try {
    const registro = await navigator.serviceWorker.ready;
    registro.active?.postMessage({
      tipo: 'mostrar-aviso',
      chave: aviso.chave,
      titulo: aviso.titulo,
      mensagem: aviso.mensagem,
      tela: aviso.tela ?? 'notificacoes',
    });
    return true;
  } catch {
    return false;
  }
}
