/**
 * A agenda do dia: o que ocupa tempo, o que colide, o que cabe e onde.
 *
 * Aqui mora a correção do defeito D6 da auditoria: o protótipo só via conflito
 * quando os horários eram idênticos, então uma tarefa às 08:30 no meio de uma
 * aula que começou às 08:00 passava batido. Conflito é SOBREPOSIÇÃO, e
 * sobreposição exige duração.
 */

import type { Data, Evento, Hora, Tarefa } from './tipos';
import { diasEntre, horaDeMinutos, minutosDaHora, duracaoEmPalavras } from './datas';
import { calcularPrioridade, ORDEM_PRIORIDADE } from './prioridade';

/** Quando um evento não diz quanto dura, assume-se uma hora. */
export const DURACAO_PADRAO_EVENTO = 60;
/** Quando uma tarefa não diz quanto dura, assume-se meia hora ao encaixá-la. */
export const DURACAO_PADRAO_TAREFA = 30;

/** A jornada considerada ao procurar espaço livre. Vem das preferências. */
export interface Jornada {
  inicio: Hora;
  fim: Hora;
}
export const JORNADA_PADRAO: Jornada = { inicio: '07:00', fim: '22:00' };

/** Um item na linha do tempo, já normalizado — tarefa e evento viram a mesma coisa. */
export interface ItemAgenda {
  id: string;
  tipo: 'evento' | 'tarefa';
  titulo: string;
  data: Data;
  inicioMin: number;
  /** duração em minutos. 0 = ponto no tempo (tarefa com horário e sem duração). */
  duracaoMin: number;
  fimMin: number;
  concluido: boolean;
}

function itemDeEvento(e: Evento): ItemAgenda {
  const inicio = minutosDaHora(e.horaInicio);
  const dur = e.duracaoMin > 0 ? e.duracaoMin : DURACAO_PADRAO_EVENTO;
  return {
    id: e.id, tipo: 'evento', titulo: e.titulo, data: e.data,
    inicioMin: inicio, duracaoMin: dur, fimMin: inicio + dur, concluido: false,
  };
}

function itemDeTarefa(t: Tarefa): ItemAgenda | null {
  if (!t.data || !t.horario) return null;
  const inicio = minutosDaHora(t.horario);
  const dur = t.duracaoMin ?? 0;
  return {
    id: t.id, tipo: 'tarefa', titulo: t.titulo, data: t.data,
    inicioMin: inicio, duracaoMin: dur, fimMin: inicio + dur,
    concluido: t.status === 'concluida',
  };
}

/** Tudo que ocupa a linha do tempo de um dia, em ordem cronológica. */
export function itensDoDia(tarefas: Tarefa[], eventos: Evento[], data: Data): ItemAgenda[] {
  const itens: ItemAgenda[] = [];
  for (const e of eventos) if (e.data === data) itens.push(itemDeEvento(e));
  for (const t of tarefas) {
    if (t.data !== data) continue;
    if (t.status === 'arquivada') continue;
    const item = itemDeTarefa(t);
    if (item) itens.push(item);
  }
  return itens.sort((a, b) => a.inicioMin - b.inicioMin || a.fimMin - b.fimMin);
}

// ────────────────────────────────────────────────────────────── conflito ────

/**
 * Dois itens se sobrepõem?
 *
 * Intervalos são semiabertos: [início, fim). Encostar não é conflito — uma aula
 * que acaba às 10:00 e outra que começa às 10:00 convivem.
 *
 * Item sem duração é um ponto: conflita quando cai DENTRO de outro intervalo.
 * É esse caso que o protótipo não pegava.
 */
export function seSobrepoem(a: ItemAgenda, b: ItemAgenda): boolean {
  if (a.data !== b.data) return false;
  if (a.duracaoMin === 0 && b.duracaoMin === 0) return a.inicioMin === b.inicioMin;
  if (a.duracaoMin === 0) return a.inicioMin >= b.inicioMin && a.inicioMin < b.fimMin;
  if (b.duracaoMin === 0) return b.inicioMin >= a.inicioMin && b.inicioMin < a.fimMin;
  return a.inicioMin < b.fimMin && b.inicioMin < a.fimMin;
}

