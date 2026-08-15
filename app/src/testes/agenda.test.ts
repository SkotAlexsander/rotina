import { describe, it, expect } from 'vitest';
import {
  itensDoDia,
  seSobrepoem,
  conflitosDoDia,
  conflitosDe,
  janelasLivres,
  cabeNoHorario,
  atividadesQueCabemEm,
  avaliarCarga,
  organizarMeuDia,
  tarefasAtrasadas,
  JORNADA_PADRAO,
  type ItemAgenda,
} from '@nucleo/agenda';
import { horaDeMinutos } from '@nucleo/datas';
import { tarefa, evento } from './ajudantes';

const HOJE = '2026-08-14';

const item = (campos: Partial<ItemAgenda> & { inicioMin: number; duracaoMin: number }): ItemAgenda => ({
  id: campos.id ?? 'i', tipo: campos.tipo ?? 'evento', titulo: campos.titulo ?? 't',
  data: campos.data ?? HOJE, concluido: campos.concluido ?? false,
  inicioMin: campos.inicioMin, duracaoMin: campos.duracaoMin,
  fimMin: campos.inicioMin + campos.duracaoMin,
});

describe('sobreposição — o defeito D6 da auditoria', () => {
  it('o caso que o protótipo não pegava: tarefa às 08:30 durante a aula das 08:00', () => {
    const aula = item({ id: 'aula', inicioMin: 480, duracaoMin: 60 }); // 08:00–09:00
    const tarefaPontual = item({ id: 'tar', tipo: 'tarefa', inicioMin: 510, duracaoMin: 0 }); // 08:30
    expect(seSobrepoem(aula, tarefaPontual)).toBe(true);
  });

  it('encostar não é conflito: 09:00–10:00 e 10:00–11:00 convivem', () => {
    expect(seSobrepoem(item({ inicioMin: 540, duracaoMin: 60 }), item({ inicioMin: 600, duracaoMin: 60 }))).toBe(false);
  });

  it('um dentro do outro é conflito', () => {
    expect(seSobrepoem(item({ inicioMin: 480, duracaoMin: 180 }), item({ inicioMin: 540, duracaoMin: 30 }))).toBe(true);
  });

  it('sobreposição parcial é conflito', () => {
    expect(seSobrepoem(item({ inicioMin: 480, duracaoMin: 90 }), item({ inicioMin: 540, duracaoMin: 60 }))).toBe(true);
  });

  it('a tarefa pontual no minuto exato em que a aula acaba já está livre', () => {
    const aula = item({ inicioMin: 480, duracaoMin: 60 });
    expect(seSobrepoem(aula, item({ tipo: 'tarefa', inicioMin: 540, duracaoMin: 0 }))).toBe(false);
  });

  it('duas tarefas pontuais só colidem no mesmo minuto', () => {
    const a = item({ tipo: 'tarefa', inicioMin: 540, duracaoMin: 0 });
    expect(seSobrepoem(a, item({ tipo: 'tarefa', inicioMin: 540, duracaoMin: 0 }))).toBe(true);
    expect(seSobrepoem(a, item({ tipo: 'tarefa', inicioMin: 541, duracaoMin: 0 }))).toBe(false);
  });

  it('dias diferentes nunca colidem', () => {
    const a = item({ inicioMin: 540, duracaoMin: 60 });
    expect(seSobrepoem(a, item({ data: '2026-08-15', inicioMin: 540, duracaoMin: 60 }))).toBe(false);
  });
});

describe('itens do dia', () => {
  const tarefas = [
    tarefa({ titulo: 'Estudar', data: HOJE, horario: '14:00', duracaoMin: 120 }),
    tarefa({ titulo: 'Sem hora', data: HOJE }),
    tarefa({ titulo: 'Outro dia', data: '2026-08-15', horario: '10:00' }),
    tarefa({ titulo: 'Arquivada', data: HOJE, horario: '09:00', status: 'arquivada' }),
  ];
  const eventos = [evento({ titulo: 'Aula', data: HOJE, horaInicio: '08:00', duracaoMin: 90 })];

  it('junta evento e tarefa com horário, em ordem cronológica', () => {
    expect(itensDoDia(tarefas, eventos, HOJE).map((i) => i.titulo)).toEqual(['Aula', 'Estudar']);
  });

  it('tarefa sem horário não entra na linha do tempo', () => {
    expect(itensDoDia(tarefas, eventos, HOJE).some((i) => i.titulo === 'Sem hora')).toBe(false);
  });

  it('tarefa arquivada não entra', () => {
    expect(itensDoDia(tarefas, eventos, HOJE).some((i) => i.titulo === 'Arquivada')).toBe(false);
  });

  it('evento sem duração declarada vira uma hora, e não um ponto', () => {
    const [i] = itensDoDia([], [evento({ data: HOJE, duracaoMin: 0 })], HOJE);
    expect(i?.duracaoMin).toBe(60);
  });
});

