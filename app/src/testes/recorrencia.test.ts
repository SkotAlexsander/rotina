import { describe, it, expect } from 'vitest';
import {
  recorrenciaValida,
  ocorreNaData,
  ocorrenciasEntre,
  proximaOcorrencia,
  recorrenciaEmPalavras,
} from '@nucleo/recorrencia';
import type { Recorrencia } from '@nucleo/tipos';

const r = (campos: Partial<Recorrencia> & Pick<Recorrencia, 'tipo'>): Recorrencia => ({
  intervalo: 1,
  ...campos,
});

describe('validação da regra', () => {
  it('recusa intervalo que não faz sentido', () => {
    expect(recorrenciaValida(r({ tipo: 'diaria', intervalo: 0 }))).toBe(false);
    expect(recorrenciaValida(r({ tipo: 'diaria', intervalo: -1 }))).toBe(false);
    expect(recorrenciaValida(r({ tipo: 'diaria', intervalo: 1.5 }))).toBe(false);
  });

  it('"dias da semana" sem dia nenhum é regra vazia', () => {
    expect(recorrenciaValida(r({ tipo: 'dias_semana', diasSemana: [] }))).toBe(false);
    expect(recorrenciaValida(r({ tipo: 'dias_semana', diasSemana: [7] }))).toBe(false);
    expect(recorrenciaValida(r({ tipo: 'dias_semana', diasSemana: [1, 3, 5] }))).toBe(true);
  });

  it('dia do mês fora de 1..31 é inválido', () => {
    expect(recorrenciaValida(r({ tipo: 'mensal', diaDoMes: 0 }))).toBe(false);
    expect(recorrenciaValida(r({ tipo: 'mensal', diaDoMes: 32 }))).toBe(false);
    expect(recorrenciaValida(r({ tipo: 'mensal', diaDoMes: 31 }))).toBe(true);
  });
});

describe('diária', () => {
  it('todo dia', () => {
    const regra = r({ tipo: 'diaria' });
    expect(ocorreNaData('2026-08-14', regra, '2026-08-14')).toBe(true);
    expect(ocorreNaData('2026-08-14', regra, '2026-08-15')).toBe(true);
    expect(ocorreNaData('2026-08-14', regra, '2026-09-01')).toBe(true);
  });

  it('a cada 3 dias', () => {
    const regra = r({ tipo: 'diaria', intervalo: 3 });
    expect(ocorreNaData('2026-08-14', regra, '2026-08-17')).toBe(true);
    expect(ocorreNaData('2026-08-14', regra, '2026-08-16')).toBe(false);
  });

  it('nunca ocorre antes da origem', () => {
    expect(ocorreNaData('2026-08-14', r({ tipo: 'diaria' }), '2026-08-13')).toBe(false);
  });

  it('para na data limite', () => {
    const regra = r({ tipo: 'diaria', ate: '2026-08-16' });
    expect(ocorreNaData('2026-08-14', regra, '2026-08-16')).toBe(true);
    expect(ocorreNaData('2026-08-14', regra, '2026-08-17')).toBe(false);
  });
});

describe('dias específicos da semana — o caso "academia: segunda, quarta e sexta"', () => {
  const academia = r({ tipo: 'dias_semana', diasSemana: [1, 3, 5] });

  it('cai só nos dias escolhidos', () => {
    // 2026-08-10 é segunda
    expect(ocorreNaData('2026-08-10', academia, '2026-08-10')).toBe(true); // seg
    expect(ocorreNaData('2026-08-10', academia, '2026-08-11')).toBe(false); // ter
    expect(ocorreNaData('2026-08-10', academia, '2026-08-12')).toBe(true); // qua
    expect(ocorreNaData('2026-08-10', academia, '2026-08-14')).toBe(true); // sex
    expect(ocorreNaData('2026-08-10', academia, '2026-08-15')).toBe(false); // sáb
  });

  it('lista a semana inteira', () => {
    expect(ocorrenciasEntre('2026-08-10', academia, '2026-08-10', '2026-08-16'))
      .toEqual(['2026-08-10', '2026-08-12', '2026-08-14']);
  });

  it('a cada 2 semanas pula a semana do meio', () => {
    const quinzenal = r({ tipo: 'dias_semana', diasSemana: [1], intervalo: 2 });
    expect(ocorrenciasEntre('2026-08-10', quinzenal, '2026-08-10', '2026-09-07'))
      .toEqual(['2026-08-10', '2026-08-24', '2026-09-07']);
  });
});

describe('semanal', () => {
  it('mesmo dia da semana, semana após semana', () => {
    const regra = r({ tipo: 'semanal' });
    expect(ocorrenciasEntre('2026-08-14', regra, '2026-08-14', '2026-09-04'))
      .toEqual(['2026-08-14', '2026-08-21', '2026-08-28', '2026-09-04']);
  });
});