export interface Conflito {
  a: ItemAgenda;
  b: ItemAgenda;
  /** quantos minutos de sobreposição. 0 quando um dos dois é ponto no tempo. */
  minutosSobrepostos: number;
}

/** Todos os pares que colidem num dia. Ignora o que já foi concluído. */
export function conflitosDoDia(itens: ItemAgenda[]): Conflito[] {
  const ativos = itens.filter((i) => !i.concluido);
  const conflitos: Conflito[] = [];
  for (let i = 0; i < ativos.length; i++) {
    for (let j = i + 1; j < ativos.length; j++) {
      const a = ativos[i]!;
      const b = ativos[j]!;
      if (!seSobrepoem(a, b)) continue;
      const sobreposicao = Math.max(0, Math.min(a.fimMin, b.fimMin) - Math.max(a.inicioMin, b.inicioMin));
      conflitos.push({ a, b, minutosSobrepostos: sobreposicao });
    }
  }
  return conflitos;
}

/**
 * O que colide com um horário que se pretende marcar. É o que a tela de criar
 * consulta antes de salvar (§13 do PDF, §12 do prompt 04).
 */
export function conflitosDe(
  candidato: { data: Data; horario: Hora; duracaoMin?: number; ignorarId?: string },
  itens: ItemAgenda[],
): ItemAgenda[] {
  const inicio = minutosDaHora(candidato.horario);
  const dur = candidato.duracaoMin ?? 0;
  const alvo: ItemAgenda = {
    id: '@candidato', tipo: 'tarefa', titulo: '', data: candidato.data,
    inicioMin: inicio, duracaoMin: dur, fimMin: inicio + dur, concluido: false,
  };
  return itens.filter((i) => !i.concluido && i.id !== candidato.ignorarId && seSobrepoem(alvo, i));
}

// ──────────────────────────────────────────────────────── espaço livre ────

export interface Janela {
  inicioMin: number;
  fimMin: number;
  duracaoMin: number;
}

/** Os buracos livres do dia dentro da jornada, já com os ocupados descontados. */
export function janelasLivres(itens: ItemAgenda[], jornada: Jornada = JORNADA_PADRAO): Janela[] {
  const abertura = minutosDaHora(jornada.inicio);
  const fechamento = minutosDaHora(jornada.fim);

  const ocupados = itens
    .filter((i) => !i.concluido && i.duracaoMin > 0)
    .map((i) => ({ inicio: Math.max(i.inicioMin, abertura), fim: Math.min(i.fimMin, fechamento) }))
    .filter((o) => o.fim > o.inicio)
    .sort((a, b) => a.inicio - b.inicio);

  // funde os que se tocam ou se sobrepõem
  const fundidos: { inicio: number; fim: number }[] = [];
  for (const o of ocupados) {
    const ultimo = fundidos[fundidos.length - 1];
    if (ultimo && o.inicio <= ultimo.fim) ultimo.fim = Math.max(ultimo.fim, o.fim);
    else fundidos.push({ ...o });
  }

  const janelas: Janela[] = [];
  let cursor = abertura;
  for (const o of fundidos) {
    if (o.inicio > cursor) janelas.push({ inicioMin: cursor, fimMin: o.inicio, duracaoMin: o.inicio - cursor });
    cursor = Math.max(cursor, o.fim);
  }
  if (cursor < fechamento) janelas.push({ inicioMin: cursor, fimMin: fechamento, duracaoMin: fechamento - cursor });

  return janelas;
}

/** "Essa tarefa cabe neste horário?" — §13 do prompt 04. */
export function cabeNoHorario(
  candidato: { data: Data; horario: Hora; duracaoMin: number },
  itens: ItemAgenda[],
): { cabe: boolean; colideCom: ItemAgenda[] } {
  const colideCom = conflitosDe(candidato, itens);
  return { cabe: colideCom.length === 0, colideCom };
}

