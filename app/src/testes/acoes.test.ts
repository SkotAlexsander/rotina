import { describe, it, expect } from 'vitest';
import { aplicar, aplicarVarios, podarHistorico, type Contexto } from '@nucleo/acoes';
import { progressoDoDia, progressoDoProjeto } from '@nucleo/estatisticas';
import { organizarMeuDia } from '@nucleo/agenda';
import { paraCentral } from '@nucleo/notificacoes';
import { paraInstante } from '@nucleo/datas';
import { estado, tarefa, evento, em } from './ajudantes';
import type { EstadoDominio } from '@nucleo/tipos';

const HOJE = '2026-08-14';
const AGORA = em(HOJE, '10:00');

let n = 0;
const ctx = (agora: Date = AGORA): Contexto => ({ agora, novoId: () => `novo-${++n}` });

describe('criar tarefa', () => {
  it('nasce pendente, com id e carimbo, e avisa', () => {
    const r = aplicar(estado(), { tipo: 'criar-tarefa', tarefa: { titulo: 'Estudar' } }, ctx());
    expect(r.estado.tarefas).toHaveLength(1);
    expect(r.estado.tarefas[0]?.status).toBe('pendente');
    expect(r.estado.tarefas[0]?.criadaEm).toBe(paraInstante(AGORA));
    expect(r.avisos[0]?.texto).toBe('Tarefa criada.');
  });

  it('não altera o estado recebido', () => {
    const inicial = estado();
    const copia = structuredClone(inicial);
    aplicar(inicial, { tipo: 'criar-tarefa', tarefa: { titulo: 'x' } }, ctx());
    expect(inicial).toEqual(copia);
  });

  it('entra no histórico', () => {
    const r = aplicar(estado(), { tipo: 'criar-tarefa', tarefa: { titulo: 'Estudar' } }, ctx());
    expect(r.estado.historico.at(-1)).toMatchObject({ acao: 'criou', entidadeTipo: 'tarefa', resumo: 'Estudar' });
  });
});

