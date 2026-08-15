/**
 * BUSCA GLOBAL — §35 do PDF e §34 do prompt 04.
 *
 * Procura em tarefas, compromissos, projetos, notas e itens da caixa de
 * entrada. Puro: recebe o estado e o termo, devolve os achados.
 *
 * Duas decisões que mudam o resultado na prática:
 *
 * 1. **Acento não conta.** Quem digita "prova de fisiologia" no celular, com
 *    pressa, escreve "fisiologia" sem acento tanto quanto com. Uma busca que
 *    exige o acento certo é uma busca que não acha.
 *
 * 2. **Todas as palavras precisam bater, em qualquer ordem.** "prova anatomia"
 *    acha "Anatomia — prova final". Exigir a frase inteira na ordem exata
 *    devolveria nada na maioria das tentativas reais.
 */

import type { Data, EstadoDominio } from './tipos';
import { calcularPrioridade } from './prioridade';

export type TipoDeAchado = 'tarefa' | 'evento' | 'projeto' | 'nota' | 'inbox';

export interface Achado {
  tipo: TipoDeAchado;
  id: string;
  titulo: string;
  /** o pedaço de contexto que explica por que apareceu */
  detalhe?: string;
  data?: Data;
  concluido?: boolean;
  /** quanto maior, mais acima. Usado só para ordenar. */
  peso: number;
}

/**
 * Tira acento e caixa.
 *
 * `NFD` separa a letra do sinal ("á" vira "a" + acento agudo solto); o filtro
 * seguinte descarta os sinais. O bloco Unicode dos sinais combinantes é
 * U+0300–U+036F, escrito aqui por CÓDIGO e não como classe de caractere numa
 * regex — esses sinais são invisíveis no fonte, somem no diff e quebram se
 * algum editor normalizar o arquivo.
 */
const SINAL_COMBINANTE_INICIO = 0x0300;
const SINAL_COMBINANTE_FIM = 0x036f;

export function normalizarParaBusca(texto: string): string {
  let saida = '';
  for (const caractere of texto.normalize('NFD')) {
    const codigo = caractere.codePointAt(0);
    if (codigo === undefined) continue;
    if (codigo >= SINAL_COMBINANTE_INICIO && codigo <= SINAL_COMBINANTE_FIM) continue;
    saida += caractere;
  }
  return saida.toLowerCase().trim();
}

function bateTodasAsPalavras(alvo: string, palavras: string[]): boolean {
  const normalizado = normalizarParaBusca(alvo);
  return palavras.every((p) => normalizado.includes(p));
}

export const MINIMO_DE_CARACTERES = 2;

/**
 * Procura. Termo curto demais devolve vazio em vez de listar o banco inteiro —
 * uma letra bate em quase tudo, e uma lista de tudo não é resposta.
 */
export function buscar(estado: EstadoDominio, termo: string, hoje: Data): Achado[] {
  const limpo = normalizarParaBusca(termo);
  if (limpo.length < MINIMO_DE_CARACTERES) return [];

  const palavras = limpo.split(/\s+/).filter(Boolean);
  const achados: Achado[] = [];

  for (const t of estado.tarefas) {
    if (t.status === 'arquivada') continue;
    const texto = [t.titulo, t.descricao ?? '', t.tags.join(' ')].join(' ');
    if (!bateTodasAsPalavras(texto, palavras)) continue;

    const p = calcularPrioridade(t, hoje);
    achados.push({
      tipo: 'tarefa',
      id: t.id,
      titulo: t.titulo,
      ...(t.descricao ? { detalhe: t.descricao } : {}),
      ...(t.data ? { data: t.data } : {}),
      concluido: t.status === 'concluida',
      // o que está aberto e urgente vem antes do que já foi concluído
      peso: (t.status === 'concluida' ? 0 : 40) + (100 - p.nota * 3),
    });
  }

  for (const e of estado.eventos) {
    if (!bateTodasAsPalavras([e.titulo, e.descricao ?? '', e.local ?? ''].join(' '), palavras)) continue;
    achados.push({
      tipo: 'evento',
      id: e.id,
      titulo: e.titulo,
      detalhe: `${e.horaInicio}${e.local ? ` · ${e.local}` : ''}`,
      data: e.data,
      peso: 90,
    });
  }

  for (const p of estado.projetos) {
    if (!bateTodasAsPalavras([p.nome, p.descricao ?? ''].join(' '), palavras)) continue;
    achados.push({
      tipo: 'projeto',
      id: p.id,
      titulo: p.nome,
      ...(p.descricao ? { detalhe: p.descricao } : {}),
      ...(p.prazo ? { data: p.prazo } : {}),
      peso: 95,
    });
  }

  for (const n of estado.notas) {
    if (!bateTodasAsPalavras(n.texto, palavras)) continue;
    achados.push({
      tipo: 'nota',
      id: n.id,
      titulo: primeiraLinha(n.texto),
      detalhe: n.texto.length > 80 ? `${n.texto.slice(0, 80)}…` : undefined,
      peso: 70,
    });
  }

  for (const i of estado.inbox) {
    if (!bateTodasAsPalavras(i.texto, palavras)) continue;
    achados.push({ tipo: 'inbox', id: i.id, titulo: i.texto, peso: 60 });
  }

  return achados.sort((a, b) => b.peso - a.peso || a.titulo.localeCompare(b.titulo, 'pt-BR'));
}

function primeiraLinha(texto: string): string {
  const linha = texto.split('\n')[0] ?? texto;
  return linha.length > 60 ? `${linha.slice(0, 60)}…` : linha;
}

export const ROTULO_DO_TIPO: Record<TipoDeAchado, string> = {
  tarefa: 'Tarefa',
  evento: 'Compromisso',
  projeto: 'Projeto',
  nota: 'Nota',
  inbox: 'Caixa de entrada',
};

/** Agrupa por tipo, mantendo a ordem de peso dentro de cada grupo. */
export function agruparPorTipo(achados: Achado[]): { tipo: TipoDeAchado; itens: Achado[] }[] {
  const ordem: TipoDeAchado[] = ['tarefa', 'evento', 'projeto', 'nota', 'inbox'];
  return ordem
    .map((tipo) => ({ tipo, itens: achados.filter((a) => a.tipo === tipo) }))
    .filter((g) => g.itens.length > 0);
}
