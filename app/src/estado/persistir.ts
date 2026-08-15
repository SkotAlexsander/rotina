/**
 * O que gravar depois de uma ação.
 *
 * As ações do núcleo são imutáveis: o que não mudou continua sendo o **mesmo
 * objeto**. Isso dá de graça uma comparação por referência, exata e barata —
 * nada de comparar campo a campo, nada de gravar a coleção inteira porque um
 * item mudou.
 */

import type { EstadoDominio } from '@nucleo/tipos';
import { NOMES_COLECOES, type NomeColecao, type Repositorio } from '@dados/repositorio';

export interface Diferenca {
  colecao: NomeColecao;
  salvar: { id: string }[];
  remover: string[];
}

/** O que mudou entre dois estados, coleção por coleção. */
export function diferencas(antes: EstadoDominio, depois: EstadoDominio): Diferenca[] {
  const saida: Diferenca[] = [];

  for (const nome of NOMES_COLECOES) {
    const listaAntes = antes[nome] as { id: string }[];
    const listaDepois = depois[nome] as { id: string }[];
    if (listaAntes === listaDepois) continue; // mesma referência: nada mudou

    const porIdAntes = new Map(listaAntes.map((i) => [i.id, i]));
    const salvar: { id: string }[] = [];

    for (const item of listaDepois) {
      const anterior = porIdAntes.get(item.id);
      // novo, ou o objeto foi trocado por outro
      if (anterior !== item) salvar.push(item);
      porIdAntes.delete(item.id);
    }

    const remover = [...porIdAntes.keys()];
    if (salvar.length > 0 || remover.length > 0) saida.push({ colecao: nome, salvar, remover });
  }

  return saida;
}

export function perfilMudou(antes: EstadoDominio, depois: EstadoDominio): boolean {
  return antes.perfil !== depois.perfil;
}

/**
 * Grava o que mudou.
 *
 * Remoções antes das inserções: se um id sai de uma coleção e entra em outra
 * na mesma ação, a ordem inversa gravaria e depois apagaria.
 */
export async function persistirMudancas(
  repo: Repositorio,
  antes: EstadoDominio,
  depois: EstadoDominio,
): Promise<void> {
  const mudancas = diferencas(antes, depois);

  for (const m of mudancas) {
    if (m.remover.length > 0) await repo.remover(m.colecao, m.remover);
  }
  for (const m of mudancas) {
    if (m.salvar.length > 0) await repo.salvar(m.colecao, m.salvar as never);
  }
  if (perfilMudou(antes, depois)) await repo.salvarPerfil(depois.perfil);
}