describe('concluir tarefa — o §40 em uma ação só', () => {
  const comLembrete = (extras = {}) =>
    tarefa({
      id: 't1', titulo: 'Estudar', data: HOJE, horario: '19:00',
      lembretes: [{ id: 'l1', minutosAntes: 30, disparaEm: paraInstante(em(HOJE, '18:30')), status: 'agendado' }],
      ...extras,
    });

  it('marca, carimba e devolve o desfazer', () => {
    const r = aplicar(estado({ tarefas: [comLembrete()] }), { tipo: 'concluir-tarefa', id: 't1' }, ctx());
    expect(r.estado.tarefas[0]?.status).toBe('concluida');
    expect(r.estado.tarefas[0]?.concluidaEm).toBe(paraInstante(AGORA));
    expect(r.avisos[0]?.desfazer).toEqual({ tipo: 'reabrir-tarefa', id: 't1' });
  });

  it('cancela os lembretes que ainda iam disparar (§20.12)', () => {
    const r = aplicar(estado({ tarefas: [comLembrete()] }), { tipo: 'concluir-tarefa', id: 't1' }, ctx());
    expect(r.estado.tarefas[0]?.lembretes[0]?.status).toBe('cancelado');
  });

  it('dispensa as notificações pendentes daquela tarefa', () => {
    const e = estado({
      tarefas: [comLembrete()],
      notificacoes: [{
        id: 'n1', tipo: 'prazo', nivel: 'media', chave: 'k', titulo: 'x', mensagem: 'y',
        agendadaPara: paraInstante(em(HOJE, '09:00')), alvoTipo: 'tarefa', alvoId: 't1',
      }],
    });
    const r = aplicar(e, { tipo: 'concluir-tarefa', id: 't1' }, ctx());
    expect(r.estado.notificacoes[0]?.dispensadaEm).toBe(paraInstante(AGORA));
    expect(paraCentral(r.estado.notificacoes, AGORA)).toHaveLength(0);
  });

  it('o progresso do dia se atualiza sozinho, porque é derivado', () => {
    const e = estado({ tarefas: [comLembrete(), tarefa({ data: HOJE })] });
    expect(progressoDoDia(e, HOJE).percentual).toBe(0);
    const r = aplicar(e, { tipo: 'concluir-tarefa', id: 't1' }, ctx());
    expect(progressoDoDia(r.estado, HOJE).percentual).toBe(50);
  });

  it('e o do projeto também', () => {
    const e = estado({
      projetos: [{ id: 'p1', nome: 'TCC', status: 'ativo', criadoEm: paraInstante(AGORA) }],
      tarefas: [comLembrete({ projetoId: 'p1' }), tarefa({ projetoId: 'p1' })],
    });
    expect(progressoDoProjeto(e, 'p1').percentual).toBe(0);
    const r = aplicar(e, { tipo: 'concluir-tarefa', id: 't1' }, ctx());
    expect(progressoDoProjeto(r.estado, 'p1').percentual).toBe(50);
  });

  it('avisa quem estava esperando por ela (§17 do prompt 04)', () => {
    const e = estado({
      tarefas: [comLembrete(), tarefa({ id: 't2', titulo: 'Escrever', dependeDe: ['t1'] })],
    });
    const r = aplicar(e, { tipo: 'concluir-tarefa', id: 't1' }, ctx());
    expect(r.avisos.map((a) => a.texto)).toContain('"Escrever" já pode começar.');
  });

  it('desbloqueia a conquista na mesma ação', () => {
    const r = aplicar(estado({ tarefas: [comLembrete()] }), { tipo: 'concluir-tarefa', id: 't1' }, ctx());
    expect(r.conquistas.map((c) => c.id)).toContain('primeiro-passo');
    expect(r.estado.conquistas.find((c) => c.id === 'primeiro-passo')?.desbloqueadaEm).toBe(paraInstante(AGORA));
  });

  it('concluir de novo não faz nada', () => {
    const e = estado({ tarefas: [comLembrete({ status: 'concluida', concluidaEm: paraInstante(AGORA) })] });
    const r = aplicar(e, { tipo: 'concluir-tarefa', id: 't1' }, ctx());
    expect(r.estado).toBe(e);
  });

  it('id que não existe não quebra nada', () => {
    const e = estado();
    expect(aplicar(e, { tipo: 'concluir-tarefa', id: 'fantasma' }, ctx()).estado).toBe(e);
  });

  it('o desfazer realmente desfaz', () => {
    const e = estado({ tarefas: [comLembrete()] });
    const feita = aplicar(e, { tipo: 'concluir-tarefa', id: 't1' }, ctx());
    const desfeita = aplicar(feita.estado, feita.avisos[0]!.desfazer!, ctx());
    expect(desfeita.estado.tarefas[0]?.status).toBe('pendente');
    expect(desfeita.estado.tarefas[0]?.concluidaEm).toBeUndefined();
  });
});

describe('adiar — §22: sem parecer falha', () => {
  it('registra o adiamento e muda a data', () => {
    const e = estado({ tarefas: [tarefa({ id: 't1', data: HOJE })] });
    const r = aplicar(e, { tipo: 'adiar-tarefa', id: 't1', para: '2026-08-15' }, ctx());
    expect(r.estado.tarefas[0]?.data).toBe('2026-08-15');
    expect(r.estado.tarefas[0]?.adiamentos).toEqual([
      { em: paraInstante(AGORA), de: HOJE, para: '2026-08-15' },
    ]);
  });

  it('adiar "sem data" tira a data', () => {
    const e = estado({ tarefas: [tarefa({ id: 't1', data: HOJE })] });
    const r = aplicar(e, { tipo: 'adiar-tarefa', id: 't1', para: null }, ctx());
    expect(r.estado.tarefas[0]?.data).toBeUndefined();
  });

  it('a mensagem não culpa ninguém', () => {
    const e = estado({ tarefas: [tarefa({ id: 't1', data: HOJE })] });
    const r = aplicar(e, { tipo: 'adiar-tarefa', id: 't1', para: '2026-08-15' }, ctx());
    expect(r.avisos[0]?.texto).toBe('Ficou para amanhã. Sem drama.');
  });

  it('dois adiamentos e uma conclusão desbloqueiam "devagar, mas foi"', () => {
    const e = estado({ tarefas: [tarefa({ id: 't1', data: '2026-08-10' })] });
    const r = aplicarVarios(
      e,
      [
        { tipo: 'adiar-tarefa', id: 't1', para: '2026-08-12' },
        { tipo: 'adiar-tarefa', id: 't1', para: HOJE },
        { tipo: 'concluir-tarefa', id: 't1' },
      ],
      ctx(),
    );
    expect(r.conquistas.map((c) => c.id)).toContain('devagar-mas-foi');
  });
});

