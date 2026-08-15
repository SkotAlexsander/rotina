import { describe, it, expect } from 'vitest';
import {
  CATALOGO,
  conquistasNovas,
  paraTela,
  quantasDesbloqueadas,
  maiorSequencia,
} from '@nucleo/conquistas';
import { paraInstante } from '@nucleo/datas';
import { estado, tarefa, evento, em } from './ajudantes';
import type { EstadoDominio } from '@nucleo/tipos';

const HOJE = '2026-08-14'; // sexta
const AGORA = em(HOJE, '15:00');

const feita = (quando: string, extras = {}) =>
  tarefa({ data: HOJE, status: 'concluida', concluidaEm: paraInstante(em(quando, '10:00')), ...extras });

const ids = (e: EstadoDominio, agora = AGORA) => conquistasNovas(e, agora).map((c) => c.id);

describe('o catálogo', () => {
  it('não tem id repetido', () => {
    expect(new Set(CATALOGO.map((c) => c.id)).size).toBe(CATALOGO.length);
  });

  it('toda conquista tem nome, descrição e ícone', () => {
    for (const c of CATALOGO) {
      expect(c.nome.length, c.id).toBeGreaterThan(0);
      expect(c.descricao.length, c.id).toBeGreaterThan(0);
      expect(c.icone.length, c.id).toBeGreaterThan(0);
    }
  });

  it('nenhuma menciona XP ou nível — a decisão da §6.3 da auditoria', () => {
    const texto = CATALOGO.map((c) => `${c.nome} ${c.descricao}`).join(' ');
    expect(texto).not.toMatch(/\bXP\b|nível|pontos|ranking/i);
  });

  it('estado vazio não desbloqueia nada', () => {
    expect(ids(estado())).toEqual([]);
  });
});