describe('conflitos do dia', () => {
  it('acha o par e mede a sobreposição', () => {
    const eventos = [
      evento({ titulo: 'Aula', horaInicio: '08:00', duracaoMin: 120 }),
      evento({ titulo: 'Reunião', horaInicio: '09:00', duracaoMin: 60 }),
    ];
    const conflitos = conflitosDoDia(itensDoDia([], eventos, HOJE));
    expect(conflitos).toHaveLength(1);
    expect(conflitos[0]?.minutosSobrepostos).toBe(60);
  });

  it('ignora o que já foi concluído', () => {
    const tarefas = [
      tarefa({ titulo: 'feita', data: HOJE, horario: '08:00', duracaoMin: 60, status: 'concluida' }),
      tarefa({ titulo: 'aberta', data: HOJE, horario: '08:30', duracaoMin: 60 }),
    ];
    expect(conflitosDoDia(itensDoDia(tarefas, [], HOJE))).toHaveLength(0);
  });

  it('conflitosDe consulta antes de salvar, e sabe se ignorar a si mesmo ao editar', () => {
    const eventos = [evento({ id: 'aula', titulo: 'Aula', horaInicio: '08:00', duracaoMin: 120 })];
    const itens = itensDoDia([], eventos, HOJE);
    expect(conflitosDe({ data: HOJE, horario: '09:00', duracaoMin: 30 }, itens)).toHaveLength(1);
    expect(conflitosDe({ data: HOJE, horario: '09:00', duracaoMin: 30, ignorarId: 'aula' }, itens)).toHaveLength(0);
    expect(conflitosDe({ data: HOJE, horario: '11:00', duracaoMin: 30 }, itens)).toHaveLength(0);
  });
});

describe('janelas livres', () => {
  const emHoras = (js: { inicioMin: number; fimMin: number }[]) =>
    js.map((j) => `${horaDeMinutos(j.inicioMin)}-${horaDeMinutos(j.fimMin)}`);

  it('dia vazio é uma janela só, do começo ao fim da jornada', () => {
    expect(emHoras(janelasLivres([]))).toEqual(['07:00-22:00']);
  });

  it('recorta os buracos em volta do que está marcado', () => {
    const itens = itensDoDia([], [
      evento({ horaInicio: '08:00', duracaoMin: 120 }),
      evento({ horaInicio: '14:00', duracaoMin: 60 }),
    ], HOJE);
    expect(emHoras(janelasLivres(itens))).toEqual(['07:00-08:00', '10:00-14:00', '15:00-22:00']);
  });

  it('funde compromissos que se sobrepõem em vez de contar o tempo duas vezes', () => {
    const itens = itensDoDia([], [
      evento({ horaInicio: '08:00', duracaoMin: 120 }),
      evento({ horaInicio: '09:00', duracaoMin: 120 }),
    ], HOJE);
    expect(emHoras(janelasLivres(itens))).toEqual(['07:00-08:00', '11:00-22:00']);
  });

  it('funde os que só encostam', () => {
    const itens = itensDoDia([], [
      evento({ horaInicio: '08:00', duracaoMin: 60 }),
      evento({ horaInicio: '09:00', duracaoMin: 60 }),
    ], HOJE);
    expect(emHoras(janelasLivres(itens))).toEqual(['07:00-08:00', '10:00-22:00']);
  });

  it('o que começa antes da jornada só conta a parte de dentro', () => {
    const itens = itensDoDia([], [evento({ horaInicio: '05:00', duracaoMin: 180 })], HOJE);
    expect(emHoras(janelasLivres(itens))).toEqual(['08:00-22:00']);
  });

  it('tarefa pontual não come tempo da agenda', () => {
    const itens = itensDoDia([tarefa({ data: HOJE, horario: '10:00' })], [], HOJE);
    expect(emHoras(janelasLivres(itens))).toEqual(['07:00-22:00']);
  });
});