describe('excluir mantém a consistência das referências', () => {
  it('excluir tarefa limpa dependência, nota e notificação que apontavam para ela', () => {
    const e = estado({
      tarefas: [tarefa({ id: 't1' }), tarefa({ id: 't2', dependeDe: ['t1'] })],
      notas: [{ id: 'n1', texto: 'x', tarefaId: 't1', criadaEm: paraInstante(AGORA) }],
      notificacoes: [{
        id: 'no1', tipo: 'prazo', nivel: 'media', chave: 'k', titulo: '', mensagem: '',
        agendadaPara: paraInstante(AGORA), alvoId: 't1',
      }],
    });
    const r = aplicar(e, { tipo: 'excluir-tarefa', id: 't1' }, ctx());
    expect(r.estado.tarefas.map((t) => t.id)).toEqual(['t2']);
    expect(r.estado.tarefas[0]?.dependeDe).toEqual([]);
    expect(r.estado.notas).toHaveLength(0);
    expect(r.estado.notificacoes).toHaveLength(0);
  });

  it('excluir projeto NÃO apaga as tarefas — só as solta', () => {
    const e = estado({
      projetos: [{ id: 'p1', nome: 'TCC', status: 'ativo', criadoEm: paraInstante(AGORA) }],
      tarefas: [tarefa({ id: 't1', projetoId: 'p1' }), tarefa({ id: 't2', projetoId: 'p1' })],
    });
    const r = aplicar(e, { tipo: 'excluir-projeto', id: 'p1' }, ctx());
    expect(r.estado.tarefas).toHaveLength(2);
    expect(r.estado.tarefas.every((t) => t.projetoId === undefined)).toBe(true);
    expect(r.avisos[0]?.texto).toBe('Projeto excluído. As 2 tarefas dele ficaram na sua lista.');
  });
});

describe('inbox', () => {
  it('capturar agora, organizar depois (§18)', () => {
    const comItem = aplicar(estado(), { tipo: 'adicionar-inbox', texto: 'Comprar o livro' }, ctx());
    const item = comItem.estado.inbox[0]!;
    const virou = aplicar(
      comItem.estado,
      { tipo: 'inbox-para-tarefa', id: item.id, tarefa: { data: HOJE, gravidade: 'critica' } },
      ctx(),
    );
    expect(virou.estado.inbox).toHaveLength(0);
    expect(virou.estado.tarefas[0]?.titulo).toBe('Comprar o livro');
    expect(virou.estado.tarefas[0]?.gravidade).toBe('critica');
  });

  it('esvaziar a inbox depois de ter trabalho feito vira conquista', () => {
    const e = estado({ inbox: [{ id: 'i1', texto: 'x', criadoEm: paraInstante(AGORA) }] });
    const comHistorico = aplicar(e, { tipo: 'criar-tarefa', tarefa: { titulo: 'algo' } }, ctx());
    const r = aplicar(comHistorico.estado, { tipo: 'remover-inbox', id: 'i1' }, ctx());
    expect(r.conquistas.map((c) => c.id)).toContain('faxina-aconteceu');
  });
});

describe('modo foco', () => {
  it('mede o tempo REAL, não o pedido', () => {
    const inicio = aplicar(estado(), { tipo: 'iniciar-foco', minutos: 25 }, ctx(em(HOJE, '10:00')));
    const sessao = inicio.estado.sessoesFoco[0]!;
    const fim = aplicar(inicio.estado, { tipo: 'concluir-foco', sessaoId: sessao.id }, ctx(em(HOJE, '10:18')));
    expect(fim.estado.sessoesFoco[0]?.duracaoMin).toBe(18);
    expect(fim.estado.sessoesFoco[0]?.concluida).toBe(true);
  });

  it('a primeira sessão concluída vira conquista', () => {
    const inicio = aplicar(estado(), { tipo: 'iniciar-foco', minutos: 25 }, ctx(em(HOJE, '10:00')));
    const fim = aplicar(
      inicio.estado,
      { tipo: 'concluir-foco', sessaoId: inicio.estado.sessoesFoco[0]!.id },
      ctx(em(HOJE, '10:25')),
    );
    expect(fim.conquistas.map((c) => c.id)).toContain('modo-foco');
  });

  it('sessão cancelada some — não vira estatística nem conquista', () => {
    const inicio = aplicar(estado(), { tipo: 'iniciar-foco', minutos: 25 }, ctx());
    const cancelada = aplicar(
      inicio.estado,
      { tipo: 'cancelar-foco', sessaoId: inicio.estado.sessoesFoco[0]!.id },
      ctx(),
    );
    expect(cancelada.estado.sessoesFoco).toHaveLength(0);
  });
});

