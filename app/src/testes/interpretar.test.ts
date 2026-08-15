import { describe, it, expect } from 'vitest';
import { interpretar, interpretarFrase, resumirRascunho } from '@nucleo/interpretar';

// 2026-08-14 é uma SEXTA-FEIRA. Todos os casos partem daqui.
const HOJE = '2026-08-14';
const um = (frase: string) => interpretarFrase(frase, HOJE);

describe('os quatro exemplos do §32 do PDF', () => {
  it('"Amanhã estudar às 19h."', () => {
    const r = um('Amanhã estudar às 19h');
    expect(r?.titulo).toBe('Estudar');
    expect(r?.data).toBe('2026-08-15');
    expect(r?.horario).toBe('19:00');
  });

  it('"Toda segunda tenho aula às 8."', () => {
    const r = um('Toda segunda tenho aula às 8');
    expect(r?.titulo).toBe('Aula');
    expect(r?.horario).toBe('08:00');
    expect(r?.recorrencia).toEqual({ tipo: 'dias_semana', intervalo: 1, diasSemana: [1] });
    expect(r?.tipo).toBe('compromisso');
  });

  it('"Me lembre de entregar o trabalho quinta."', () => {
    const r = um('Me lembre de entregar o trabalho quinta');
    expect(r?.titulo).toBe('Entregar o trabalho');
    expect(r?.data).toBe('2026-08-20'); // a próxima quinta
  });

  it('"Tenho reunião amanhã às 14."', () => {
    const r = um('Tenho reunião amanhã às 14');
    expect(r?.titulo).toBe('Reunião');
    expect(r?.data).toBe('2026-08-15');
    expect(r?.horario).toBe('14:00');
    expect(r?.tipo).toBe('compromisso');
  });
});

describe('datas', () => {
  it('hoje, amanhã e depois de amanhã', () => {
    expect(um('estudar hoje')?.data).toBe('2026-08-14');
    expect(um('estudar amanhã')?.data).toBe('2026-08-15');
    expect(um('estudar depois de amanhã')?.data).toBe('2026-08-16');
  });

  it('dia da semana sempre aponta para a PRÓXIMA ocorrência', () => {
    // hoje é sexta; "sexta" tem que ser a semana que vem, não hoje
    expect(um('prova sexta')?.data).toBe('2026-08-21');
    expect(um('prova segunda')?.data).toBe('2026-08-17');
    expect(um('prova domingo')?.data).toBe('2026-08-16');
  });

  it('aceita "na quinta" e "próxima quinta"', () => {
    expect(um('entregar na quinta')?.data).toBe('2026-08-20');
    expect(um('entregar próxima quinta')?.data).toBe('2026-08-20');
  });

  it('data numérica com e sem ano', () => {
    expect(um('prova 20/08')?.data).toBe('2026-08-20');
    expect(um('prova 20/08/2027')?.data).toBe('2027-08-20');
  });

  it('data numérica que já passou vai para o ano que vem', () => {
    expect(um('prova 10/01')?.data).toBe('2027-01-10');
  });

  it('data por extenso', () => {
    expect(um('prova dia 20 de setembro')?.data).toBe('2026-09-20');
    expect(um('prova 3 de dezembro')?.data).toBe('2026-12-03');
  });

  it('"dia 20" sozinho pega o próximo dia 20', () => {
    expect(um('pagar a mensalidade dia 20')?.data).toBe('2026-08-20');
    expect(um('pagar a mensalidade dia 5')?.data).toBe('2026-09-05'); // já passou em agosto
  });

  it('semana que vem', () => {
    expect(um('revisar tudo semana que vem')?.data).toBe('2026-08-21');
  });

  it('data impossível não vira data — vira título', () => {
    const r = um('prova 32/13');
    expect(r?.data).toBeUndefined();
    expect(r?.naoEntendido).toContain('não identifiquei o dia');
  });
});

describe('horários', () => {
  it('as formas que se escrevem na correria', () => {
    expect(um('estudar às 19h')?.horario).toBe('19:00');
    expect(um('estudar às 19h30')?.horario).toBe('19:30');
    expect(um('estudar as 8')?.horario).toBe('08:00');
    expect(um('estudar 19:30')?.horario).toBe('19:30');
    expect(um('estudar 7h')?.horario).toBe('07:00');
  });

  it('períodos do dia viram horário, e o resumo diz qual', () => {
    expect(um('estudar de manhã')?.horario).toBe('09:00');
    expect(um('academia à tarde')?.horario).toBe('14:00');
    expect(um('ler à noite')?.horario).toBe('19:00');
    expect(um('almoçar meio-dia')?.horario).toBe('12:00');
    expect(um('estudar de manhã')?.entendido).toContain('de manhã (09:00)');
  });

  it('horário impossível não vira horário', () => {
    expect(um('estudar às 99h')?.horario).toBeUndefined();
  });
});

