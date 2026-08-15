/**
 * O que vai para o AlarmManager do Android.
 *
 * Estes testes existem por causa de uma falha de auditoria: o app prometia
 * "aviso com o aplicativo fechado no APK" e empacotar o PWA não entrega isso —
 * dentro da WebView o service worker morre junto com o app. Quem toca com o
 * app fechado é o alarme do sistema, e é ele que se calcula aqui.
 */
import { describe, it, expect } from 'vitest';
import {
  avisosParaAgendar,
  idNumerico,
  LIMITE_DE_ALARMES,
} from '@nucleo/agendamentoNativo';
import { montarLembrete } from '@nucleo/lembretes';
import { estado, evento, perfil, tarefa } from './ajudantes';
import type { Lembrete } from '@nucleo/tipos';

const AGORA = new Date(2026, 7, 15, 10, 0, 0); // 15/08/2026, 10:00 local

/** Um lembrete "na hora" para a data/hora dadas. */
const lembreteEm = (id: string, data: string, hora: string, minutosAntes = 0): Lembrete =>
  montarLembrete(id, data, hora, minutosAntes);

describe('o identificador do alarme', () => {
  it('é estável: a mesma chave dá sempre o mesmo número', () => {
    expect(idNumerico('lembrete:abc')).toBe(idNumerico('lembrete:abc'));
  });

  it('é diferente para chaves diferentes', () => {
    expect(idNumerico('lembrete:abc')).not.toBe(idNumerico('lembrete:abd'));
  });

  /*
   * O Android identifica alarme por int de 32 bits. Um id negativo ou grande
   * demais é recusado pelo sistema — e a recusa é silenciosa.
   */
  it('cabe num inteiro positivo de 32 bits', () => {
    for (const chave of ['a', 'lembrete:' + 'x'.repeat(200), '', 'ção-ç~']) {
      const n = idNumerico(chave);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(2 ** 31 - 1);
    }
  });
});

describe('o que entra no agendamento', () => {
  it('agenda o lembrete futuro de uma tarefa', () => {
    const e = estado({
      tarefas: [
        tarefa({
          titulo: 'Prova de Bioquímica',
          data: '2026-08-16',
          horario: '14:00',
          lembretes: [lembreteEm('l1', '2026-08-16', '14:00', 30)],
        }),
      ],
    });
    const { avisos } = avisosParaAgendar(e, AGORA);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]!.titulo).toBe('Prova de Bioquímica');
    expect(avisos[0]!.mensagem).toContain('30 min');
    expect(avisos[0]!.mensagem).toContain('14:00');
  });

  /*
   * O passado NÃO entra. O motor de dentro do app já o recupera na abertura
   * (provado em qa/reinicio.mjs). Agendar o passado faria o aparelho despejar
   * tudo de uma vez no instante em que ligasse.
   */
  it('ignora o que já venceu — quem cuida disso é o motor na abertura', () => {
    const e = estado({
      tarefas: [
        tarefa({
          data: '2026-08-15',
          horario: '09:00',
          lembretes: [lembreteEm('l1', '2026-08-15', '09:00')],
        }),
      ],
    });
    expect(avisosParaAgendar(e, AGORA).avisos).toHaveLength(0);
  });

  it('não agenda lembrete de tarefa concluída nem arquivada', () => {
    const lembretes = [lembreteEm('l1', '2026-08-16', '14:00')];
    for (const status of ['concluida', 'arquivada'] as const) {
      const e = estado({ tarefas: [tarefa({ status, data: '2026-08-16', horario: '14:00', lembretes })] });
      expect(avisosParaAgendar(e, AGORA).avisos).toHaveLength(0);
    }
  });

  it('não agenda lembrete cancelado nem já disparado', () => {
    for (const status of ['cancelado', 'disparado'] as const) {
      const l = { ...lembreteEm('l1', '2026-08-16', '14:00'), status };
      const e = estado({ tarefas: [tarefa({ data: '2026-08-16', horario: '14:00', lembretes: [l] })] });
      expect(avisosParaAgendar(e, AGORA).avisos).toHaveLength(0);
    }
  });

  it('agenda também os lembretes de compromisso, mirando a Agenda', () => {
    const e = estado({
      eventos: [
        evento({
          titulo: 'Aula de Patologia',
          data: '2026-08-17',
          horaInicio: '08:00',
          lembretes: [lembreteEm('l1', '2026-08-17', '08:00', 60)],
        }),
      ],
    });
    const { avisos } = avisosParaAgendar(e, AGORA);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]!.tela).toBe('agenda');
  });

  it('devolve em ordem de horário, do mais próximo ao mais distante', () => {
    const e = estado({
      tarefas: [
        tarefa({ titulo: 'depois', data: '2026-08-20', horario: '10:00', lembretes: [lembreteEm('l2', '2026-08-20', '10:00')] }),
        tarefa({ titulo: 'antes', data: '2026-08-16', horario: '10:00', lembretes: [lembreteEm('l1', '2026-08-16', '10:00')] }),
      ],
    });
    expect(avisosParaAgendar(e, AGORA).avisos.map((a) => a.titulo)).toEqual(['antes', 'depois']);
  });
});

