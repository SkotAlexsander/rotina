/**
 * A conta da prioridade.
 *
 * O produto separa três coisas que costumam virar uma só (§16 do prompt 02):
 *
 *   Importância  "quanto isso importa?"          — quem responde é a pessoa
 *   Gravidade    "o que acontece se eu não fizer?" — quem responde é a pessoa
 *   Prioridade   "o que deve vir primeiro?"        — o sistema SUGERE, ela decide
 *
 * A função não devolve só um nível: devolve o motivo. O §8 do PDF pede a frase
 * "essa tarefa parece ter prioridade alta porque vence amanhã" — sem o motivo,
 * a sugestão vira caixa-preta, e o §43 do prompt 04 exige que a pessoa mantenha
 * o controle. Controle sem explicação é só obediência.
 */

import type { Data, Gravidade, Importancia, Prioridade, Tarefa } from './tipos';
import { diasEntre } from './datas';

/** Os pesos ficam nomeados aqui pra serem ajustáveis sem caçar número solto. */
export const PESOS = {
  importancia: { baixa: 0, media: 2, alta: 4, muito_alta: 6 } satisfies Record<Importancia, number>,
  gravidade: { normal: 0, atencao: 2.5, critica: 5, urgente: 7.5 } satisfies Record<Gravidade, number>,
  prazo: { atrasada: 8, hoje: 6, amanha: 4, ateTresDias: 2.5, ateUmaSemana: 1, depois: 0, semData: 0 },
  /** tarefa longa com prazo curto precisa começar antes, não na hora. */
  tarefaLongaComPrazoCurto: 1.5,
  duracaoConsideradaLonga: 120,
  /**
   * O corte de urgente é 11, e não 12, por causa de um caso concreto:
   * gravidade crítica (5) + prazo hoje (6) dá exatamente 11. Com o corte em 12,
   * uma tarefa crítica para hoje ficava classificada como apenas "importante" —
   * o que é errado, e foi um teste que mostrou. Em 11, ela é urgente, e
   * "crítica e vence amanhã" (5 + 4 = 9) segue importante, que é o certo:
   * o crítico de hoje vem antes do crítico de amanhã.
   */
  corte: { urgente: 11, importante: 6 },
} as const;

export interface FatorPrioridade {
  nome: 'prazo' | 'gravidade' | 'importancia' | 'duracao';
  peso: number;
  /** o pedaço de frase que este fator contribui: "vence amanhã", "é crítica"… */
  frase: string;
}

export interface PrioridadeCalculada {
  nivel: Prioridade;
  nota: number;
  /** frase pronta: "vence amanhã e é crítica" */
  motivo: string;
  fatores: FatorPrioridade[];
  /** true quando a pessoa escolheu na mão e a sugestão foi deixada de lado. */
  definidaPelaPessoa: boolean;
  /** o que o sistema sugeriria, mesmo quando ela decidiu outra coisa. */
  sugestao: Prioridade;
}

function fatorPrazo(data: Data | undefined, hoje: Data): FatorPrioridade {
  if (!data) return { nome: 'prazo', peso: PESOS.prazo.semData, frase: '' };
  const dias = diasEntre(hoje, data);
  if (dias < 0) return { nome: 'prazo', peso: PESOS.prazo.atrasada, frase: 'passou do prazo' };
  if (dias === 0) return { nome: 'prazo', peso: PESOS.prazo.hoje, frase: 'é para hoje' };
  if (dias === 1) return { nome: 'prazo', peso: PESOS.prazo.amanha, frase: 'vence amanhã' };
  if (dias <= 3) return { nome: 'prazo', peso: PESOS.prazo.ateTresDias, frase: `vence em ${dias} dias` };
  if (dias <= 7) return { nome: 'prazo', peso: PESOS.prazo.ateUmaSemana, frase: 'vence esta semana' };
  return { nome: 'prazo', peso: PESOS.prazo.depois, frase: '' };
}

function fatorGravidade(g: Gravidade | undefined): FatorPrioridade {
  if (!g) return { nome: 'gravidade', peso: 0, frase: '' };
  const frases: Record<Gravidade, string> = {
    normal: '',
    atencao: 'pede atenção',
    critica: 'é crítica',
    urgente: 'é urgente',
  };
  return { nome: 'gravidade', peso: PESOS.gravidade[g], frase: frases[g] };
}

function fatorImportancia(i: Importancia | undefined): FatorPrioridade {
  if (!i) return { nome: 'importancia', peso: 0, frase: '' };
  const frases: Record<Importancia, string> = {
    baixa: '',
    media: '',
    alta: 'é importante',
    muito_alta: 'é muito importante',
  };
  return { nome: 'importancia', peso: PESOS.importancia[i], frase: frases[i] };
}

