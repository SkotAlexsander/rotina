import { describe, it, expect } from 'vitest';
import {
  progressoDoDia,
  progressoDoProjeto,
  projetosEmRisco,
  resumoDoPeriodo,
  resumoDaSemana,
  observacoesDaSemana,
  porCategoria,
  distribuicaoDePrioridade,
  mensagemDoDia,
} from '@nucleo/estatisticas';
import { paraInstante } from '@nucleo/datas';
import { estado, tarefa, evento, em } from './ajudantes';
import type { Projeto } from '@nucleo/tipos';

const HOJE = '2026-08-14'; // sexta-feira

const feita = (data: string, quando: string, extras = {}) =>
  tarefa({ data, status: 'concluida', concluidaEm: paraInstante(em(quando, '10:00')), ...extras });

describe('progresso do dia — a correção do defeito D4', () => {
  it('o percentual vem das tarefas, não de uma constante', () => {
    const e = estado({
      tarefas: [
        feita(HOJE, HOJE),
        feita(HOJE, HOJE),
        tarefa({ data: HOJE }),
        tarefa({ data: HOJE }),
        tarefa({ data: HOJE }),
        tarefa({ data: HOJE }),
      ],
    });
    const p = progressoDoDia(e, HOJE);
    expect(p.total).toBe(6);
    expect(p.concluidas).toBe(2);
    expect(p.percentual).toBe(33); // o protótipo mostrava 72% nessa mesma situação
  });

  it('dia sem tarefa devolve null, não 0% — são coisas diferentes', () => {
    expect(progressoDoDia(estado(), HOJE).percentual).toBeNull();
  });

  it('tarefa arquivada não entra na conta', () => {
    const e = estado({
      tarefas: [feita(HOJE, HOJE), tarefa({ data: HOJE, status: 'arquivada' })],
    });
    expect(progressoDoDia(e, HOJE)).toMatchObject({ total: 1, concluidas: 1, percentual: 100 });
  });

  it('conta atrasadas e compromissos do dia', () => {
    const e = estado({
      tarefas: [tarefa({ data: '2026-08-10' }), tarefa({ data: HOJE })],
      eventos: [evento({ data: HOJE }), evento({ data: '2026-08-15' })],
    });
    const p = progressoDoDia(e, HOJE);
    expect(p.atrasadas).toBe(1);
    expect(p.compromissos).toBe(1);
  });
});

describe('progresso do projeto — a correção do defeito D9', () => {
  const projeto = (over: Partial<Projeto> = {}): Projeto => ({
    id: 'p1', nome: 'TCC', status: 'ativo', criadoEm: paraInstante(em('2026-08-01', '09:00')), ...over,
  });

  it('projeto sem tarefa devolve null, e nunca NaN', () => {
    const e = estado({ projetos: [projeto()] });
    const r = progressoDoProjeto(e, 'p1');
    expect(r.percentual).toBeNull();
    expect(Number.isNaN(r.percentual as number)).toBe(false);
  });

  it('calcula das tarefas do projeto', () => {
    const e = estado({
      projetos: [projeto()],
      tarefas: [
        feita(HOJE, HOJE, { projetoId: 'p1' }),
        tarefa({ projetoId: 'p1' }),
        tarefa({ projetoId: 'p1' }),
        tarefa({ projetoId: 'outro' }),
      ],
    });
    expect(progressoDoProjeto(e, 'p1')).toEqual({ total: 3, concluidas: 1, percentual: 33 });
  });

  it('avisa quando o prazo aperta e ainda há muita coisa aberta', () => {
    const e = estado({
      projetos: [projeto({ prazo: '2026-08-18' })],
      tarefas: [tarefa({ projetoId: 'p1' }), tarefa({ projetoId: 'p1' })],
    });
    const risco = projetosEmRisco(e, HOJE);
    expect(risco).toHaveLength(1);
    expect(risco[0]?.aviso).toBe('Vence em 4 dias e ainda há 2 tarefas abertas.');
  });

  it('projeto com tudo feito não entra em risco, mesmo com prazo amanhã', () => {
    const e = estado({
      projetos: [projeto({ prazo: '2026-08-15' })],
      tarefas: [feita(HOJE, HOJE, { projetoId: 'p1' })],
    });
    expect(projetosEmRisco(e, HOJE)).toHaveLength(0);
  });
});

