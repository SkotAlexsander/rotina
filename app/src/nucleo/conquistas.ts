/**
 * Conquistas — §18 e §19 do PDF de design.
 *
 * Duas decisões que moldam este arquivo:
 *
 * 1. **O catálogo mora no código, não no banco.** O banco guarda só QUANDO cada
 *    uma foi desbloqueada. Guardar nome e descrição junto duplicaria texto que
 *    muda com o produto, e um dia a versão no banco divergiria da do código.
 *
 * 2. **Sem XP e sem nível.** As imagens de referência mostram "Nível 12 ·
 *    2.450 XP", mas o §17 do PDF diz "não transformar a aplicação em um jogo",
 *    o §44 pede gamificação SEM pressão e o §24 do prompt 04 diz que o
 *    progresso deve ser informativo. Placar é a métrica que faz a pessoa se
 *    sentir devendo quando a semana foi ruim — e uma estudante de medicina vai
 *    ter semanas ruins. Ver §6.3 da auditoria.
 *
 * Cada condição é uma função pura de (estado, agora). Nenhuma lê o relógio.
 */

import type { EstadoDominio, Data, SessaoFoco, Tarefa } from './tipos';
import {
  dataDoInstante,
  diaDaSemana,
  diasEntre,
  hoje as dataDe,
  inicioDaSemana,
  minutosDaHora,
  paraHora,
  somarDias,
} from './datas';
import { calcularPrioridade } from './prioridade';

export interface DefinicaoConquista {
  id: string;
  nome: string;
  descricao: string;
  /** Emoji é permitido AQUI — §10 do 03 libera em conquista e comemoração. */
  icone: string;
  /** true quando a condição está satisfeita neste instante. */
  condicao: (estado: EstadoDominio, agora: Date) => boolean;
}

// ─────────────────────────────────────────────────────────── ajudantes ────

const concluidas = (e: EstadoDominio): Tarefa[] =>
  e.tarefas.filter((t) => t.status === 'concluida' && t.concluidaEm);

const concluidasEm = (e: EstadoDominio, data: Data): Tarefa[] =>
  concluidas(e).filter((t) => dataDoInstante(t.concluidaEm!) === data);

const sessoesConcluidas = (e: EstadoDominio): SessaoFoco[] =>
  e.sessoesFoco.filter((s) => s.concluida && s.fim);

const minutosDeFocoEm = (e: EstadoDominio, data: Data): number =>
  sessoesConcluidas(e)
    .filter((s) => dataDoInstante(s.inicio) === data)
    .reduce((soma, s) => soma + s.duracaoMin, 0);

const minutosDeFocoTotal = (e: EstadoDominio): number =>
  sessoesConcluidas(e).reduce((soma, s) => soma + s.duracaoMin, 0);

/** A maior sequência de dias seguidos com pelo menos uma sessão de foco. */
function diasSeguidosComFoco(e: EstadoDominio): number {
  const dias = [...new Set(sessoesConcluidas(e).map((s) => dataDoInstante(s.inicio)))].sort();
  if (dias.length === 0) return 0;
  let melhor = 1;
  let atual = 1;
  for (let i = 1; i < dias.length; i++) {
    atual = diasEntre(dias[i - 1]!, dias[i]!) === 1 ? atual + 1 : 1;
    if (atual > melhor) melhor = atual;
  }
  return melhor;
}

/** Dias distintos, ordenados, em que alguma tarefa foi concluída. */
function diasComConclusao(e: EstadoDominio): Data[] {
  return [...new Set(concluidas(e).map((t) => dataDoInstante(t.concluidaEm!)))].sort();
}

/** A maior sequência de dias consecutivos com pelo menos uma conclusão. */
export function maiorSequencia(e: EstadoDominio): number {
  const dias = diasComConclusao(e);
  if (dias.length === 0) return 0;
  let melhor = 1;
  let atual = 1;
  for (let i = 1; i < dias.length; i++) {
    atual = diasEntre(dias[i - 1]!, dias[i]!) === 1 ? atual + 1 : 1;
    if (atual > melhor) melhor = atual;
  }
  return melhor;
}

/** Tarefas de um dia que não estão arquivadas. */
const doDia = (e: EstadoDominio, data: Data): Tarefa[] =>
  e.tarefas.filter((t) => t.data === data && t.status !== 'arquivada');

// ────────────────────────────────────────────────────────── o catálogo ────