describe('o horário de silêncio, que o alarme do sistema não sabe respeitar sozinho', () => {
  /*
   * A diferença que motiva o desvio: o motor de dentro do app reavalia a cada
   * minuto e segura o aviso. O alarme do sistema toca na hora marcada e pronto
   * — às 3 da manhã, acorda a pessoa. O desvio tem de ser calculado ao agendar.
   */
  it('empurra para o fim do silêncio o aviso da madrugada', () => {
    const e = estado({
      tarefas: [
        tarefa({
          data: '2026-08-16',
          horario: '03:00',
          lembretes: [lembreteEm('l1', '2026-08-16', '03:00')],
        }),
      ],
    });
    const { avisos } = avisosParaAgendar(e, AGORA);
    const quando = new Date(avisos[0]!.quando);
    expect(quando.getHours()).toBe(7); // fim do silêncio padrão
    expect(quando.getDate()).toBe(16); // no mesmo dia, não no seguinte
  });

  it('não mexe no aviso que já cai fora do silêncio', () => {
    const e = estado({
      tarefas: [
        tarefa({ data: '2026-08-16', horario: '14:00', lembretes: [lembreteEm('l1', '2026-08-16', '14:00')] }),
      ],
    });
    const quando = new Date(avisosParaAgendar(e, AGORA).avisos[0]!.quando);
    expect(quando.getHours()).toBe(14);
  });

  /*
   * 23:30 é DEPOIS do início do silêncio (22:00), então o fim que vale é o das
   * 07:00 do dia SEGUINTE. Sem essa conta, o aviso voltaria para as 07:00 do
   * mesmo dia — 16 horas no passado, e o alarme dispararia na hora.
   */
  it('o silêncio que cruza a meia-noite joga o aviso para a manhã seguinte', () => {
    const e = estado({
      tarefas: [
        tarefa({ data: '2026-08-16', horario: '23:30', lembretes: [lembreteEm('l1', '2026-08-16', '23:30')] }),
      ],
    });
    const quando = new Date(avisosParaAgendar(e, AGORA).avisos[0]!.quando);
    expect(quando.getDate()).toBe(17);
    expect(quando.getHours()).toBe(7);
  });

  it('com o silêncio desligado, o aviso da madrugada fica na madrugada', () => {
    const p = perfil();
    p.configNotificacoes.silencio = { ...p.configNotificacoes.silencio, ativo: false };
    const e = estado({
      perfil: p,
      tarefas: [
        tarefa({ data: '2026-08-16', horario: '03:00', lembretes: [lembreteEm('l1', '2026-08-16', '03:00')] }),
      ],
    });
    expect(new Date(avisosParaAgendar(e, AGORA).avisos[0]!.quando).getHours()).toBe(3);
  });
});

describe('o teto de alarmes', () => {
  const muitas = (quantos: number) =>
    estado({
      tarefas: Array.from({ length: quantos }, (_, i) =>
        tarefa({
          id: `t${i}`,
          titulo: `Tarefa ${i}`,
          data: '2026-09-16',
          horario: '10:00',
          lembretes: [{ ...lembreteEm(`l${i}`, '2026-09-16', '10:00'), id: `l${i}` }],
        }),
      ),
    });

  it('corta no limite e DIZ quantos ficaram de fora', () => {
    const { avisos, adiados } = avisosParaAgendar(muitas(LIMITE_DE_ALARMES + 7), AGORA);
    expect(avisos).toHaveLength(LIMITE_DE_ALARMES);
    expect(adiados).toBe(7);
  });

  it('quando cabe tudo, não adia nada', () => {
    expect(avisosParaAgendar(muitas(3), AGORA).adiados).toBe(0);
  });
});