describe('mensal — onde mora a armadilha do dia 31', () => {
  it('todo mês no mesmo dia', () => {
    expect(ocorrenciasEntre('2026-01-15', r({ tipo: 'mensal' }), '2026-01-01', '2026-04-30'))
      .toEqual(['2026-01-15', '2026-02-15', '2026-03-15', '2026-04-15']);
  });

  it('dia 31 cai no último dia dos meses curtos, em vez de sumir', () => {
    const dia31 = r({ tipo: 'mensal', diaDoMes: 31 });
    const lista = ocorrenciasEntre('2026-01-31', dia31, '2026-01-01', '2026-05-31');
    expect(lista).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31']);
  });

  it('e em ano bissexto usa o dia 29', () => {
    const dia31 = r({ tipo: 'mensal', diaDoMes: 31 });
    expect(ocorrenciasEntre('2028-01-31', dia31, '2028-02-01', '2028-02-29')).toEqual(['2028-02-29']);
  });

  it('a cada 3 meses', () => {
    expect(ocorrenciasEntre('2026-01-10', r({ tipo: 'mensal', intervalo: 3 }), '2026-01-01', '2026-12-31'))
      .toEqual(['2026-01-10', '2026-04-10', '2026-07-10', '2026-10-10']);
  });

  it('atravessa a virada do ano', () => {
    expect(ocorrenciasEntre('2026-11-05', r({ tipo: 'mensal' }), '2026-12-01', '2027-02-28'))
      .toEqual(['2026-12-05', '2027-01-05', '2027-02-05']);
  });
});

describe('limite por número de vezes', () => {
  it('para depois de N ocorrências, contando a origem como a primeira', () => {
    expect(ocorrenciasEntre('2026-08-14', r({ tipo: 'diaria', vezes: 3 }), '2026-08-14', '2026-08-31'))
      .toEqual(['2026-08-14', '2026-08-15', '2026-08-16']);
  });

  it('o limite conta desde a origem, mesmo consultando uma janela do futuro', () => {
    // 3 vezes a partir de 14/08: 14, 15 e 16. Perguntar do dia 16 em diante só devolve o 16.
    expect(ocorrenciasEntre('2026-08-14', r({ tipo: 'diaria', vezes: 3 }), '2026-08-16', '2026-08-31'))
      .toEqual(['2026-08-16']);
  });

  it('vale para mensal também', () => {
    expect(ocorrenciasEntre('2026-01-10', r({ tipo: 'mensal', vezes: 2 }), '2026-01-01', '2026-12-31'))
      .toEqual(['2026-01-10', '2026-02-10']);
  });
});

describe('próxima ocorrência', () => {
  it('acha a seguinte, nunca a do próprio dia', () => {
    expect(proximaOcorrencia('2026-08-10', r({ tipo: 'dias_semana', diasSemana: [1, 3, 5] }), '2026-08-12'))
      .toBe('2026-08-14');
  });

  it('devolve null quando a regra já acabou', () => {
    expect(proximaOcorrencia('2026-08-14', r({ tipo: 'diaria', ate: '2026-08-16' }), '2026-08-16')).toBeNull();
  });
});

describe('a regra em português', () => {
  it('descreve cada tipo', () => {
    expect(recorrenciaEmPalavras(r({ tipo: 'diaria' }))).toBe('todo dia');
    expect(recorrenciaEmPalavras(r({ tipo: 'diaria', intervalo: 3 }))).toBe('a cada 3 dias');
    expect(recorrenciaEmPalavras(r({ tipo: 'semanal' }))).toBe('toda semana');
    expect(recorrenciaEmPalavras(r({ tipo: 'mensal' }))).toBe('todo mês');
    expect(recorrenciaEmPalavras(r({ tipo: 'mensal', diaDoMes: 5 }))).toBe('todo mês, no dia 5');
  });

  it('lista os dias da semana como se fala', () => {
    expect(recorrenciaEmPalavras(r({ tipo: 'dias_semana', diasSemana: [1, 3, 5] })))
      .toBe('toda segunda, quarta e sexta');
    expect(recorrenciaEmPalavras(r({ tipo: 'dias_semana', diasSemana: [2] }))).toBe('toda terça');
  });

  it('e diz quantas vezes, quando há limite', () => {
    expect(recorrenciaEmPalavras(r({ tipo: 'semanal', vezes: 4 }))).toBe('toda semana, 4 vezes');
  });

  it('regra inválida não vira frase bonita', () => {
    expect(recorrenciaEmPalavras(r({ tipo: 'dias_semana', diasSemana: [] }))).toBe('repetição inválida');
  });
});

describe('desempenho: janela grande não trava', () => {
  it('uma regra diária num ano devolve 365 datas e para no teto', () => {
    const lista = ocorrenciasEntre('2026-01-01', r({ tipo: 'diaria' }), '2026-01-01', '2026-12-31', 400);
    expect(lista).toHaveLength(365);
    const limitada = ocorrenciasEntre('2026-01-01', r({ tipo: 'diaria' }), '2026-01-01', '2026-12-31', 10);
    expect(limitada).toHaveLength(10);
  });
});
