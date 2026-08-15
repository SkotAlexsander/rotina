import { describe, it, expect } from 'vitest';
import {
  calcularDisparo,
  montarLembrete,
  refazerLembretes,
  estaVencido,
  pendentes,
  rotuloDaAntecedencia,
  HORA_PADRAO_SEM_HORARIO,
} from '@nucleo/lembretes';
import { paraInstante } from '@nucleo/datas';
import { em } from './ajudantes';
import type { Lembrete } from '@nucleo/tipos';

const HOJE = '2026-08-14';

describe('quando o lembrete deve tocar', () => {
  it('desconta a antecedência do horário do alvo', () => {
    expect(calcularDisparo(HOJE, '19:00', 30)).toBe(paraInstante(em(HOJE, '18:30')));
    expect(calcularDisparo(HOJE, '19:00', 60)).toBe(paraInstante(em(HOJE, '18:00')));
    expect(calcularDisparo(HOJE, '19:00', 0)).toBe(paraInstante(em(HOJE, '19:00')));
  });

  it('atravessa a meia-noite para trás', () => {
    expect(calcularDisparo(HOJE, '00:30', 60)).toBe(paraInstante(em('2026-08-13', '23:30')));
  });

  it('um dia antes é um dia antes, não "ontem de madrugada"', () => {
    expect(calcularDisparo(HOJE, '19:00', 24 * 60)).toBe(paraInstante(em('2026-08-13', '19:00')));
  });

  /*
   * Sem horário, o alvo vale como 9h. Avisar às 00:00 de que "isso vence hoje"
   * é acordar alguém para uma informação que ela não pode usar.
   */
  it('tarefa sem horário é tratada como sendo das 9h', () => {
    expect(calcularDisparo(HOJE, undefined, 0)).toBe(paraInstante(em(HOJE, HORA_PADRAO_SEM_HORARIO)));
    expect(calcularDisparo(HOJE, undefined, 60)).toBe(paraInstante(em(HOJE, '08:00')));
  });

  it('sem dia não há quando tocar — devolve null em vez de inventar hoje', () => {
    expect(calcularDisparo(undefined, '19:00', 30)).toBeNull();
    expect(calcularDisparo(undefined, undefined, 30)).toBeNull();
  });
});

describe('montar', () => {
  it('nasce agendado, com o disparo já calculado', () => {
    const l = montarLembrete('l1', HOJE, '19:00', 30);
    expect(l).toEqual({
      id: 'l1',
      minutosAntes: 30,
      disparaEm: paraInstante(em(HOJE, '18:30')),
      status: 'agendado',
    });
  });

  it('marca quando foi o sistema que sugeriu', () => {
    expect(montarLembrete('l1', HOJE, '19:00', 30, true).sugeridoPeloSistema).toBe(true);
    expect(montarLembrete('l1', HOJE, '19:00', 30).sugeridoPeloSistema).toBeUndefined();
  });
});

describe('refazer quando o alvo muda de dia ou de hora', () => {
  const agendado: Lembrete = {
    id: 'l1',
    minutosAntes: 30,
    disparaEm: paraInstante(em(HOJE, '18:30')),
    status: 'agendado',
  };

  it('mover a tarefa move o lembrete junto', () => {
    const [refeito] = refazerLembretes([agendado], '2026-08-20', '19:00');
    expect(refeito?.disparaEm).toBe(paraInstante(em('2026-08-20', '18:30')));
  });

  it('mudar só a hora também', () => {
    const [refeito] = refazerLembretes([agendado], HOJE, '08:00');
    expect(refeito?.disparaEm).toBe(paraInstante(em(HOJE, '07:30')));
  });

  it('tirar a data deixa o lembrete sem quando tocar', () => {
    const [refeito] = refazerLembretes([agendado], undefined, undefined);
    expect(refeito?.disparaEm).toBeNull();
  });

  it('o que JÁ disparou não é reagendado — tocaria de novo por algo que passou', () => {
    const disparado: Lembrete = { ...agendado, status: 'disparado' };
    const [refeito] = refazerLembretes([disparado], '2026-09-01', '19:00');
    expect(refeito?.disparaEm).toBe(agendado.disparaEm);
  });

  it('o que ela cancelou continua cancelado', () => {
    const cancelado: Lembrete = { ...agendado, status: 'cancelado' };
    const [refeito] = refazerLembretes([cancelado], '2026-09-01', '19:00');
    expect(refeito?.status).toBe('cancelado');
    expect(refeito?.disparaEm).toBe(agendado.disparaEm);
  });
});

describe('estado na tela', () => {
  const l = (over: Partial<Lembrete>): Lembrete => ({
    id: 'x',
    minutosAntes: 30,
    disparaEm: paraInstante(em(HOJE, '18:30')),
    status: 'agendado',
    ...over,
  });

  it('vencido é o que passou da hora e ainda está agendado', () => {
    expect(estaVencido(l({}), em(HOJE, '18:31'))).toBe(true);
    expect(estaVencido(l({}), em(HOJE, '18:29'))).toBe(false);
    expect(estaVencido(l({ status: 'disparado' }), em(HOJE, '19:00'))).toBe(false);
    expect(estaVencido(l({ disparaEm: null }), em(HOJE, '19:00'))).toBe(false);
  });

  it('pendentes vêm em ordem, do mais próximo ao mais distante', () => {
    const lista = [
      l({ id: 'tarde', disparaEm: paraInstante(em(HOJE, '18:30')) }),
      l({ id: 'cedo', disparaEm: paraInstante(em(HOJE, '08:00')) }),
      l({ id: 'cancelado', status: 'cancelado' }),
      l({ id: 'sem-data', disparaEm: null }),
    ];
    expect(pendentes(lista).map((x) => x.id)).toEqual(['cedo', 'tarde']);
  });
});

describe('como se lê a antecedência', () => {
  it('usa as palavras das opções conhecidas', () => {
    expect(rotuloDaAntecedencia(0)).toBe('Na hora');
    expect(rotuloDaAntecedencia(30)).toBe('30 min antes');
    expect(rotuloDaAntecedencia(60)).toBe('1 hora antes');
    expect(rotuloDaAntecedencia(24 * 60)).toBe('1 dia antes');
  });

  it('e monta a frase para um valor personalizado', () => {
    expect(rotuloDaAntecedencia(48 * 60)).toBe('2 dias antes');
    expect(rotuloDaAntecedencia(3 * 60)).toBe('3 horas antes');
    expect(rotuloDaAntecedencia(45)).toBe('45 min antes');
  });
});