/**
 * "Quanto tempo eu tenho?" — §15 do prompt 04.
 * Devolve as tarefas pendentes que cabem no tempo informado, das mais
 * prioritárias para as menos.
 */
export function atividadesQueCabemEm(
  minutosDisponiveis: number,
  tarefas: Tarefa[],
  hoje: Data,
): Tarefa[] {
  return tarefas
    .filter((t) => t.status === 'pendente' || t.status === 'em_andamento')
    .filter((t) => (t.duracaoMin ?? DURACAO_PADRAO_TAREFA) <= minutosDisponiveis)
    .sort((a, b) => {
      const pa = ORDEM_PRIORIDADE[calcularPrioridade(a, hoje).nivel];
      const pb = ORDEM_PRIORIDADE[calcularPrioridade(b, hoje).nivel];
      if (pa !== pb) return pa - pb;
      // empatou: a mais curta primeiro, que é a que cabe melhor no tempo solto
      return (a.duracaoMin ?? DURACAO_PADRAO_TAREFA) - (b.duracaoMin ?? DURACAO_PADRAO_TAREFA);
    });
}

// ───────────────────────────────────────────────────────────── carga ────

export interface Carga {
  qtdTarefas: number;
  qtdCompromissos: number;
  minutosOcupados: number;
  minutosLivres: number;
  /** 0 a 1. Acima de 0,85 a régua considera o dia cheio. */
  ocupacao: number;
  sobrecarregado: boolean;
  /** frase pronta, no tom do §20.5 do prompt 04 — sem culpa, sem alarme. */
  aviso: string | null;
}

export const LIMITES_CARGA = {
  /** acima disto, o dia está cheio mesmo que sobre buraco */
  ocupacaoAlta: 0.85,
  /** ou muitos itens, mesmo curtos */
  itensDemais: 10,
  /** tarefas pendentes com prazo hoje, sem horário marcado */
  pendentesDemais: 8,
} as const;

export function avaliarCarga(
  tarefas: Tarefa[],
  eventos: Evento[],
  data: Data,
  jornada: Jornada = JORNADA_PADRAO,
): Carga {
  const itens = itensDoDia(tarefas, eventos, data).filter((i) => !i.concluido);
  const doDia = tarefas.filter((t) => t.data === data && t.status !== 'concluida' && t.status !== 'arquivada');

  const jornadaMin = minutosDaHora(jornada.fim) - minutosDaHora(jornada.inicio);
  const livres = janelasLivres(itens, jornada).reduce((s, j) => s + j.duracaoMin, 0);
  const ocupados = Math.max(0, jornadaMin - livres);
  const ocupacao = jornadaMin > 0 ? ocupados / jornadaMin : 0;

  const qtdCompromissos = itens.filter((i) => i.tipo === 'evento').length;
  const qtdTarefas = doDia.length;
  const totalItens = qtdCompromissos + qtdTarefas;

  const cheioPorTempo = ocupacao >= LIMITES_CARGA.ocupacaoAlta;
  const cheioPorQuantidade = totalItens >= LIMITES_CARGA.itensDemais;
  const sobrecarregado = cheioPorTempo || cheioPorQuantidade;

  let aviso: string | null = null;
  if (sobrecarregado) {
    const partes: string[] = [];
    if (qtdTarefas) partes.push(`${qtdTarefas} ${qtdTarefas === 1 ? 'tarefa' : 'tarefas'}`);
    if (qtdCompromissos) partes.push(`${qtdCompromissos} ${qtdCompromissos === 1 ? 'compromisso' : 'compromissos'}`);
    aviso = cheioPorTempo && !cheioPorQuantidade
      ? `Este dia está bastante cheio: sobram ${duracaoEmPalavras(livres)} livres.`
      : `Este dia está bastante cheio: ${partes.join(' e ')}.`;
  }

  return {
    qtdTarefas, qtdCompromissos,
    minutosOcupados: ocupados, minutosLivres: livres,
    ocupacao: Math.round(ocupacao * 100) / 100,
    sobrecarregado, aviso,
  };
}

// ──────────────────────────────────────────────── organizar meu dia ────

