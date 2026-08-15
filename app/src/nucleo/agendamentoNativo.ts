/**
 * O que precisa ser entregue ao SISTEMA OPERACIONAL para tocar com o app fechado.
 *
 * ─── por que este arquivo existe ─────────────────────────────────────────
 *
 * O ADR-003 diz que o nível 3 — aviso com o aplicativo fechado — "só o APK
 * resolve". Isso está certo e é incompleto, e a diferença custou uma auditoria:
 *
 *   **Empacotar o app web num APK NÃO faz o lembrete tocar com ele fechado.**
 *
 * Dentro de um APK, o app continua rodando numa WebView. Quando a pessoa fecha
 * o aplicativo, o processo morre: o service worker morre junto, e
 * `showNotification` nunca é chamado. O WebView do Android não acorda service
 * worker em segundo plano — só o Chrome faz isso, e só com Web Push, que exige
 * um servidor que este app não tem e não vai ter (ADR-002).
 *
 * O que toca com o app fechado é o **AlarmManager do Android**: um alarme
 * registrado no sistema, que dispara mesmo sem o app existir na memória, e que
 * o sistema **reagenda sozinho depois de o aparelho reiniciar**.
 *
 * Este módulo é a metade pura dessa história: dado o estado e o relógio,
 * **quais alarmes deveriam estar registrados no sistema agora**. Quem conversa
 * com o Android é `servicos/agendadorNativo.ts` — aqui não há plugin, não há
 * `window`, e por isso isto é testável.
 */

import type { EstadoDominio, Instante, Lembrete } from './tipos';
import { dentroDoSilencio, deInstante, minutosDaHora, paraInstante } from './datas';
import { rotuloDaAntecedencia } from './lembretes';

export interface AvisoNativo {
  /**
   * O Android identifica alarme por inteiro de 32 bits.
   *
   * Derivado da chave, e por isso **estável**: reagendar o mesmo lembrete
   * substitui o alarme em vez de criar um segundo. Sem estabilidade, cada
   * abertura do app empilharia uma cópia do mesmo aviso.
   */
  id: number;
  chave: string;
  titulo: string;
  mensagem: string;
  /** já com o horário de silêncio aplicado */
  quando: Instante;
  tela: string;
}

/**
 * Quantos alarmes registrar de uma vez.
 *
 * O Android limita alarmes exatos por aplicativo, e registrar quinhentos para
 * o semestre inteiro não ajuda ninguém: os distantes serão reagendados nas
 * próximas aberturas, muito antes de a data chegar. O que fica de fora é
 * **devolvido em `adiados`**, não engolido em silêncio.
 */
export const LIMITE_DE_ALARMES = 60;

/** Hash estável de string para inteiro positivo de 31 bits (djb2 truncado). */
export function idNumerico(chave: string): number {
  let h = 5381;
  for (let i = 0; i < chave.length; i++) {
    h = ((h << 5) + h + chave.charCodeAt(i)) | 0;
  }
  return Math.abs(h) % 2_000_000_000;
}

/**
 * Empurra para o fim do silêncio o aviso que cairia dentro dele.
 *
 * Aqui está a diferença mais delicada entre o motor de dentro do app e o
 * alarme do sistema. O motor de dentro pode reavaliar a cada minuto e segurar
 * o aviso enquanto o silêncio durar. **O alarme do sistema não reavalia nada**:
 * ele toca na hora marcada, e às 3 da manhã acorda a pessoa. Então o desvio
 * precisa ser calculado ANTES, no ato de agendar.
 */
function comSilencioAplicado(quando: Date, estado: EstadoDominio): Date {
  const silencio = estado.perfil.configNotificacoes.silencio;
  if (!dentroDoSilencio(quando, silencio, 'lembrete')) return quando;

  const fimMin = minutosDaHora(silencio.fim);
  const alvo = new Date(quando);
  alvo.setHours(Math.floor(fimMin / 60), fimMin % 60, 0, 0);
  // se o silêncio começou na véspera, o fim já é hoje; senão, é amanhã
  if (alvo.getTime() <= quando.getTime()) alvo.setDate(alvo.getDate() + 1);
  return alvo;
}

function mensagemDe(l: Lembrete, horario: string | undefined): string {
  if (l.minutosAntes === 0) return horario ? `É agora — ${horario}.` : 'É agora.';
  const quanto = rotuloDaAntecedencia(l.minutosAntes).replace(' antes', '');
  return horario ? `Começa em ${quanto}, às ${horario}.` : `Começa em ${quanto}.`;
}

/**
 * Os alarmes que deveriam estar registrados no sistema neste instante.
 *
 * Só o **futuro** entra. O que já venceu é assunto do motor de dentro do app,
 * que recalcula pelo que está gravado assim que ela abre — comportamento já
 * provado pela bancada `qa/reinicio.mjs`. Registrar alarme para o passado faria
 * o aparelho tocar tudo de uma vez ao ligar.
 */
export function avisosParaAgendar(
  estado: EstadoDominio,
  agora: Date,
  limite: number = LIMITE_DE_ALARMES,
): { avisos: AvisoNativo[]; adiados: number } {
  const agoraMs = agora.getTime();
  const saida: AvisoNativo[] = [];

  const varrer = (
    tipo: 'tarefa' | 'evento',
    titulo: string,
    horario: string | undefined,
    lembretes: Lembrete[],
    encerrado: boolean,
  ) => {
    if (encerrado) return; // §20.12: concluir cancela os lembretes futuros
    for (const l of lembretes) {
      if (l.status !== 'agendado' || !l.disparaEm) continue;

      const bruto = deInstante(l.disparaEm);
      if (bruto.getTime() <= agoraMs) continue;

      const quando = comSilencioAplicado(bruto, estado);
      const chave = `lembrete:${l.id}`;
      saida.push({
        id: idNumerico(chave),
        chave,
        titulo,
        mensagem: mensagemDe(l, horario),
        quando: paraInstante(quando),
        tela: tipo === 'evento' ? 'agenda' : 'tarefas',
      });
    }
  };

  for (const t of estado.tarefas) {
    varrer(
      'tarefa',
      t.titulo,
      t.horario,
      t.lembretes,
      t.status === 'concluida' || t.status === 'arquivada',
    );
  }
  for (const e of estado.eventos) {
    varrer('evento', e.titulo, e.horaInicio, e.lembretes, false);
  }

  saida.sort((a, b) => (a.quando < b.quando ? -1 : a.quando > b.quando ? 1 : 0));

  return { avisos: saida.slice(0, limite), adiados: Math.max(0, saida.length - limite) };
}