describe('"essa tarefa cabe neste horário?"', () => {
  const itens = itensDoDia([], [evento({ titulo: 'Aula', horaInicio: '08:00', duracaoMin: 120 })], HOJE);

  it('cabe quando não bate em nada', () => {
    expect(cabeNoHorario({ data: HOJE, horario: '10:00', duracaoMin: 60 }, itens).cabe).toBe(true);
  });

  it('não cabe quando a ponta invade o que já existe', () => {
    const r = cabeNoHorario({ data: HOJE, horario: '07:30', duracaoMin: 60 }, itens);
    expect(r.cabe).toBe(false);
    expect(r.colideCom[0]?.titulo).toBe('Aula');
  });
});

describe('"quanto tempo eu tenho?"', () => {
  const tarefas = [
    tarefa({ titulo: 'curta', duracaoMin: 10 }),
    tarefa({ titulo: 'media', duracaoMin: 30 }),
    tarefa({ titulo: 'longa', duracaoMin: 120 }),
    tarefa({ titulo: 'feita', duracaoMin: 10, status: 'concluida' }),
    tarefa({ titulo: 'sem duracao' }),
  ];

  it('mostra só o que cabe no tempo escolhido', () => {
    expect(atividadesQueCabemEm(15, tarefas, HOJE).map((t) => t.titulo)).toEqual(['curta']);
  });

  it('tarefa sem duração é tratada como meia hora', () => {
    expect(atividadesQueCabemEm(30, tarefas, HOJE).map((t) => t.titulo).sort())
      .toEqual(['curta', 'media', 'sem duracao']);
  });

  it('não oferece o que já está concluído', () => {
    expect(atividadesQueCabemEm(120, tarefas, HOJE).some((t) => t.titulo === 'feita')).toBe(false);
  });

  it('a mais prioritária vem primeiro; empatou, a mais curta', () => {
    const lista = [
      tarefa({ titulo: 'longa e boba', duracaoMin: 50 }),
      tarefa({ titulo: 'curta e boba', duracaoMin: 10 }),
      tarefa({ titulo: 'urgente', duracaoMin: 55, data: HOJE, gravidade: 'urgente' }),
    ];
    expect(atividadesQueCabemEm(60, lista, HOJE).map((t) => t.titulo))
      .toEqual(['urgente', 'curta e boba', 'longa e boba']);
  });
});

describe('carga do dia (§15 do PDF, §29 do prompt 04)', () => {
  it('dia tranquilo não avisa nada', () => {
    const carga = avaliarCarga([tarefa({ data: HOJE })], [evento({ horaInicio: '08:00', duracaoMin: 60 })], HOJE);
    expect(carga.sobrecarregado).toBe(false);
    expect(carga.aviso).toBeNull();
  });

  it('muitos itens curtos também contam como dia cheio', () => {
    const tarefas = Array.from({ length: 11 }, (_, i) => tarefa({ titulo: `t${i}`, data: HOJE }));
    const carga = avaliarCarga(tarefas, [], HOJE);
    expect(carga.sobrecarregado).toBe(true);
    expect(carga.qtdTarefas).toBe(11);
    expect(carga.aviso).toContain('11 tarefas');
  });

  it('agenda quase toda tomada é dia cheio mesmo com poucos itens', () => {
    const eventos = [evento({ horaInicio: '07:00', duracaoMin: 14 * 60 })];
    const carga = avaliarCarga([], eventos, HOJE);
    expect(carga.sobrecarregado).toBe(true);
    expect(carga.ocupacao).toBeGreaterThanOrEqual(0.85);
  });

  it('o aviso não culpa ninguém', () => {
    const tarefas = Array.from({ length: 12 }, (_, i) => tarefa({ titulo: `t${i}`, data: HOJE }));
    const aviso = avaliarCarga(tarefas, [], HOJE).aviso ?? '';
    expect(aviso).toMatch(/bastante cheio/);
    expect(aviso).not.toMatch(/falhou|atrasad|demais|não conseguiu/i);
  });

  it('o que já foi concluído não pesa mais no dia', () => {
    const feitas = Array.from({ length: 11 }, (_, i) => tarefa({ titulo: `t${i}`, data: HOJE, status: 'concluida' }));
    expect(avaliarCarga(feitas, [], HOJE).sobrecarregado).toBe(false);
  });
});