describe('as condições', () => {
  it('a primeira tarefa concluída desbloqueia o primeiro passo', () => {
    expect(ids(estado({ tarefas: [feita(HOJE)] }))).toContain('primeiro-passo');
  });

  it('cinco concluídas desbloqueiam "começando com tudo"', () => {
    const cinco = Array.from({ length: 5 }, () => feita(HOJE));
    expect(ids(estado({ tarefas: cinco }))).toContain('comecando-com-tudo');
    expect(ids(estado({ tarefas: cinco.slice(0, 4) }))).not.toContain('comecando-com-tudo');
  });

  it('dez num dia só desbloqueiam "hoje ninguém me segura"', () => {
    const dez = Array.from({ length: 10 }, () => feita(HOJE));
    expect(ids(estado({ tarefas: dez }))).toContain('ninguem-me-segura');
  });

  it('mas dez espalhadas por dias diferentes não', () => {
    const espalhadas = [
      feita('2026-08-10'), feita('2026-08-10'), feita('2026-08-10'),
      feita('2026-08-11'), feita('2026-08-11'), feita('2026-08-11'),
      feita('2026-08-12'), feita('2026-08-12'), feita('2026-08-12'), feita('2026-08-13'),
    ];
    expect(ids(estado({ tarefas: espalhadas }))).not.toContain('ninguem-me-segura');
  });

  it('foco total exige prioridades — dia sem nenhuma não conta', () => {
    // tarefa sem prazo e sem gravidade é "normal": não é prioridade
    const soNormais = estado({ tarefas: [tarefa({ status: 'concluida', concluidaEm: paraInstante(AGORA) })] });
    expect(ids(soNormais)).not.toContain('foco-total');

    const comPrioridade = estado({ tarefas: [feita(HOJE, { gravidade: 'critica' })] });
    expect(ids(comPrioridade)).toContain('foco-total');
  });

  it('foco total não sai se sobrar uma prioridade aberta', () => {
    const e = estado({
      tarefas: [feita(HOJE, { gravidade: 'critica' }), tarefa({ data: HOJE, gravidade: 'urgente' })],
    });
    expect(ids(e)).not.toContain('foco-total');
  });

  it('"hoje eu fui adulta" olha só as urgentes', () => {
    const e = estado({
      tarefas: [
        feita(HOJE, { gravidade: 'urgente' }), // urgente e feita
        tarefa({ data: HOJE }), // importante só por ser de hoje, e aberta
      ],
    });
    expect(ids(e)).toContain('hoje-eu-fui-adulta');
    expect(ids(e)).not.toContain('foco-total');
  });

  it('a primeira sessão de foco desbloqueia o Modo Foco', () => {
    const e = estado({
      sessoesFoco: [{
        id: 's1', inicio: paraInstante(em(HOJE, '14:00')), fim: paraInstante(em(HOJE, '14:25')),
        duracaoMin: 25, concluida: true,
      }],
    });
    expect(ids(e)).toContain('modo-foco');
  });

  it('sessão abandonada não conta', () => {
    const e = estado({
      sessoesFoco: [{ id: 's1', inicio: paraInstante(em(HOJE, '14:00')), duracaoMin: 8, concluida: false }],
    });
    expect(ids(e)).not.toContain('modo-foco');
  });

  it('"café e concentração" quer sessão antes das 9', () => {
    const cedo = estado({
      sessoesFoco: [{
        id: 's1', inicio: paraInstante(em(HOJE, '07:30')), fim: paraInstante(em(HOJE, '07:55')),
        duracaoMin: 25, concluida: true,
      }],
    });
    expect(ids(cedo)).toContain('cafe-e-concentracao');

    const tarde = estado({
      sessoesFoco: [{
        id: 's1', inicio: paraInstante(em(HOJE, '14:00')), fim: paraInstante(em(HOJE, '14:25')),
        duracaoMin: 25, concluida: true,
      }],
    });
    expect(ids(tarde)).not.toContain('cafe-e-concentracao');
  });

  it('"devagar, mas foi" quer tarefa adiada duas vezes e concluída', () => {
    const e = estado({
      tarefas: [feita(HOJE, {
        adiamentos: [
          { em: paraInstante(em('2026-08-10', '09:00')), de: '2026-08-10', para: '2026-08-12' },
          { em: paraInstante(em('2026-08-12', '09:00')), de: '2026-08-12', para: HOJE },
        ],
      })],
    });
    expect(ids(e)).toContain('devagar-mas-foi');
  });

  it('"só mais uma" quer tarefa criada e feita hoje, e que não estava no plano', () => {
    const naoPlanejada = tarefa({
      status: 'concluida',
      criadaEm: paraInstante(em(HOJE, '14:00')),
      concluidaEm: paraInstante(em(HOJE, '14:30')),
    });
    expect(ids(estado({ tarefas: [naoPlanejada] }))).toContain('so-mais-uma');
    // a mesma tarefa, mas com prazo definido, estava no plano
    expect(ids(estado({ tarefas: [{ ...naoPlanejada, data: HOJE }] }))).not.toContain('so-mais-uma');
  });

  it('"mestre da agenda" quer os sete dias da semana com alguma coisa', () => {
    const semana = ['2026-08-10', '2026-08-11', '2026-08-12', '2026-08-13', '2026-08-14', '2026-08-15', '2026-08-16'];
    const cheia = estado({ tarefas: semana.map((d) => tarefa({ data: d })) });
    expect(ids(cheia)).toContain('mestre-da-agenda');

    const comBuraco = estado({ tarefas: semana.slice(0, 6).map((d) => tarefa({ data: d })) });
    expect(ids(comBuraco)).not.toContain('mestre-da-agenda');
  });

  it('compromisso também preenche o dia para o "mestre da agenda"', () => {
    const semana = ['2026-08-10', '2026-08-11', '2026-08-12', '2026-08-13', '2026-08-14', '2026-08-15'];
    const e = estado({
      tarefas: semana.map((d) => tarefa({ data: d })),
      eventos: [evento({ data: '2026-08-16' })],
    });
    expect(ids(e)).toContain('mestre-da-agenda');
  });
});

