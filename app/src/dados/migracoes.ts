/**
 * Versão do esquema e migrações — §7 do prompt 06.
 *
 * A regra: **toda mudança de formato de dado ganha uma versão e um passo de
 * migração.** Nunca se altera o significado de um campo existente sem versão
 * nova; o banco de alguém já tem dado no formato antigo, e esse alguém é a
 * pessoa que usa o app todo dia.
 *
 * Duas migrações diferentes, e é importante não confundir:
 *
 *   ESTRUTURA  o que o IndexedDB faz no `onupgradeneeded`: criar coleção,
 *              criar índice. Roda no navegador, uma vez por versão.
 *   CONTEÚDO   transformar os dados já gravados (ou os de um arquivo
 *              importado). É função pura, e por isso é testável.
 */

import type { EstadoDominio } from '@nucleo/tipos';
import { NOMES_COLECOES } from './repositorio';

/** Sobe de 1 em 1. Nunca reaproveitar número. */
export const VERSAO_ESQUEMA = 1;

export interface PassoDeMigracao {
  /** de qual versão este passo parte */
  de: number;
  /** para qual versão ele leva */
  para: number;
  descricao: string;
  /** transformação do conteúdo. Recebe e devolve um objeto solto: o dado
   *  antigo, por definição, não obedece ao tipo de hoje. */
  migrar: (dados: Record<string, unknown>) => Record<string, unknown>;
}

/**
 * Os passos, em ordem. Hoje está vazio — a versão 1 é a primeira.
 *
 * Quando a versão 2 chegar, entra aqui um passo `{de: 1, para: 2, ...}`, e o
 * teste que prova a subida entra junto. Sem exceção: migração sem teste é
 * perda de dado esperando o dia certo.
 */
export const PASSOS: PassoDeMigracao[] = [];

/**
 * Aplica os passos necessários para trazer um conjunto de dados até a versão
 * corrente. Devolve o resultado e o caminho percorrido.
 */
export function migrarConteudo(
  dados: Record<string, unknown>,
  versaoOrigem: number,
  versaoDestino: number = VERSAO_ESQUEMA,
): { dados: Record<string, unknown>; passos: string[] } {
  if (versaoOrigem > versaoDestino) {
    throw new RangeError(
      `Estes dados vieram de uma versão mais nova do aplicativo (${versaoOrigem}). ` +
        'Atualize o aplicativo antes de importar.',
    );
  }

  let atual = dados;
  const percorridos: string[] = [];
  let versao = versaoOrigem;

  while (versao < versaoDestino) {
    const passo = PASSOS.find((p) => p.de === versao);
    if (!passo) {
      throw new RangeError(
        `Não há caminho de migração da versão ${versao} para a ${versao + 1}. ` +
          'Os dados não foram alterados.',
      );
    }
    atual = passo.migrar(atual);
    percorridos.push(`${passo.de} → ${passo.para}: ${passo.descricao}`);
    versao = passo.para;
  }

  return { dados: atual, passos: percorridos };
}

/**
 * Garante que um objeto solto tem a forma de um estado utilizável.
 *
 * Coleção faltando vira vetor vazio em vez de derrubar o app: um arquivo de
 * uma versão antiga, ou editado à mão, não pode significar tela branca. O que
 * não pode faltar é o perfil — sem ele não há aplicativo.
 */
export function completarEstado(dados: Record<string, unknown>): EstadoDominio {
  const saida: Record<string, unknown> = { ...dados };
  for (const nome of NOMES_COLECOES) {
    if (!Array.isArray(saida[nome])) saida[nome] = [];
  }
  return saida as unknown as EstadoDominio;
}