describe('organizar meu dia', () => {
  it('encaixa as tarefas sem horário nos buracos, da mais prioritária pra menos', () => {
    const tarefas = [
      tarefa({ id: 'boba', titulo: 'Organizar anotações', data: HOJE, duracaoMin: 30 }),
      tarefa({ id: 'prova', titulo: 'Estudar para a prova', data: HOJE, duracaoMin: 60, gravidade: 'critica' }),
    ];
    const eventos = [evento({ titulo: 'Aula', horaInicio: '08:00', duracaoMin: 120 })];
    const proposta = organizarMeuDia(tarefas, eventos, HOJE);

    expect(proposta.encaixes[0]?.tarefaId).toBe('prova');
    expect(proposta.encaixes[0]?.horario).toBe('07:00');
    // 07:00-08:00 acabou com a prova; a próxima cai depois da aula
    expect(proposta.encaixes[1]?.tarefaId).toBe('boba');
    expect(proposta.encaixes[1]?.horario).toBe('10:00');
  });

  it('não toca no que já tem horário — §13 do PDF', () => {
    const marcada = tarefa({ id: 'marcada', data: HOJE, horario: '15:00', duracaoMin: 60 });
    const proposta = organizarMeuDia([marcada], [], HOJE);
    expect(proposta.encaixes.some((e) => e.tarefaId === 'marcada')).toBe(false);
  });

  it('devolve uma PROPOSTA: não altera as tarefas recebidas', () => {
    const tarefas = [tarefa({ data: HOJE, duracaoMin: 30 })];
    const copia = structuredClone(tarefas);
    organizarMeuDia(tarefas, [], HOJE);
    expect(tarefas).toEqual(copia);
  });

  it('o que não coube é listado com o motivo, em vez de sumir', () => {
    const tarefas = [tarefa({ id: 'gigante', titulo: 'Maratona', data: HOJE, duracaoMin: 20 * 60 })];
    const proposta = organizarMeuDia(tarefas, [], HOJE);
    expect(proposta.encaixes).toHaveLength(0);
    expect(proposta.naoCoube[0]?.tarefaId).toBe('gigante');
    expect(proposta.naoCoube[0]?.motivo).toContain('20 h');
  });

  it('quando pedido no meio da tarde, não sugere horário que já passou', () => {
    const tarefas = [tarefa({ data: HOJE, duracaoMin: 30 })];
    const proposta = organizarMeuDia(tarefas, [], HOJE, JORNADA_PADRAO, '15:00');
    expect(proposta.encaixes[0]?.horario).toBe('15:00');
  });

  it('cada encaixe vem com o motivo, pra prévia poder explicar', () => {
    const tarefas = [tarefa({ data: HOJE, duracaoMin: 30, gravidade: 'critica' })];
    expect(organizarMeuDia(tarefas, [], HOJE).encaixes[0]?.motivo).toContain('é crítica');
  });
});

describe('tarefas atrasadas', () => {
  it('é o prazo contra hoje, nunca um status gravado', () => {
    const lista = [
      tarefa({ titulo: 'ontem', data: '2026-08-13' }),
      tarefa({ titulo: 'hoje', data: HOJE }),
      tarefa({ titulo: 'ontem, mas feita', data: '2026-08-13', status: 'concluida' }),
      tarefa({ titulo: 'ontem, arquivada', data: '2026-08-13', status: 'arquivada' }),
      tarefa({ titulo: 'sem data' }),
    ];
    expect(tarefasAtrasadas(lista, HOJE).map((t) => t.titulo)).toEqual(['ontem']);
  });

  it('a mesma tarefa deixa de estar atrasada se a gente "voltar no tempo"', () => {
    const t = [tarefa({ data: '2026-08-13' })];
    expect(tarefasAtrasadas(t, '2026-08-14')).toHaveLength(1);
    expect(tarefasAtrasadas(t, '2026-08-12')).toHaveLength(0);
  });
});