describe('notificações', () => {
  it('sincronizar cria só o que ainda não existe', () => {
    const e = estado({ tarefas: [tarefa({ data: '2026-08-10' })] });
    const uma = aplicar(e, { tipo: 'sincronizar-notificacoes' }, ctx());
    expect(uma.estado.notificacoes.length).toBeGreaterThan(0);
    const duas = aplicar(uma.estado, { tipo: 'sincronizar-notificacoes' }, ctx());
    expect(duas.estado).toBe(uma.estado); // nada novo: nem gera objeto novo
  });

  it('marcar lida não apaga', () => {
    const e = estado({ tarefas: [tarefa({ data: '2026-08-10' })] });
    const comAviso = aplicar(e, { tipo: 'sincronizar-notificacoes' }, ctx());
    const id = comAviso.estado.notificacoes[0]!.id;
    const lida = aplicar(comAviso.estado, { tipo: 'notificacao-lida', id }, ctx());
    expect(lida.estado.notificacoes[0]?.lidaEm).toBe(paraInstante(AGORA));
    expect(paraCentral(lida.estado.notificacoes, AGORA)).toHaveLength(1);
  });
});

describe('organizar meu dia — a proposta só entra depois da confirmação', () => {
  it('a proposta sozinha não altera nada', () => {
    const e = estado({ tarefas: [tarefa({ id: 't1', data: HOJE, duracaoMin: 60 })] });
    const copia = structuredClone(e);
    organizarMeuDia(e.tarefas, e.eventos, HOJE);
    expect(e).toEqual(copia);
  });

  it('aplicar a proposta põe os horários', () => {
    const e = estado({ tarefas: [tarefa({ id: 't1', data: HOJE, duracaoMin: 60 })] });
    const proposta = organizarMeuDia(e.tarefas, e.eventos, HOJE);
    const r = aplicar(e, { tipo: 'aplicar-organizacao', proposta }, ctx());
    expect(r.estado.tarefas[0]?.horario).toBe('07:00');
    expect(r.avisos[0]?.texto).toBe('Uma tarefa entrou na agenda.');
  });

  it('proposta vazia não mexe em nada', () => {
    const e = estado();
    const proposta = organizarMeuDia([], [], HOJE);
    expect(aplicar(e, { tipo: 'aplicar-organizacao', proposta }, ctx()).estado).toBe(e);
  });
});

describe('poda do histórico', () => {
  it('tira o que é mais velho que o limite e mantém o resto', () => {
    const e: EstadoDominio = estado({
      historico: [
        { id: 'velho', acao: 'criou', entidadeTipo: 'tarefa', entidadeId: 'x', em: paraInstante(em('2024-01-01', '10:00')) },
        { id: 'novo', acao: 'criou', entidadeTipo: 'tarefa', entidadeId: 'y', em: paraInstante(em('2026-08-01', '10:00')) },
      ],
    });
    const podado = podarHistorico(e, AGORA, 400);
    expect(podado.historico.map((h) => h.id)).toEqual(['novo']);
  });

  it('nada a podar devolve o mesmo objeto', () => {
    const e = estado();
    expect(podarHistorico(e, AGORA, 400)).toBe(e);
  });
});

describe('compromissos', () => {
  it('criar e excluir mantém o resto coerente', () => {
    const criado = aplicar(
      estado(),
      { tipo: 'criar-evento', evento: { titulo: 'Aula', data: HOJE, horaInicio: '08:00', duracaoMin: 90 } },
      ctx(),
    );
    expect(criado.estado.eventos).toHaveLength(1);
    expect(criado.avisos[0]?.texto).toBe('Compromisso criado.');

    const id = criado.estado.eventos[0]!.id;
    const comNota = aplicar(criado.estado, { tipo: 'criar-nota', nota: { texto: 'levar o jaleco', eventoId: id } }, ctx());
    const excluido = aplicar(comNota.estado, { tipo: 'excluir-evento', id }, ctx());
    expect(excluido.estado.eventos).toHaveLength(0);
    expect(excluido.estado.notas).toHaveLength(0);
  });

  it('o evento entra na agenda do dia', () => {
    const e = estado({ eventos: [evento({ data: HOJE })] });
    expect(progressoDoDia(e, HOJE).compromissos).toBe(1);
  });
});