export interface SugestaoDeEncaixe {
  tarefaId: string;
  titulo: string;
  horario: Hora;
  duracaoMin: number;
  /** por que foi parar aqui — a prévia mostra isso */
  motivo: string;
}

export interface PropostaDeDia {
  data: Data;
  encaixes: SugestaoDeEncaixe[];
  /** o que não coube, e por quê */
  naoCoube: { tarefaId: string; titulo: string; motivo: string }[];
  minutosLivresRestantes: number;
}

/**
 * "Organizar meu dia" — §14 do PDF e §14 do prompt 04.
 *
 * Encaixa as tarefas SEM horário nos buracos livres, da mais prioritária para a
 * menos. Devolve uma PROPOSTA: nada é aplicado aqui. O §14 do prompt 04 é
 * explícito — nunca alterar automaticamente sem confirmação.
 *
 * O que já tem horário não é tocado: o §13 do PDF diz que compromisso existente
 * não se mexe sozinho.
 */
export function organizarMeuDia(
  tarefas: Tarefa[],
  eventos: Evento[],
  data: Data,
  jornada: Jornada = JORNADA_PADRAO,
  /** só encaixa a partir deste horário — não adianta sugerir 08:00 às 15h */
  aPartirDe?: Hora,
): PropostaDeDia {
  const itens = itensDoDia(tarefas, eventos, data).filter((i) => !i.concluido);
  const pisoMin = aPartirDe ? minutosDaHora(aPartirDe) : minutosDaHora(jornada.inicio);

  const janelas = janelasLivres(itens, jornada)
    .map((j) => ({ ...j, inicioMin: Math.max(j.inicioMin, pisoMin) }))
    .map((j) => ({ ...j, duracaoMin: j.fimMin - j.inicioMin }))
    .filter((j) => j.duracaoMin > 0);

  const candidatas = tarefas
    .filter((t) => t.data === data && !t.horario)
    .filter((t) => t.status === 'pendente' || t.status === 'em_andamento')
    .sort((a, b) => {
      const pa = ORDEM_PRIORIDADE[calcularPrioridade(a, data).nivel];
      const pb = ORDEM_PRIORIDADE[calcularPrioridade(b, data).nivel];
      if (pa !== pb) return pa - pb;
      // a mais longa primeiro entre iguais: acomoda melhor o que sobra
      return (b.duracaoMin ?? DURACAO_PADRAO_TAREFA) - (a.duracaoMin ?? DURACAO_PADRAO_TAREFA);
    });

  const encaixes: SugestaoDeEncaixe[] = [];
  const naoCoube: PropostaDeDia['naoCoube'] = [];

  for (const t of candidatas) {
    const dur = t.duracaoMin ?? DURACAO_PADRAO_TAREFA;
    const janela = janelas.find((j) => j.duracaoMin >= dur);
    if (!janela) {
      naoCoube.push({
        tarefaId: t.id,
        titulo: t.titulo,
        motivo: `não sobrou bloco de ${duracaoEmPalavras(dur)} neste dia`,
      });
      continue;
    }
    const p = calcularPrioridade(t, data);
    encaixes.push({
      tarefaId: t.id,
      titulo: t.titulo,
      horario: horaDeMinutos(janela.inicioMin),
      duracaoMin: dur,
      motivo: p.nivel === 'normal' ? 'coube no espaço livre' : `${p.nivel}: ${p.motivo}`,
    });
    janela.inicioMin += dur;
    janela.duracaoMin -= dur;
  }

  return {
    data,
    encaixes,
    naoCoube,
    minutosLivresRestantes: janelas.reduce((s, j) => s + j.duracaoMin, 0),
  };
}

/** Tarefas que já passaram do prazo e continuam abertas. */
export function tarefasAtrasadas(tarefas: Tarefa[], hoje: Data): Tarefa[] {
  return tarefas.filter(
    (t) =>
      t.data !== undefined &&
      t.status !== 'concluida' &&
      t.status !== 'arquivada' &&
      diasEntre(hoje, t.data) < 0,
  );
}
