/**
 * A implementação do repositório sobre IndexedDB.
 *
 * IndexedDB é uma API de eventos, de 2010, e escrever direto contra ela é
 * convite a erro. Este arquivo tem duas metades: um envelope de promessas em
 * cima do `IDBRequest`, e o repositório propriamente dito.
 *
 * O que ela dá de graça e por isso foi escolhida (ADR-002): transação atômica
 * de verdade, clonagem estruturada (nada de `JSON.stringify` perdendo tipo),
 * cota grande, e funcionamento com o navegador offline.
 */

import type { EstadoDominio, Perfil } from '@nucleo/tipos';
import type { Colecoes, NomeColecao, Repositorio } from './repositorio';
import { ErroDeArmazenamento, NOMES_COLECOES } from './repositorio';
import { VERSAO_ESQUEMA } from './migracoes';

export const NOME_DO_BANCO = 'central-pessoal';
const LOJA_META = 'meta';
const CHAVE_PERFIL = 'perfil';

/** Índices que valem a pena manter. Consulta por dia é a mais frequente. */
const INDICES: Partial<Record<NomeColecao, { nome: string; campo: string }[]>> = {
  tarefas: [
    { nome: 'por-data', campo: 'data' },
    { nome: 'por-projeto', campo: 'projetoId' },
  ],
  eventos: [{ nome: 'por-data', campo: 'data' }],
  notificacoes: [{ nome: 'por-chave', campo: 'chave' }],
  notas: [{ nome: 'por-tarefa', campo: 'tarefaId' }],
};

// ───────────────────────────────────────────── envelope de promessas ────

function comoPromessa<T>(pedido: IDBRequest<T>): Promise<T> {
  return new Promise((resolver, rejeitar) => {
    pedido.onsuccess = () => resolver(pedido.result);
    pedido.onerror = () => rejeitar(pedido.error);
  });
}

function transacaoConcluida(t: IDBTransaction): Promise<void> {
  return new Promise((resolver, rejeitar) => {
    t.oncomplete = () => resolver();
    t.onerror = () => rejeitar(t.error);
    t.onabort = () => rejeitar(t.error ?? new Error('Transação cancelada.'));
  });
}

// ───────────────────────────────────────────────────── o repositório ────

export class RepositorioIndexedDB implements Repositorio {
  private banco: IDBDatabase | null = null;

  constructor(private readonly nome: string = NOME_DO_BANCO) {}

  async abrir(): Promise<void> {
    if (this.banco) return;
    if (typeof indexedDB === 'undefined') {
      throw new ErroDeArmazenamento(
        'Este navegador não deixa o aplicativo guardar dados. Suas informações não serão salvas.',
      );
    }

    this.banco = await new Promise<IDBDatabase>((resolver, rejeitar) => {
      const pedido = indexedDB.open(this.nome, VERSAO_ESQUEMA);

      pedido.onupgradeneeded = (evento) => {
        const banco = pedido.result;
        const de = evento.oldVersion;
        criarEstrutura(banco, pedido.transaction, de);
      };

      pedido.onsuccess = () => resolver(pedido.result);

      pedido.onerror = () =>
        rejeitar(
          new ErroDeArmazenamento(
            'Não foi possível abrir seus dados. Se você estiver em uma janela anônima, ' +
              'o navegador bloqueia o armazenamento.',
            pedido.error,
          ),
        );

      /*
       * "blocked" acontece quando OUTRA aba tem o banco aberto numa versão
       * antiga. Sem tratar, a abertura fica pendurada para sempre e a tela
       * nunca carrega — e a pessoa não tem como adivinhar que a culpa é da
       * outra aba.
       */
      pedido.onblocked = () =>
        rejeitar(
          new ErroDeArmazenamento(
            'O aplicativo está aberto em outra aba com uma versão diferente. ' +
              'Feche as outras abas e recarregue esta.',
          ),
        );
    });

    // outra aba pediu upgrade: sair da frente em vez de travá-la
    this.banco.onversionchange = () => {
      this.banco?.close();
      this.banco = null;
    };
  }

  private exigirBanco(): IDBDatabase {
    if (!this.banco) throw new ErroDeArmazenamento('Os dados ainda não foram abertos.');
    return this.banco;
  }

