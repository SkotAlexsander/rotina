/**
 * A ponte com o AlarmManager do Android — o nível 3 do ADR-003, de verdade.
 *
 * ─── o que este arquivo conserta ─────────────────────────────────────────
 *
 * O `notificador.ts` entrega aviso pelo service worker. Isso cobre o app
 * aberto e o app em segundo plano, e **para de funcionar quando o aplicativo
 * é fechado** — inclusive dentro de um APK, porque lá o app também é uma
 * WebView, e WebView fechada não acorda service worker.
 *
 * Aqui é o outro caminho: registrar o aviso **no sistema operacional**. O
 * alarme fica no Android, não no app. Ele toca com o aplicativo fechado, com o
 * aparelho na bolsa, e o próprio sistema o reagenda depois de um reinício.
 *
 * ─── as três regras deste arquivo ────────────────────────────────────────
 *
 *  1. **Só no aparelho.** No navegador não existe agendamento local no padrão
 *     web (a `Notification Triggers` nunca saiu do experimento). Aqui, o
 *     serviço se desliga e diz que se desligou, em vez de fingir.
 *  2. **Nunca derruba o app.** Qualquer falha do plugin é engolida: um alarme
 *     que não foi registrado é um problema; uma tela branca é pior.
 *  3. **Reconcilia, não empilha.** A cada sincronização, os alarmes que não
 *     deveriam mais existir são cancelados. Sem isso, adiar uma prova três
 *     vezes deixaria três alarmes tocando em dias diferentes.
 */

import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { EstadoDominio } from '@nucleo/tipos';
import { avisosParaAgendar, type AvisoNativo } from '@nucleo/agendamentoNativo';

export interface EstadoDoAgendador {
  /** o aparelho aceita alarme do sistema? */
  disponivel: boolean;
  permissao: 'concedida' | 'negada' | 'nao-pedida' | 'indisponivel';
  /** quantos alarmes estão registrados agora */
  registrados: number;
  /** quantos ficaram de fora do teto — vão entrar nas próximas aberturas */
  adiados: number;
  /** frase pronta em português, para a tela mostrar sem inventar nada */
  explicacao: string;
}

const CANAL = 'lembretes';