function fatorDuracao(tarefa: Tarefa, hoje: Data): FatorPrioridade {
  const vazio: FatorPrioridade = { nome: 'duracao', peso: 0, frase: '' };
  const dur = tarefa.duracaoMin;
  if (!dur || dur < PESOS.duracaoConsideradaLonga) return vazio;
  if (!tarefa.data) return vazio;
  const dias = diasEntre(hoje, tarefa.data);
  if (dias > 1) return vazio;
  return { nome: 'duracao', peso: PESOS.tarefaLongaComPrazoCurto, frase: 'é longa e o prazo está perto' };
}

function nivelDaNota(nota: number): Prioridade {
  if (nota >= PESOS.corte.urgente) return 'urgente';
  if (nota >= PESOS.corte.importante) return 'importante';
  return 'normal';
}

/** Junta as duas frases que mais pesaram: "vence amanhã e é crítica". */
function montarMotivo(fatores: FatorPrioridade[]): string {
  const comFrase = fatores.filter((f) => f.frase && f.peso > 0).sort((a, b) => b.peso - a.peso);
  if (comFrase.length === 0) return 'sem prazo nem urgência definidos';
  if (comFrase.length === 1) return comFrase[0]!.frase;
  return `${comFrase[0]!.frase} e ${comFrase[1]!.frase}`;
}

/**
 * Calcula a prioridade de uma tarefa no dia de referência.
 * `hoje` entra como argumento — a função não lê o relógio (ver ADR-004).
 */
export function calcularPrioridade(tarefa: Tarefa, hoje: Data): PrioridadeCalculada {
  const fatores: FatorPrioridade[] = [
    fatorPrazo(tarefa.data, hoje),
    fatorGravidade(tarefa.gravidade),
    fatorImportancia(tarefa.importancia),
    fatorDuracao(tarefa, hoje),
  ];

  const nota = fatores.reduce((soma, f) => soma + f.peso, 0);
  const sugestao = nivelDaNota(nota);
  const definidaPelaPessoa = tarefa.prioridadeManual !== undefined;

  return {
    nivel: tarefa.prioridadeManual ?? sugestao,
    nota: Math.round(nota * 10) / 10,
    motivo: definidaPelaPessoa ? 'você definiu esta prioridade' : montarMotivo(fatores),
    fatores: fatores.filter((f) => f.peso > 0),
    definidaPelaPessoa,
    sugestao,
  };
}

/** Peso numérico da prioridade, para ordenar. Urgente vem primeiro. */
export const ORDEM_PRIORIDADE: Record<Prioridade, number> = {
  urgente: 0,
  importante: 1,
  normal: 2,
};

/**
 * Ordena tarefas do jeito que a pessoa espera ver na tela:
 * prioridade primeiro, depois quem tem horário marcado (e mais cedo),
 * depois quem vence antes, e por último a ordem de criação — que é estável.
 */
export function ordenarPorPrioridade(tarefas: Tarefa[], hoje: Data): Tarefa[] {
  const calc = new Map(tarefas.map((t) => [t.id, calcularPrioridade(t, hoje)]));
  return [...tarefas].sort((a, b) => {
    const pa = ORDEM_PRIORIDADE[calc.get(a.id)!.nivel];
    const pb = ORDEM_PRIORIDADE[calc.get(b.id)!.nivel];
    if (pa !== pb) return pa - pb;

    if (a.horario && b.horario && a.horario !== b.horario) return a.horario < b.horario ? -1 : 1;
    if (a.horario && !b.horario) return -1;
    if (!a.horario && b.horario) return 1;

    const da = a.data ?? '9999-12-31';
    const db = b.data ?? '9999-12-31';
    if (da !== db) return da < db ? -1 : 1;

    return a.criadaEm < b.criadaEm ? -1 : a.criadaEm > b.criadaEm ? 1 : 0;
  });
}

/**
 * A frase de sugestão, quando o sistema discorda do que está gravado.
 * Devolve null quando não há o que sugerir — o app não fala à toa.
 */
export function sugestaoDePrioridade(tarefa: Tarefa, hoje: Data): string | null {
  const p = calcularPrioridade(tarefa, hoje);
  if (p.definidaPelaPessoa) return null;
  if (p.sugestao === 'normal') return null;
  const rotulo = p.sugestao === 'urgente' ? 'urgente' : 'importante';
  return `Esta tarefa parece ${rotulo} porque ${p.motivo}.`;
}
