import { describe, it, expect } from 'vitest';
import * as d from '@nucleo/datas';
import type { HorarioSilencio } from '@nucleo/tipos';

describe('validação de data', () => {
  it('aceita data real', () => {
    expect(d.ehDataValida('2026-08-14')).toBe(true);
    expect(d.ehDataValida('2026-02-28')).toBe(true);
  });

  it('aceita 29 de fevereiro em ano bissexto e recusa em ano comum', () => {
    expect(d.ehBissexto(2028)).toBe(true);
    expect(d.ehDataValida('2028-02-29')).toBe(true);
    expect(d.ehBissexto(2027)).toBe(false);
    expect(d.ehDataValida('2027-02-29')).toBe(false);
  });

  it('aplica a regra do século: 2000 é bissexto, 1900 não', () => {
    expect(d.ehBissexto(2000)).toBe(true);
    expect(d.ehBissexto(1900)).toBe(false);
  });

  it('recusa mês, dia e formato inválidos', () => {
    for (const ruim of ['2026-13-01', '2026-00-10', '2026-04-31', '2026-8-14', '14/08/2026', '', 'amanhã']) {
      expect(d.ehDataValida(ruim), ruim).toBe(false);
    }
  });
});

describe('a armadilha do fuso — o motivo do ADR-004', () => {
  it('deData devolve meia-noite LOCAL, não UTC', () => {
    const x = d.deData('2026-08-14');
    expect(x.getFullYear()).toBe(2026);
    expect(x.getMonth()).toBe(7); // agosto
    expect(x.getDate()).toBe(14);
    expect(x.getHours()).toBe(0);
  });

  it('ida e volta não perde o dia (é o que new Date("...") faria a oeste de Greenwich)', () => {
    for (const data of ['2026-01-01', '2026-08-14', '2026-12-31', '2028-02-29']) {
      expect(d.paraData(d.deData(data))).toBe(data);
    }
  });

  it('texto AAAA-MM-DD ordena igual ao calendário', () => {
    const embaralhado = ['2026-12-31', '2026-01-05', '2027-01-01', '2026-01-15'];
    expect([...embaralhado].sort()).toEqual(['2026-01-05', '2026-01-15', '2026-12-31', '2027-01-01']);
  });
});