describe('resumo do período', () => {
  it('conta conclusão pela data em que FOI concluída, não pelo prazo', () => {
    const e = estado({
      tarefas: [
        // prazo era ontem, mas foi concluída hoje
        feita('2026-08-13', HOJE),
      ],
    });
    expect(resumoDoPeriodo(e, HOJE, HOJE).concluidas).toBe(1);
    expect(resumoDoPeriodo(e, '2026-08-13', '2026-08-13').concluidas).toBe(0);
  });

  it('a média usa só dia com registro — férias não viram queda de desempenho', () => {
    // 6 concluídas em 2 dias, dentro de uma semana de 7
    const e = estado({
      tarefas: [
        feita(HOJE, '2026-08-10'), feita(HOJE, '2026-08-10'), feita(HOJE, '2026-08-10'),
        feita(HOJE, '2026-08-11'), feita(HOJE, '2026-08-11'), feita(HOJE, '2026-08-11'),
      ],
    });
    const r = resumoDaSemana(e, HOJE, 1);
    expect(r.concluidas).toBe(6);
    expect(r.diasComRegistro).toBe(2);
    expect(r.mediaPorDiaAtivo).toBe(3); // 6/2, e não 6/7 = 0,9
  });

  it('sem registro nenhum, a média é null e não zero', () => {
    expect(resumoDaSemana(estado(), HOJE, 1).mediaPorDiaAtivo).toBeNull();
  });

  it('o gráfico por dia cobre a semana inteira, inclusive os dias vazios', () => {
    const r = resumoDaSemana(estado({ tarefas: [feita(HOJE, HOJE)] }), HOJE, 1);
    expect(r.porDia).toHaveLength(7);
    expect(r.porDia.find((d) => d.data === HOJE)?.concluidas).toBe(1);
    expect(r.porDia.filter((d) => d.concluidas === 0)).toHaveLength(6);
  });

  it('conta projetos movimentados sem repetir', () => {
    const e = estado({
      tarefas: [
        feita(HOJE, HOJE, { projetoId: 'a' }),
        feita(HOJE, HOJE, { projetoId: 'a' }),
        feita(HOJE, HOJE, { projetoId: 'b' }),
        feita(HOJE, HOJE),
      ],
    });
    expect(resumoDaSemana(e, HOJE, 1).projetosMovimentados).toBe(2);
  });
});

describe('observações — informativas, com amostra, e sem culpa', () => {
  it('semana sem nada registrado diz isso, e só isso', () => {
    const obs = observacoesDaSemana(estado(), HOJE, 1);
    expect(obs).toHaveLength(1);
    expect(obs[0]?.texto).toBe('Ainda não há nada registrado nesta semana.');
  });

  it('não compara semanas com base fraca', () => {
    // só um dia registrado: abaixo da amostra mínima
    const e = estado({ tarefas: [feita(HOJE, HOJE)] });
    const textos = observacoesDaSemana(e, HOJE, 1).map((o) => o.texto).join(' ');
    expect(textos).not.toMatch(/ritmo|semana passada|rendeu menos/);
  });

  it('nenhuma observação culpa a pessoa', () => {
    const e = estado({
      tarefas: [
        tarefa({ data: HOJE }), tarefa({ data: HOJE }), tarefa({ data: HOJE }),
        feita(HOJE, '2026-08-10'), feita(HOJE, '2026-08-11'), feita(HOJE, '2026-08-12'),
      ],
    });
    const textos = observacoesDaSemana(e, HOJE, 1).map((o) => o.texto).join(' ');
    expect(textos).not.toMatch(/falhou|perdeu|deveria|demais|ruim|preguiç/i);
  });

  it('oferece levar o que sobrou, em vez de cobrar', () => {
    const e = estado({ tarefas: [tarefa({ data: HOJE }), feita(HOJE, HOJE)] });
    const textos = observacoesDaSemana(e, HOJE, 1).map((o) => o.texto).join(' ');
    expect(textos).toContain('Quer levar para a próxima semana?');
  });
});