describe('as conquistas do cronômetro', () => {
  const sessao = (inicio: string, minutos: number, extras = {}) => ({
    id: `s-${inicio}-${minutos}`,
    inicio: paraInstante(em(inicio.slice(0, 10), inicio.slice(11))),
    fim: paraInstante(em(inicio.slice(0, 10), inicio.slice(11))),
    duracaoMin: minutos,
    concluida: true,
    ...extras,
  });

  it('duas horas somadas no mesmo dia', () => {
    const e = estado({ sessoesFoco: [sessao(`${HOJE} 09:00`, 60), sessao(`${HOJE} 14:00`, 60)] });
    expect(ids(e)).toContain('duas-horas-de-cabeca');
  });

  it('mas duas horas espalhadas em dias diferentes NÃO valem', () => {
    const e = estado({
      sessoesFoco: [sessao(`${HOJE} 09:00`, 60), sessao(`2026-08-13 14:00`, 60)],
    });
    expect(ids(e)).not.toContain('duas-horas-de-cabeca');
  });

  it('quatro horas viram maratona', () => {
    const e = estado({
      sessoesFoco: [
        sessao(`${HOJE} 08:00`, 120),
        sessao(`${HOJE} 14:00`, 60),
        sessao(`${HOJE} 16:00`, 60),
      ],
    });
    expect(ids(e)).toContain('maratona');
  });

  it('uma sessão de 50 minutos seguidos', () => {
    expect(ids(estado({ sessoesFoco: [sessao(`${HOJE} 09:00`, 50)] }))).toContain('uma-sentada-so');
    expect(ids(estado({ sessoesFoco: [sessao(`${HOJE} 09:00`, 49)] }))).not.toContain('uma-sentada-so');
  });

  it('dez horas somando tudo, de qualquer dia', () => {
    const e = estado({
      sessoesFoco: Array.from({ length: 12 }, (_, i) =>
        sessao(`2026-08-${String(i + 1).padStart(2, '0')} 10:00`, 50),
      ),
    });
    expect(ids(e)).toContain('dez-horas');
  });

  it('cinco dias seguidos com foco', () => {
    const e = estado({
      sessoesFoco: ['2026-08-10', '2026-08-11', '2026-08-12', '2026-08-13', HOJE].map((d) =>
        sessao(`${d} 10:00`, 25),
      ),
    });
    expect(ids(e)).toContain('nao-perdi-o-fio');
  });

  it('e um buraco no meio reinicia a contagem', () => {
    const e = estado({
      sessoesFoco: ['2026-08-10', '2026-08-11', '2026-08-13', HOJE].map((d) =>
        sessao(`${d} 10:00`, 25),
      ),
    });
    expect(ids(e)).not.toContain('nao-perdi-o-fio');
  });

  it('coruja: sessão começada depois das 23h', () => {
    expect(ids(estado({ sessoesFoco: [sessao(`${HOJE} 23:30`, 25)] }))).toContain('coruja');
    expect(ids(estado({ sessoesFoco: [sessao(`${HOJE} 22:30`, 25)] }))).not.toContain('coruja');
  });

  it('domingo também', () => {
    // 2026-08-16 é domingo
    expect(ids(estado({ sessoesFoco: [sessao('2026-08-16 15:00', 25)] }))).toContain('domingo-tambem');
    expect(ids(estado({ sessoesFoco: [sessao(`${HOJE} 15:00`, 25)] }))).not.toContain('domingo-tambem');
  });

  it('focar numa tarefa e concluir ela no mesmo dia', () => {
    const t = feita(HOJE, { id: 'alvo' });
    const e = estado({
      tarefas: [t],
      sessoesFoco: [sessao(`${HOJE} 09:00`, 25, { tarefaId: 'alvo' })],
    });
    expect(ids(e)).toContain('foco-e-entrega');
  });

  it('sessão abandonada não conta para nenhuma delas', () => {
    const e = estado({
      sessoesFoco: [
        { id: 's1', inicio: paraInstante(em(HOJE, '09:00')), duracaoMin: 180, concluida: false },
      ],
    });
    const saiu = ids(e);
    expect(saiu).not.toContain('duas-horas-de-cabeca');
    expect(saiu).not.toContain('uma-sentada-so');
  });
});