  async carregarTudo(): Promise<EstadoDominio> {
    const banco = this.exigirBanco();
    const lojas = [...NOMES_COLECOES, LOJA_META];
    const t = banco.transaction(lojas, 'readonly');

    const perfilPedido = comoPromessa<Perfil | undefined>(
      t.objectStore(LOJA_META).get(CHAVE_PERFIL) as IDBRequest<Perfil | undefined>,
    );
    const colecoes = await Promise.all(
      NOMES_COLECOES.map(async (nome) => [nome, await comoPromessa(t.objectStore(nome).getAll())] as const),
    );
    const perfil = await perfilPedido;
    await transacaoConcluida(t);

    if (!perfil) throw new ErroDeArmazenamento('Nenhum perfil guardado.');

    const saida: Record<string, unknown> = { perfil };
    for (const [nome, itens] of colecoes) saida[nome] = itens;
    return saida as unknown as EstadoDominio;
  }

  async salvar<K extends NomeColecao>(colecao: K, itens: Colecoes[K][]): Promise<void> {
    if (itens.length === 0) return;
    const t = this.exigirBanco().transaction([colecao], 'readwrite');
    const loja = t.objectStore(colecao);
    for (const item of itens) loja.put(item);
    await transacaoConcluida(t);
  }

  async remover(colecao: NomeColecao, ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const t = this.exigirBanco().transaction([colecao], 'readwrite');
    const loja = t.objectStore(colecao);
    for (const id of ids) loja.delete(id);
    await transacaoConcluida(t);
  }

  async salvarPerfil(perfil: Perfil): Promise<void> {
    const t = this.exigirBanco().transaction([LOJA_META], 'readwrite');
    t.objectStore(LOJA_META).put(perfil, CHAVE_PERFIL);
    await transacaoConcluida(t);
  }

  /**
   * Substitui o conteúdo inteiro numa transação só.
   *
   * É atômico de verdade: se qualquer escrita falhar no meio, o IndexedDB
   * desfaz tudo. Importar um arquivo corrompido não pode deixar metade dos
   * dados antigos e metade dos novos.
   */
  async substituirTudo(estado: EstadoDominio): Promise<void> {
    const lojas = [...NOMES_COLECOES, LOJA_META];
    const t = this.exigirBanco().transaction(lojas, 'readwrite');

    t.objectStore(LOJA_META).put(estado.perfil, CHAVE_PERFIL);
    for (const nome of NOMES_COLECOES) {
      const loja = t.objectStore(nome);
      loja.clear();
      for (const item of estado[nome] as { id: string }[]) loja.put(item);
    }
    await transacaoConcluida(t);
  }

  async apagarTudo(): Promise<void> {
    const lojas = [...NOMES_COLECOES, LOJA_META];
    const t = this.exigirBanco().transaction(lojas, 'readwrite');
    for (const nome of lojas) t.objectStore(nome).clear();
    await transacaoConcluida(t);
  }

  fechar(): void {
    this.banco?.close();
    this.banco = null;
  }
}

/**
 * A migração de ESTRUTURA. Roda dentro do `onupgradeneeded`, onde não se pode
 * usar `await`: qualquer coisa assíncrona aqui aborta a transação de upgrade.
 */
function criarEstrutura(banco: IDBDatabase, t: IDBTransaction | null, versaoAntiga: number): void {
  if (versaoAntiga < 1) {
    banco.createObjectStore(LOJA_META); // sem keyPath: a chave vem por fora
    for (const nome of NOMES_COLECOES) {
      const loja = banco.createObjectStore(nome, { keyPath: 'id' });
      for (const indice of INDICES[nome] ?? []) {
        loja.createIndex(indice.nome, indice.campo, { unique: false });
      }
    }
  }

  /*
   * A partir da versão 2, cada bloco vem aqui — e usa `t.objectStore(...)`
   * para mexer em loja que já existe, nunca `banco.transaction(...)`, que
   * não é permitido durante um upgrade.
   */
  void t;
}

/**
 * Pede ao navegador para não apagar estes dados sozinho.
 *
 * Sem isso, o armazenamento é "best-effort": em aperto de espaço, o navegador
 * limpa sem avisar. Com a permissão concedida, ele só apaga por ação explícita
 * da pessoa. É a mitigação do risco R2 do ESTADO.md — e a resposta é honesta:
 * o navegador pode simplesmente dizer não.
 */
export async function pedirArmazenamentoPersistente(): Promise<{
  concedido: boolean;
  suportado: boolean;
}> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return { concedido: false, suportado: false };
  }
  try {
    const jaTem = await navigator.storage.persisted();
    if (jaTem) return { concedido: true, suportado: true };
    return { concedido: await navigator.storage.persist(), suportado: true };
  } catch {
    return { concedido: false, suportado: true };
  }
}

/** Quanto espaço está em uso, para a tela de dados poder mostrar. */
export async function espacoUsado(): Promise<{ usadoBytes: number; cotaBytes: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return null;
  try {
    const e = await navigator.storage.estimate();
    return { usadoBytes: e.usage ?? 0, cotaBytes: e.quota ?? 0 };
  } catch {
    return null;
  }
}