describe('repetição', () => {
  it('todo dia', () => {
    expect(um('tomar remédio todos os dias')?.recorrencia).toEqual({ tipo: 'diaria', intervalo: 1 });
    expect(um('caminhar todo dia')?.recorrencia).toEqual({ tipo: 'diaria', intervalo: 1 });
  });

  it('vários dias da semana de uma vez', () => {
    const r = um('academia toda segunda, quarta e sexta');
    expect(r?.recorrencia).toEqual({ tipo: 'dias_semana', intervalo: 1, diasSemana: [1, 3, 5] });
    expect(r?.titulo).toBe('Academia');
  });

  it('quando repete, o dia da semana NÃO vira uma data solta', () => {
    // senão "toda segunda" viraria "na próxima segunda" e deixaria de repetir
    const r = um('toda segunda tenho aula');
    expect(r?.recorrencia).toBeDefined();
    expect(r?.data).toBeUndefined();
  });

  it('toda semana e todo mês', () => {
    expect(um('revisar toda semana')?.recorrencia).toEqual({ tipo: 'semanal', intervalo: 1 });
    expect(um('pagar todo mes')?.recorrencia).toEqual({ tipo: 'mensal', intervalo: 1 });
  });
});

describe('duração', () => {
  it('horas e minutos', () => {
    expect(um('estudar por 2 horas')?.duracaoMin).toBe(120);
    expect(um('estudar durante 90 minutos')?.duracaoMin).toBe(90);
    expect(um('estudar por 1,5 horas')?.duracaoMin).toBe(90);
  });

  it('a duração sai do título', () => {
    expect(um('estudar anatomia por 2 horas')?.titulo).toBe('Estudar anatomia');
  });
});

describe('o título fica limpo', () => {
  it('tira as palavras que só servem para pedir', () => {
    expect(um('preciso estudar fisiologia')?.titulo).toBe('Estudar fisiologia');
    expect(um('tenho que ligar para a clínica')?.titulo).toBe('Ligar para a clínica');
    expect(um('me lembra de comprar o livro')?.titulo).toBe('Comprar o livro');
  });

  it('tira data, hora e repetição de uma vez só', () => {
    expect(um('academia toda segunda às 7h por 1 hora')?.titulo).toBe('Academia');
  });

  it('preserva acento e maiúscula do que a pessoa escreveu', () => {
    expect(um('revisar Farmacologia amanhã')?.titulo).toBe('Revisar Farmacologia');
  });

  it('frase sem nada reconhecível vira título inteiro, e declara a falta', () => {
    const r = um('xyzzy plugh nada a ver com nada');
    expect(r?.titulo).toBe('Xyzzy plugh nada a ver com nada');
    expect(r?.naoEntendido).toEqual(['não identifiquei o dia', 'não identifiquei o horário']);
  });

  it('texto vazio não vira rascunho', () => {
    expect(um('')).toBeNull();
    expect(um('   ')).toBeNull();
  });
});

describe('tarefa ou compromisso', () => {
  it('palavra de compromisso COM horário vira compromisso', () => {
    expect(um('aula de anatomia amanhã às 8')?.tipo).toBe('compromisso');
    expect(um('consulta quinta às 15h')?.tipo).toBe('compromisso');
  });

  it('sem horário continua tarefa — compromisso sem hora não é compromisso', () => {
    expect(um('estudar para a prova')?.tipo).toBe('tarefa');
    expect(um('prova de anatomia')?.tipo).toBe('tarefa');
  });
});

describe('várias atividades numa frase', () => {
  it('quebra por ponto', () => {
    const r = interpretar('Estudar amanhã às 19h. Academia sexta às 7h.', HOJE);
    expect(r).toHaveLength(2);
    expect(r[0]?.titulo).toBe('Estudar');
    expect(r[1]?.titulo).toBe('Academia');
    expect(r[1]?.horario).toBe('07:00');
  });

  it('quebra por linha', () => {
    expect(interpretar('Comprar leite\nEstudar anatomia', HOJE)).toHaveLength(2);
  });

  it('NÃO quebra "estudar e revisar" — seriam duas metades de tarefa', () => {
    const r = interpretar('estudar e revisar anatomia', HOJE);
    expect(r).toHaveLength(1);
    expect(r[0]?.titulo).toBe('Estudar e revisar anatomia');
  });

  it('quebra quando o "e" começa outro pedido de verdade', () => {
    const r = interpretar('estudar amanhã e preciso ligar para a clínica', HOJE);
    expect(r).toHaveLength(2);
  });

  it('texto vazio devolve lista vazia, não erro', () => {
    expect(interpretar('', HOJE)).toEqual([]);
    expect(interpretar('   \n  ', HOJE)).toEqual([]);
  });
});

describe('o resumo mostrado antes de confirmar', () => {
  it('lista o que foi entendido', () => {
    expect(resumirRascunho(um('estudar amanhã às 19h')!)).toBe('amanhã, às 19:00');
  });

  it('e é honesto quando não entendeu nada', () => {
    expect(resumirRascunho(um('xyzzy')!)).toBe('Só o título — o resto você completa.');
  });
});

describe('a lição do defeito D3', () => {
  it('entradas diferentes NÃO devolvem o mesmo resultado', () => {
    const a = um('estudar amanhã às 19h');
    const b = um('xyzzy plugh nada a ver com nada');
    expect(a?.titulo).not.toBe(b?.titulo);
    expect(a?.data).toBeDefined();
    expect(b?.data).toBeUndefined();
  });

  it('e o que não foi entendido aparece, em vez de virar palpite', () => {
    const r = um('fazer alguma coisa');
    expect(r?.data).toBeUndefined();
    expect(r?.horario).toBeUndefined();
    expect(r?.naoEntendido.length).toBe(2);
  });
});