describe('sequência de dias', () => {
  it('conta dias consecutivos, e o buraco reinicia', () => {
    expect(maiorSequencia(estado())).toBe(0);
    expect(maiorSequencia(estado({ tarefas: [feita('2026-08-12'), feita('2026-08-13'), feita(HOJE)] }))).toBe(3);
    expect(maiorSequencia(estado({ tarefas: [feita('2026-08-10'), feita('2026-08-12'), feita(HOJE)] }))).toBe(1);
  });

  it('duas conclusões no mesmo dia contam como um dia só', () => {
    expect(maiorSequencia(estado({ tarefas: [feita(HOJE), feita(HOJE)] }))).toBe(1);
  });

  it('três dias seguidos desbloqueiam o ritmo constante', () => {
    const e = estado({ tarefas: [feita('2026-08-12'), feita('2026-08-13'), feita(HOJE)] });
    expect(ids(e)).toContain('ritmo-constante');
  });
});

describe('só devolve o que MUDOU', () => {
  it('conquista já desbloqueada não volta a aparecer', () => {
    const e = estado({
      tarefas: [feita(HOJE)],
      conquistas: [{
        id: 'primeiro-passo', nome: 'Primeiro passo', descricao: '', icone: '',
        desbloqueadaEm: paraInstante(em('2026-08-01', '10:00')),
      }],
    });
    expect(ids(e)).not.toContain('primeiro-passo');
  });

  it('registro sem data de desbloqueio ainda conta como não desbloqueada', () => {
    const e = estado({
      tarefas: [feita(HOJE)],
      conquistas: [{ id: 'primeiro-passo', nome: 'Primeiro passo', descricao: '', icone: '' }],
    });
    expect(ids(e)).toContain('primeiro-passo');
  });
});

describe('para a tela', () => {
  it('mostra o catálogo inteiro, marcando o que já saiu', () => {
    const e = estado({
      conquistas: [{
        id: 'primeiro-passo', nome: 'x', descricao: 'y', icone: 'z',
        desbloqueadaEm: paraInstante(em('2026-08-01', '10:00')),
      }],
    });
    const tela = paraTela(e);
    expect(tela).toHaveLength(CATALOGO.length);
    expect(tela.find((c) => c.id === 'primeiro-passo')?.desbloqueada).toBe(true);
    expect(tela.filter((c) => c.desbloqueada)).toHaveLength(1);
  });

  it('o texto vem do catálogo, não do banco — fonte única', () => {
    const e = estado({
      conquistas: [{
        id: 'primeiro-passo', nome: 'NOME ANTIGO', descricao: 'DESCRIÇÃO ANTIGA', icone: '?',
        desbloqueadaEm: paraInstante(AGORA),
      }],
    });
    expect(paraTela(e).find((c) => c.id === 'primeiro-passo')?.nome).toBe('Primeiro passo');
  });

  it('conta quantas saíram', () => {
    expect(quantasDesbloqueadas(estado())).toEqual({ feitas: 0, total: CATALOGO.length });
  });
});

describe('robustez', () => {
  it('uma condição que quebrar não derruba a avaliação inteira', () => {
    // tarefa concluída SEM concluidaEm: dado inconsistente vindo de importação
    const e = estado({ tarefas: [tarefa({ status: 'concluida' })] });
    expect(() => conquistasNovas(e, AGORA)).not.toThrow();
  });
});