export function rodandoNoAparelho(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Prepara o canal de notificação.
 *
 * A partir do Android 8 **toda** notificação pertence a um canal, e o canal é
 * quem carrega som, vibração e importância. Sem criar o canal, o sistema usa um
 * padrão silencioso — o aviso aparece na gaveta e não toca, que é o defeito
 * mais frustrante possível num app de lembrete.
 */
async function prepararCanal(): Promise<void> {
  if (Capacitor.getPlatform() !== 'android') return;
  try {
    await LocalNotifications.createChannel({
      id: CANAL,
      name: 'Lembretes',
      description: 'Avisos de tarefas e compromissos.',
      importance: 5, // IMPORTANCE_HIGH: aparece na tela e toca
      visibility: 1, // público na tela de bloqueio
      vibration: true,
    });
  } catch {
    /* canal já existe, ou o Android é antigo demais para ter canal */
  }
}

/**
 * Só OLHA a permissão. Não pede.
 *
 * A separação entre olhar e pedir existe por causa do que o primeiro teste no
 * Android mostrou: a sincronização rodava no arranque e pedia a permissão de
 * notificação **por cima da tela de apresentação**, antes de a pessoa ter visto
 * o que o aplicativo faz. Pedir assim é a forma mais confiável de ouvir "não" —
 * e "não" no Android 13+ é caro: o sistema não pergunta de novo, e a pessoa
 * precisa ir às configurações do aparelho para desfazer.
 */
async function olharPermissao(): Promise<EstadoDoAgendador['permissao']> {
  if (!rodandoNoAparelho()) return 'indisponivel';
  try {
    const atual = await LocalNotifications.checkPermissions();
    if (atual.display === 'granted') return 'concedida';
    return atual.display === 'denied' ? 'negada' : 'nao-pedida';
  } catch {
    return 'indisponivel';
  }
}

/**
 * Pede a permissão de notificação — a pedido de um toque dela, nunca sozinho.
 *
 * No Android 13 em diante ela é explícita e o app começa SEM ela; antes disso
 * vinha concedida de fábrica. Chamar isto num aparelho antigo é inofensivo.
 */
export async function pedirPermissaoNativa(): Promise<EstadoDoAgendador['permissao']> {
  if (!rodandoNoAparelho()) return 'indisponivel';
  try {
    const pedida = await LocalNotifications.requestPermissions();
    return pedida.display === 'granted' ? 'concedida' : 'negada';
  } catch {
    return 'indisponivel';
  }
}

function paraOPlugin(a: AvisoNativo) {
  return {
    id: a.id,
    title: a.titulo,
    body: a.mensagem,
    schedule: {
      at: new Date(a.quando),
      /*
       * `allowWhileIdle` é o que faz o alarme furar o Doze — o modo de economia
       * em que o Android agrupa alarmes e os atrasa até meia hora. Sem isto, o
       * aviso das 07:00 pode chegar às 07:25, e num app de agenda um lembrete
       * atrasado é um lembrete perdido.
       */
      allowWhileIdle: true,
    },
    channelId: CANAL,
    smallIcon: 'ic_stat_icone',
    extra: { tela: a.tela, chave: a.chave },
  };
}

/**
 * Põe o sistema em dia com o estado do app.
 *
 * Chamada barata e idempotente: pode rodar a cada abertura, a cada mudança de
 * tarefa e a cada virada de dia.
 */
export async function sincronizarAlarmes(
  estado: EstadoDominio,
  agora: Date,
): Promise<EstadoDoAgendador> {
  if (!rodandoNoAparelho()) {
    return {
      disponivel: false,
      permissao: 'indisponivel',
      registrados: 0,
      adiados: 0,
      explicacao:
        'No navegador, o aviso só chega com o aplicativo aberto ou em segundo plano. ' +
        'Com ele fechado, quem avisa é o aplicativo instalado.',
    };
  }

  const permissao = await olharPermissao();
  if (permissao !== 'concedida') {
    const { avisos } = avisosParaAgendar(estado, agora);
    return {
      disponivel: true,
      permissao,
      registrados: 0,
      adiados: 0,
      explicacao:
        permissao === 'negada'
          ? 'As notificações estão desligadas para este aplicativo nas configurações do aparelho. ' +
            'Enquanto estiverem, o aviso só aparece aqui dentro.'
          : avisos.length > 0
            ? `${avisos.length} ${avisos.length === 1 ? 'lembrete espera' : 'lembretes esperam'} sua permissão para tocar com o aplicativo fechado.`
            : 'Quando você permitir as notificações, os lembretes passam a tocar com o aplicativo fechado.',
    };
  }

  await prepararCanal();

  const { avisos, adiados } = avisosParaAgendar(estado, agora);

  try {
    /*
     * RECONCILIAR. O plugin sobrescreve alarme de mesmo id, então reagendar é
     * seguro — mas o que SUMIU do estado (tarefa concluída, lembrete tirado,
     * prova adiada) continuaria registrado no sistema para sempre. Por isso o
     * cancelamento do que sobra vem primeiro.
     */
    const pendentesNoSistema = await LocalNotifications.getPending();
    const devidos = new Set(avisos.map((a) => a.id));
    const sobrando = pendentesNoSistema.notifications.filter((n) => !devidos.has(n.id));
    if (sobrando.length > 0) {
      await LocalNotifications.cancel({ notifications: sobrando.map((n) => ({ id: n.id })) });
    }

    if (avisos.length > 0) {
      await LocalNotifications.schedule({ notifications: avisos.map(paraOPlugin) });
    }

    return {
      disponivel: true,
      permissao: 'concedida',
      registrados: avisos.length,
      adiados,
      explicacao:
        avisos.length === 0
          ? 'Nenhum lembrete futuro para avisar. Os que você criar entram sozinhos.'
          : `${avisos.length} ${avisos.length === 1 ? 'lembrete registrado' : 'lembretes registrados'} no aparelho. ` +
            'Eles tocam mesmo com o aplicativo fechado, e sobrevivem a reiniciar o celular.',
    };
  } catch (erro) {
    return {
      disponivel: true,
      permissao: 'concedida',
      registrados: 0,
      adiados: 0,
      explicacao:
        'NÃO FOI POSSÍVEL VALIDAR o agendamento no aparelho. ' +
        (erro instanceof Error ? erro.message : 'Erro desconhecido.'),
    };
  }
}

/**
 * Tocar no aviso do sistema abre o app na tela certa.
 *
 * Devolve a função de desligar, para o React limpar ao desmontar.
 */
export function aoTocarNoAviso(ir: (tela: string) => void): () => void {
  if (!rodandoNoAparelho()) return () => undefined;

  const promessa = LocalNotifications.addListener('localNotificationActionPerformed', (acao) => {
    const tela = acao.notification.extra?.tela;
    if (typeof tela === 'string') ir(tela);
  });

  return () => {
    void promessa.then((ouvinte) => ouvinte.remove()).catch(() => undefined);
  };
}