describe('somar dias e meses', () => {
  it('atravessa a virada do ano', () => {
    expect(d.somarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(d.somarDias('2027-01-01', -1)).toBe('2026-12-31');
  });

  it('atravessa fevereiro nos dois tipos de ano', () => {
    expect(d.somarDias('2028-02-28', 1)).toBe('2028-02-29'); // bissexto
    expect(d.somarDias('2027-02-28', 1)).toBe('2027-03-01'); // comum
    expect(d.somarDias('2028-02-29', 1)).toBe('2028-03-01');
  });

  it('somar mês prende no último dia do mês curto, em vez de vazar', () => {
    expect(d.somarMeses('2026-01-31', 1)).toBe('2026-02-28');
    expect(d.somarMeses('2028-01-31', 1)).toBe('2028-02-29');
    expect(d.somarMeses('2026-03-31', 1)).toBe('2026-04-30');
    expect(d.somarMeses('2026-12-15', 1)).toBe('2027-01-15');
    expect(d.somarMeses('2026-01-15', -1)).toBe('2025-12-15');
  });
});

describe('diasEntre', () => {
  it('conta nos dois sentidos e zera no mesmo dia', () => {
    expect(d.diasEntre('2026-08-14', '2026-08-15')).toBe(1);
    expect(d.diasEntre('2026-08-15', '2026-08-14')).toBe(-1);
    expect(d.diasEntre('2026-08-14', '2026-08-14')).toBe(0);
  });

  it('conta o ano bissexto inteiro', () => {
    expect(d.diasEntre('2028-01-01', '2029-01-01')).toBe(366);
    expect(d.diasEntre('2027-01-01', '2028-01-01')).toBe(365);
  });

  it('não erra na virada do horário de verão (por isso normaliza no meio-dia)', () => {
    // qualquer par de datas consecutivas tem que dar exatamente 1
    for (let i = 0; i < 365; i++) {
      const a = d.somarDias('2026-01-01', i);
      expect(d.diasEntre(a, d.somarDias(a, 1)), a).toBe(1);
    }
  });
});

describe('semana e mês', () => {
  it('a semana começa na segunda quando pedido', () => {
    // 2026-08-14 é uma sexta-feira
    expect(d.diaDaSemana('2026-08-14')).toBe(5);
    expect(d.inicioDaSemana('2026-08-14', 1)).toBe('2026-08-10'); // segunda
    expect(d.fimDaSemana('2026-08-14', 1)).toBe('2026-08-16'); // domingo
  });

  it('a semana começa no domingo quando pedido', () => {
    expect(d.inicioDaSemana('2026-08-14', 0)).toBe('2026-08-09');
    expect(d.fimDaSemana('2026-08-14', 0)).toBe('2026-08-15');
  });

  it('a semana atravessa a virada do mês e a do ano', () => {
    expect(d.inicioDaSemana('2026-01-01', 1)).toBe('2025-12-29');
    expect(d.inicioDaSemana('2026-03-01', 1)).toBe('2026-02-23');
  });

  it('início e fim do mês', () => {
    expect(d.inicioDoMes('2026-08-14')).toBe('2026-08-01');
    expect(d.fimDoMes('2026-08-14')).toBe('2026-08-31');
    expect(d.fimDoMes('2026-02-10')).toBe('2026-02-28');
    expect(d.fimDoMes('2028-02-10')).toBe('2028-02-29');
    expect(d.fimDoMes('2026-04-10')).toBe('2026-04-30');
  });

  it('a grade do mês tem só semanas inteiras e contém o mês todo', () => {
    for (const mes of ['2026-01-15', '2026-02-15', '2028-02-15', '2026-08-15', '2026-11-15']) {
      const grade = d.gradeDoMes(mes, 1);
      expect(grade.length % 7, mes).toBe(0);
      expect(grade.length, mes).toBeGreaterThanOrEqual(28);
      expect(grade.length, mes).toBeLessThanOrEqual(42);
      expect(grade[0]).toBe(d.inicioDaSemana(d.inicioDoMes(mes), 1));
      expect(grade).toContain(d.inicioDoMes(mes));
      expect(grade).toContain(d.fimDoMes(mes));
      // sem buraco nem repetição
      expect(new Set(grade).size).toBe(grade.length);
    }
  });

  it('intervaloDeDatas inclui as duas pontas e devolve vazio se invertido', () => {
    expect(d.intervaloDeDatas('2026-08-14', '2026-08-16')).toEqual([
      '2026-08-14', '2026-08-15', '2026-08-16',
    ]);
    expect(d.intervaloDeDatas('2026-08-14', '2026-08-14')).toEqual(['2026-08-14']);
    expect(d.intervaloDeDatas('2026-08-16', '2026-08-14')).toEqual([]);
  });
});

describe('horário', () => {
  it('valida', () => {
    expect(d.ehHoraValida('00:00')).toBe(true);
    expect(d.ehHoraValida('23:59')).toBe(true);
    expect(d.ehHoraValida('24:00')).toBe(false);
    expect(d.ehHoraValida('12:60')).toBe(false);
    expect(d.ehHoraValida('9:30')).toBe(false);
  });

  it('converte pra minutos e volta', () => {
    expect(d.minutosDaHora('00:00')).toBe(0);
    expect(d.minutosDaHora('08:30')).toBe(510);
    expect(d.minutosDaHora('23:59')).toBe(1439);
    for (let m = 0; m < 1440; m += 7) {
      expect(d.minutosDaHora(d.horaDeMinutos(m))).toBe(m);
    }
  });

  it('somar minutos dá a volta na meia-noite e avisa que virou o dia', () => {
    expect(d.somarMinutos('08:00', 90)).toEqual({ hora: '09:30', diasAdiante: 0 });
    expect(d.somarMinutos('23:30', 60)).toEqual({ hora: '00:30', diasAdiante: 1 });
    expect(d.somarMinutos('23:00', 25 * 60)).toEqual({ hora: '00:00', diasAdiante: 2 });
    expect(d.somarMinutos('00:30', -60)).toEqual({ hora: '23:30', diasAdiante: -1 });
  });
});

describe('horário de silêncio', () => {
  const base: HorarioSilencio = {
    ativo: true, inicio: '22:00', fim: '07:00', diasSemana: [], excecoes: [],
  };
  const em = (data: string, hora: string) => d.instanteDe(data, hora);

  it('a janela que cruza a meia-noite pega a noite inteira', () => {
    expect(d.dentroDoSilencio(em('2026-08-14', '23:30'), base)).toBe(true);
    expect(d.dentroDoSilencio(em('2026-08-14', '22:00'), base)).toBe(true);
    expect(d.dentroDoSilencio(em('2026-08-15', '02:00'), base)).toBe(true);
    expect(d.dentroDoSilencio(em('2026-08-15', '06:59'), base)).toBe(true);
  });

  it('e solta na hora exata do fim', () => {
    expect(d.dentroDoSilencio(em('2026-08-15', '07:00'), base)).toBe(false);
    expect(d.dentroDoSilencio(em('2026-08-14', '12:00'), base)).toBe(false);
    expect(d.dentroDoSilencio(em('2026-08-14', '21:59'), base)).toBe(false);
  });

  it('janela que NÃO cruza a meia-noite (soneca da tarde)', () => {
    const soneca: HorarioSilencio = { ...base, inicio: '13:00', fim: '15:00' };
    expect(d.dentroDoSilencio(em('2026-08-14', '14:00'), soneca)).toBe(true);
    expect(d.dentroDoSilencio(em('2026-08-14', '12:59'), soneca)).toBe(false);
    expect(d.dentroDoSilencio(em('2026-08-14', '15:00'), soneca)).toBe(false);
    expect(d.dentroDoSilencio(em('2026-08-14', '23:00'), soneca)).toBe(false);
  });

  it('desligado nunca silencia', () => {
    expect(d.dentroDoSilencio(em('2026-08-14', '23:30'), { ...base, ativo: false })).toBe(false);
  });

  it('o tipo listado como exceção fura o silêncio', () => {
    const comExcecao: HorarioSilencio = { ...base, excecoes: ['compromisso'] };
    expect(d.dentroDoSilencio(em('2026-08-14', '23:30'), comExcecao, 'compromisso')).toBe(false);
    expect(d.dentroDoSilencio(em('2026-08-14', '23:30'), comExcecao, 'lembrete')).toBe(true);
  });

  it('quando a janela vale só em certos dias, a madrugada conta como o dia em que começou', () => {
    // silêncio só nas sextas: começa sexta 22:00 e tem que valer sábado às 02:00
    const soSexta: HorarioSilencio = { ...base, diasSemana: [5] };
    expect(d.dentroDoSilencio(em('2026-08-14', '23:00'), soSexta)).toBe(true); // sexta
    expect(d.dentroDoSilencio(em('2026-08-15', '02:00'), soSexta)).toBe(true); // sábado de madrugada
    expect(d.dentroDoSilencio(em('2026-08-15', '23:00'), soSexta)).toBe(false); // sábado à noite
  });
});

describe('aniversário e idade', () => {
  it('a idade é calculada, e o aniversário do dia já conta', () => {
    expect(d.calcularIdade('2000-08-14', '2026-08-13')).toBe(25);
    expect(d.calcularIdade('2000-08-14', '2026-08-14')).toBe(26);
    expect(d.calcularIdade('2000-08-14', '2026-08-15')).toBe(26);
    expect(d.calcularIdade('2000-12-31', '2026-01-01')).toBe(25);
  });

  it('recusa data de nascimento no futuro', () => {
    expect(d.ehDataFutura('2027-01-01', '2026-08-14')).toBe(true);
    expect(d.ehDataFutura('2026-08-14', '2026-08-14')).toBe(false);
    expect(d.calcularIdade('2030-01-01', '2026-08-14')).toBeNull();
  });

  it('conta os dias até o próximo aniversário, virando o ano quando já passou', () => {
    expect(d.diasAteAniversario('2000-08-14', '2026-08-14')).toBe(0);
    expect(d.diasAteAniversario('2000-08-21', '2026-08-14')).toBe(7);
    expect(d.diasAteAniversario('2000-08-13', '2026-08-14')).toBe(364); // ano que vem
    expect(d.diasAteAniversario('2000-01-01', '2026-12-31')).toBe(1);
  });

  it('quem nasceu em 29 de fevereiro comemora em 28/02 nos anos comuns', () => {
    expect(d.diasAteAniversario('2000-02-29', '2027-02-28')).toBe(0);
    expect(d.diasAteAniversario('2000-02-29', '2028-02-29')).toBe(0);
    expect(d.diasAteAniversario('2000-02-29', '2028-02-28')).toBe(1);
  });
});

describe('formatação em português', () => {
  it('data por extenso', () => {
    expect(d.formatarDataLonga('2026-08-14')).toMatch(/sexta-feira/);
    expect(d.formatarDataLonga('2026-08-14')).toMatch(/14 de agosto/);
    expect(d.formatarDataCompleta('2026-08-14')).toBe('14 de agosto de 2026');
    expect(d.formatarDataCurta('2026-08-14')).toBe('14/08');
    expect(d.capitalizar(d.formatarMesAno('2026-08-14'))).toBe('Agosto de 2026');
  });

  it('fala da data como uma pessoa falaria', () => {
    const hoje = '2026-08-14';
    expect(d.dataEmPalavras('2026-08-14', hoje)).toBe('hoje');
    expect(d.dataEmPalavras('2026-08-15', hoje)).toBe('amanhã');
    expect(d.dataEmPalavras('2026-08-13', hoje)).toBe('ontem');
    expect(d.dataEmPalavras('2026-08-17', hoje)).toBe('segunda-feira');
    expect(d.dataEmPalavras('2026-08-11', hoje)).toBe('há 3 dias');
    expect(d.dataEmPalavras('2026-09-20', hoje)).toBe('20 de setembro');
  });

  it('duração em palavras', () => {
    expect(d.duracaoEmPalavras(15)).toBe('15 min');
    expect(d.duracaoEmPalavras(60)).toBe('1 h');
    expect(d.duracaoEmPalavras(90)).toBe('1 h 30 min');
    expect(d.duracaoEmPalavras(120)).toBe('2 h');
  });

  it('as iniciais dos dias da semana', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(d.inicialDiaSemana).join('')).toBe('DSTQQSS');
  });
});
