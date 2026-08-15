/**
 * Lembretes — §18 e §19 do PDF, §19 e §20 do prompt 04.
 *
 * O motor de notificações sabe disparar um lembrete; este arquivo é o que
 * permite CRIAR um. São coisas diferentes, e a distinção importa: durante boa
 * parte da construção o app sabia avisar sozinho e a pessoa não conseguia
 * pedir nada — o que deixava metade da promessa de fora.
 *
 * A regra que decide o formato: o instante de disparo é **calculado e
 * guardado**, não recalculado toda vez. Se a tarefa mudar de dia ou de hora,
 * os lembretes dela são refeitos — e é por isso que `refazerLembretes` existe.
 * Sem ela, mover a prova de quinta para sexta deixaria o aviso tocando na
 * quinta.
 */

import type { Data, Hora, Instante, Lembrete } from './tipos';
import { instanteDe, paraInstante } from './datas';

/** As antecedências do §18 do PDF, mais "na hora". */
export const ANTECEDENCIAS = [
  { minutos: 0, rotulo: 'Na hora' },
  { minutos: 5, rotulo: '5 min antes' },
  { minutos: 15, rotulo: '15 min antes' },
  { minutos: 30, rotulo: '30 min antes' },
  { minutos: 60, rotulo: '1 hora antes' },
  { minutos: 120, rotulo: '2 horas antes' },
  { minutos: 24 * 60, rotulo: '1 dia antes' },
] as const;

export function rotuloDaAntecedencia(minutos: number): string {
  const conhecida = ANTECEDENCIAS.find((a) => a.minutos === minutos);
  if (conhecida) return conhecida.rotulo;
  if (minutos % (24 * 60) === 0) {
    const dias = minutos / (24 * 60);
    return `${dias} ${dias === 1 ? 'dia' : 'dias'} antes`;
  }
  if (minutos % 60 === 0) {
    const horas = minutos / 60;
    return `${horas} ${horas === 1 ? 'hora' : 'horas'} antes`;
  }
  return `${minutos} min antes`;
}

/**
 * O instante em que o lembrete deve tocar.
 *
 * Devolve `null` quando o alvo não tem dia — lembrete sem data não tem quando
 * tocar, e inventar um "hoje" seria pior que não criar.
 *
 * Sem horário, o alvo é tratado como sendo das 9h: é a hora em que um aviso de
 * "isso vence hoje" é útil, e não às 00:00, quando ninguém está acordado para
 * fazer nada a respeito.
 */
export const HORA_PADRAO_SEM_HORARIO: Hora = '09:00';

export function calcularDisparo(
  data: Data | undefined,
  horario: Hora | undefined,
  minutosAntes: number,
): Instante | null {
  if (!data) return null;
  const base = instanteDe(data, horario ?? HORA_PADRAO_SEM_HORARIO);
  return paraInstante(new Date(base.getTime() - minutosAntes * 60_000));
}

export function montarLembrete(
  id: string,
  data: Data | undefined,
  horario: Hora | undefined,
  minutosAntes: number,
  sugeridoPeloSistema = false,
): Lembrete {
  return {
    id,
    minutosAntes,
    disparaEm: calcularDisparo(data, horario, minutosAntes),
    status: 'agendado',
    ...(sugeridoPeloSistema ? { sugeridoPeloSistema } : {}),
  };
}

/**
 * Refaz os horários de disparo depois que o alvo mudou de dia ou de hora.
 *
 * O que já disparou fica como está: reagendar o passado faria o aviso tocar de
 * novo por uma coisa que já aconteceu. O que foi cancelado também fica —
 * cancelar é decisão da pessoa, e mexer no dia não a desfaz.
 */
export function refazerLembretes(
  lembretes: Lembrete[],
  data: Data | undefined,
  horario: Hora | undefined,
): Lembrete[] {
  return lembretes.map((l) =>
    l.status === 'agendado'
      ? { ...l, disparaEm: calcularDisparo(data, horario, l.minutosAntes) }
      : l,
  );
}

/** Já passou da hora e ainda não disparou? Usado para avisar na tela. */
export function estaVencido(lembrete: Lembrete, agora: Date): boolean {
  if (lembrete.status !== 'agendado' || !lembrete.disparaEm) return false;
  return new Date(lembrete.disparaEm).getTime() <= agora.getTime();
}

/** Os que ainda vão tocar, do mais próximo para o mais distante. */
export function pendentes(lembretes: Lembrete[]): Lembrete[] {
  return lembretes
    .filter((l) => l.status === 'agendado' && l.disparaEm)
    .sort((a, b) => (a.disparaEm! < b.disparaEm! ? -1 : 1));
}