export const CATALOGO: DefinicaoConquista[] = [
  {
    id: 'primeiro-passo',
    nome: 'Primeiro passo',
    descricao: 'Você concluiu sua primeira tarefa.',
    icone: '🌱',
    condicao: (e) => concluidas(e).length >= 1,
  },
  {
    id: 'comecando-com-tudo',
    nome: 'Começando com tudo',
    descricao: 'Você concluiu 5 tarefas.',
    icone: '⚡',
    condicao: (e) => concluidas(e).length >= 5,
  },
  {
    id: 'ritmo-constante',
    nome: 'Ritmo constante',
    descricao: 'Você concluiu tarefas por 3 dias seguidos.',
    icone: '🔥',
    condicao: (e) => maiorSequencia(e) >= 3,
  },
  {
    id: 'foco-total',
    nome: 'Foco total',
    descricao: 'Você concluiu todas as prioridades do dia.',
    icone: '🎯',
    condicao: (e, agora) => {
      const hoje = dataDe(agora);
      const prioritarias = doDia(e, hoje).filter(
        (t) => calcularPrioridade(t, hoje).nivel !== 'normal',
      );
      return prioritarias.length > 0 && prioritarias.every((t) => t.status === 'concluida');
    },
  },
  {
    id: 'hoje-eu-fui-adulta',
    nome: 'Hoje eu fui adulta',
    descricao: 'Você resolveu tudo o que era urgente hoje.',
    icone: '🦸',
    condicao: (e, agora) => {
      const hoje = dataDe(agora);
      const urgentes = doDia(e, hoje).filter(
        (t) => calcularPrioridade(t, hoje).nivel === 'urgente',
      );
      return urgentes.length > 0 && urgentes.every((t) => t.status === 'concluida');
    },
  },
  {
    id: 'ninguem-me-segura',
    nome: 'Hoje ninguém me segura',
    descricao: 'Você concluiu 10 tarefas em um único dia.',
    icone: '🐉',
    condicao: (e, agora) => concluidasEm(e, dataDe(agora)).length >= 10,
  },
  {
    id: 'semana-produtiva',
    nome: 'Semana produtiva',
    descricao: 'Você concluiu 20 tarefas em uma semana.',
    icone: '🚀',
    condicao: (e, agora) => {
      const inicio = inicioDaSemana(dataDe(agora), e.perfil.preferencias.primeiroDiaSemana);
      const fim = somarDias(inicio, 6);
      return concluidas(e).filter((t) => {
        const d = dataDoInstante(t.concluidaEm!);
        return d >= inicio && d <= fim;
      }).length >= 20;
    },
  },
  {
    id: 'modo-foco',
    nome: 'Modo foco',
    descricao: 'Você completou sua primeira sessão de foco.',
    icone: '🧘',
    condicao: (e) => sessoesConcluidas(e).length >= 1,
  },
  {
    id: 'cafe-e-concentracao',
    nome: 'Café e concentração',
    descricao: 'Você completou uma sessão de foco antes das 9 da manhã.',
    icone: '☕',
    condicao: (e) =>
      sessoesConcluidas(e).some((s) => minutosDaHora(paraHora(new Date(s.inicio))) < 9 * 60),
  },

  /* ── as do cronômetro ─────────────────────────────────────────────────
   *
   * O tempo é medido pelo relógio, não pelo que foi pedido: quem começa uma
   * sessão de 50 min e encerra aos 12 registra 12. A conquista premia o que
   * aconteceu, não a intenção — senão vira medalha de participação.
   */
  {
    id: 'duas-horas-de-cabeca',
    nome: 'Duas horas de cabeça',
    descricao: 'Você somou 2 horas de foco num único dia.',
    icone: '🧠',
    condicao: (e, agora) => minutosDeFocoEm(e, dataDe(agora)) >= 120,
  },
  {
    id: 'maratona',
    nome: 'Maratona',
    descricao: 'Você somou 4 horas de foco num único dia.',
    icone: '🏅',
    condicao: (e, agora) => minutosDeFocoEm(e, dataDe(agora)) >= 240,
  },
  {
    id: 'uma-sentada-so',
    nome: 'Numa sentada só',
    descricao: 'Você ficou 50 minutos seguidos em foco, sem parar.',
    icone: '🪑',
    condicao: (e) => sessoesConcluidas(e).some((s) => s.duracaoMin >= 50),
  },
  {
    id: 'dez-horas',
    nome: 'Dez horas no total',
    descricao: 'Somando tudo, você já passou 10 horas em Modo Foco.',
    icone: '⏳',
    condicao: (e) => minutosDeFocoTotal(e) >= 600,
  },
  {
    id: 'nao-perdi-o-fio',
    nome: 'Não perdi o fio',
    descricao: 'Você focou em 5 dias seguidos.',
    icone: '🧵',
    condicao: (e) => diasSeguidosComFoco(e) >= 5,
  },
  {
    id: 'coruja',
    nome: 'Coruja',
    descricao: 'Você completou uma sessão de foco depois das 23h.',
    icone: '🦉',
    condicao: (e) =>
      sessoesConcluidas(e).some((s) => minutosDaHora(paraHora(new Date(s.inicio))) >= 23 * 60),
  },
  {
    id: 'domingo-tambem',
    nome: 'Domingo também',
    descricao: 'Você estudou num domingo. A faculdade agradece; o sofá, nem tanto.',
    icone: '🛋️',
    condicao: (e) =>
      sessoesConcluidas(e).some((s) => diaDaSemana(dataDoInstante(s.inicio)) === 0),
  },
  {
    id: 'foco-e-entrega',
    nome: 'Foco e entrega',
    descricao: 'Você focou numa tarefa e concluiu ela no mesmo dia.',
    icone: '🎬',
    condicao: (e) => {
      const comTarefa = sessoesConcluidas(e).filter((s) => s.tarefaId);
      return comTarefa.some((s) => {
        const t = e.tarefas.find((x) => x.id === s.tarefaId);
        return (
          t?.status === 'concluida' &&
          t.concluidaEm !== undefined &&
          dataDoInstante(t.concluidaEm) === dataDoInstante(s.inicio)
        );
      });
    },
  },
  {
    id: 'faxina-aconteceu',
    nome: 'A faxina aconteceu',
    descricao: 'Você esvaziou sua caixa de entrada.',
    icone: '🧹',
    /*
     * "Vazia" não basta: caixa de entrada que NUNCA foi usada também está
     * vazia, e um teste pegou isto — criar a primeira tarefa desbloqueava a
     * conquista de faxina. Esvaziar exige ter tido o que esvaziar, e a prova
     * disso é o histórico de item retirado da caixa.
     */
    condicao: (e) =>
      e.inbox.length === 0 && e.historico.some((h) => h.entidadeTipo === 'item_inbox'),
  },
  {
    id: 'devagar-mas-foi',
    nome: 'Devagar, mas foi',
    descricao: 'Você voltou para uma tarefa que estava parada.',
    icone: '🐢',
    condicao: (e) =>
      e.tarefas.some((t) => t.status === 'concluida' && t.adiamentos.length >= 2),
  },
  {
    id: 'so-mais-uma',
    nome: 'Só mais uma',
    descricao: 'Você concluiu uma tarefa que nem estava planejada.',
    icone: '🏃',
    condicao: (e, agora) => {
      const hoje = dataDe(agora);
      // criada e concluída no mesmo dia, sem prazo definido: não estava no plano
      return concluidasEm(e, hoje).some(
        (t) => t.data === undefined && dataDoInstante(t.criadaEm) === hoje,
      );
    },
  },
  {
    id: 'primeiro-projeto',
    nome: 'Primeiro projeto',
    descricao: 'Você concluiu seu primeiro projeto.',
    icone: '🌟',
    condicao: (e) => e.projetos.some((p) => p.status === 'concluido'),
  },
  {
    id: 'mestre-da-agenda',
    nome: 'Mestre da agenda',
    descricao: 'Você deixou uma semana inteira organizada.',
    icone: '🧙',
    condicao: (e, agora) => {
      const inicio = inicioDaSemana(dataDe(agora), e.perfil.preferencias.primeiroDiaSemana);
      // cada um dos 7 dias tem pelo menos uma tarefa ou compromisso marcado
      return Array.from({ length: 7 }, (_, i) => somarDias(inicio, i)).every(
        (d) =>
          e.tarefas.some((t) => t.data === d && t.status !== 'arquivada') ||
          e.eventos.some((ev) => ev.data === d),
      );
    },
  },
];

