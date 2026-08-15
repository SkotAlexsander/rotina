/**
 * Repositório em memória.
 *
 * Existe por dois motivos, e nenhum deles é preguiça:
 *
 * 1. **Testar o contrato sem navegador.** As regras de "salvar substitui pelo
 *    id", "remover ignora id que não existe", "substituirTudo é atômico" valem
 *    para qualquer implementação. Testadas aqui, valem para a do IndexedDB.
 * 2. **Rodar o app sem persistência quando o navegador não deixa** — janela
 *    anônima, IndexedDB bloqueado por política. Melhor um app que funciona e
 *    avisa que não vai lembrar do que a pessoa fez, do que uma tela branca.
 */

import type { EstadoDominio, Perfil } from '@nucleo/tipos';
import type { Colecoes, NomeColecao, Repositorio } from './repositorio';
import { NOMES_COLECOES } from './repositorio';

type Guardado = { [K in NomeColecao]: Map<string, Colecoes[K]> };

export class RepositorioEmMemoria implements Repositorio {
  private dados: Guardado;
  private perfil: Perfil | null = null;
  private aberto = false;

  constructor(inicial?: EstadoDominio) {
    this.dados = Object.fromEntries(NOMES_COLECOES.map((n) => [n, new Map()])) as Guardado;
    if (inicial) this.carregarDe(inicial);
  }

  private carregarDe(estado: EstadoDominio): void {
    this.perfil = estruturaSolta(estado.perfil);
    for (const nome of NOMES_COLECOES) {
      const mapa = new Map<string, unknown>();
      for (const item of estado[nome] as { id: string }[]) {
        mapa.set(item.id, estruturaSolta(item));
      }
      (this.dados as Record<string, Map<string, unknown>>)[nome] = mapa;
    }
  }

  async abrir(): Promise<void> {
    this.aberto = true;
  }

  async carregarTudo(): Promise<EstadoDominio> {
    this.exigirAberto();
    if (!this.perfil) throw new Error('Nenhum perfil guardado.');
    const saida: Record<string, unknown> = { perfil: estruturaSolta(this.perfil) };
    for (const nome of NOMES_COLECOES) {
      saida[nome] = [...this.dados[nome].values()].map(estruturaSolta);
    }
    return saida as unknown as EstadoDominio;
  }

  async salvar<K extends NomeColecao>(colecao: K, itens: Colecoes[K][]): Promise<void> {
    this.exigirAberto();
    const mapa = this.dados[colecao] as Map<string, Colecoes[K]>;
    for (const item of itens) mapa.set(item.id, estruturaSolta(item));
  }

  async remover(colecao: NomeColecao, ids: string[]): Promise<void> {
    this.exigirAberto();
    for (const id of ids) this.dados[colecao].delete(id);
  }

  async salvarPerfil(perfil: Perfil): Promise<void> {
    this.exigirAberto();
    this.perfil = estruturaSolta(perfil);
  }

  async substituirTudo(estado: EstadoDominio): Promise<void> {
    this.exigirAberto();
    this.carregarDe(estado);
  }

  async apagarTudo(): Promise<void> {
    this.exigirAberto();
    this.perfil = null;
    for (const nome of NOMES_COLECOES) this.dados[nome].clear();
  }

  fechar(): void {
    this.aberto = false;
  }

  private exigirAberto(): void {
    if (!this.aberto) throw new Error('O repositório não foi aberto.');
  }
}

/**
 * Cópia profunda na entrada e na saída.
 *
 * Sem isso, quem chamou continua segurando a mesma referência que está
 * "guardada", e mutar o objeto na tela mudaria o banco pelas costas — um
 * defeito que só aparece depois, quando um `undo` não desfaz nada. O IndexedDB
 * faz essa cópia por construção (algoritmo de clonagem estruturada); aqui ela
 * precisa ser explícita para o contrato ser o mesmo.
 */
function estruturaSolta<T>(valor: T): T {
  return structuredClone(valor);
}