describe('distribuições', () => {
  it('agrupa conclusões por categoria, e nomeia o que não tem', () => {
    const e = estado({
      categorias: [{ id: 'c1', nome: 'Faculdade', icone: 'livro', cor: '#000' }],
      tarefas: [
        feita(HOJE, HOJE, { categoriaId: 'c1' }),
        feita(HOJE, HOJE, { categoriaId: 'c1' }),
        feita(HOJE, HOJE),
      ],
    });
    expect(porCategoria(e, HOJE, HOJE)).toEqual([
      { categoriaId: 'c1', nome: 'Faculdade', quantidade: 2 },
      { categoriaId: null, nome: 'Sem categoria', quantidade: 1 },
    ]);
  });

  it('categoria apagada não some da estatística nem quebra a tela', () => {
    const e = estado({ tarefas: [feita(HOJE, HOJE, { categoriaId: 'sumiu' })] });
    expect(porCategoria(e, HOJE, HOJE)[0]?.nome).toBe('Categoria removida');
  });

  it('distribui o que está aberto por prioridade', () => {
    const e = estado({
      tarefas: [
        tarefa({ data: HOJE, gravidade: 'urgente' }),
        tarefa({ data: HOJE }),
        tarefa({}),
        feita(HOJE, HOJE),
      ],
    });
    expect(distribuicaoDePrioridade(e, HOJE)).toEqual({ urgente: 1, importante: 1, normal: 1 });
  });
});

describe('a mensagem do topo', () => {
  const p = (over: Partial<ReturnType<typeof progressoDoDia>>) => ({
    total: 0, concluidas: 0, percentual: null, atrasadas: 0, compromissos: 0, ...over,
  });

  it('muda com o contexto, e nunca cobra', () => {
    expect(mensagemDoDia(p({}))).toBe('Seu dia está livre.');
    expect(mensagemDoDia(p({ compromissos: 2 }))).toBe('Sem tarefas hoje. Só os compromissos.');
    expect(mensagemDoDia(p({ total: 3, concluidas: 3, percentual: 100 }))).toBe('Missão cumprida.');
    expect(mensagemDoDia(p({ total: 4, concluidas: 3, percentual: 75 }))).toBe('Você está quase lá.');
    expect(mensagemDoDia(p({ total: 4, concluidas: 2, percentual: 50 }))).toBe('No seu ritmo. Uma de cada vez.');
    expect(mensagemDoDia(p({ total: 4, concluidas: 0, percentual: 0 }))).toBe('Vamos começar com calma.');
    expect(mensagemDoDia(p({ total: 4, concluidas: 0, percentual: 0, atrasadas: 2 })))
      .toBe('Tem algumas coisas esperando por você. Vamos organizar?');
  });

  it('nenhuma variação usa linguagem de cobrança', () => {
    const todas = [
      p({}), p({ compromissos: 2 }),
      p({ total: 3, concluidas: 3, percentual: 100 }),
      p({ total: 4, concluidas: 3, percentual: 75 }),
      p({ total: 4, concluidas: 2, percentual: 50 }),
      p({ total: 4, concluidas: 1, percentual: 25 }),
      p({ total: 4, concluidas: 0, percentual: 0 }),
      p({ total: 4, concluidas: 0, percentual: 0, atrasadas: 3 }),
    ].map(mensagemDoDia).join(' ');
    expect(todas).not.toMatch(/falhou|perdeu|atrasad|deveria|precisa correr/i);
  });
});