// ───────────────────────────────────────────────────────────── avaliar ────

/**
 * Quais conquistas acabaram de ser satisfeitas e ainda não estão desbloqueadas.
 *
 * Só devolve o que MUDOU. Reavaliar o catálogo inteiro a cada ação e mostrar
 * tudo o que já estava satisfeito produziria uma cascata de modais — o §20 do
 * PDF pede o oposto: "não interromper o fluxo do usuário".
 */
export function conquistasNovas(estado: EstadoDominio, agora: Date): DefinicaoConquista[] {
  const jaTem = new Set(
    estado.conquistas.filter((c) => c.desbloqueadaEm).map((c) => c.id),
  );
  return CATALOGO.filter((d) => !jaTem.has(d.id)).filter((d) => {
    try {
      return d.condicao(estado, agora);
    } catch {
      // uma condição que quebra nunca pode derrubar o app inteiro
      return false;
    }
  });
}

export interface ConquistaNaTela {
  id: string;
  nome: string;
  descricao: string;
  icone: string;
  desbloqueada: boolean;
  desbloqueadaEm?: string;
}

/** O catálogo inteiro com o estado de cada uma, para a tela de Conquistas. */
export function paraTela(estado: EstadoDominio): ConquistaNaTela[] {
  const registro = new Map(estado.conquistas.map((c) => [c.id, c]));
  return CATALOGO.map((d) => {
    const r = registro.get(d.id);
    return {
      id: d.id,
      nome: d.nome,
      descricao: d.descricao,
      icone: d.icone,
      desbloqueada: Boolean(r?.desbloqueadaEm),
      ...(r?.desbloqueadaEm ? { desbloqueadaEm: r.desbloqueadaEm } : {}),
    };
  });
}

export function quantasDesbloqueadas(estado: EstadoDominio): { feitas: number; total: number } {
  return {
    feitas: estado.conquistas.filter((c) => c.desbloqueadaEm).length,
    total: CATALOGO.length,
  };
}
