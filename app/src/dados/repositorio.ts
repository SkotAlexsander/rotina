/**
 * A PORTA da persistência.
 *
 * Tudo o que a interface conhece sobre "guardar" está nesta interface. Trocar
 * IndexedDB por outra coisa — ou acrescentar um servidor um dia — é escrever
 * outra implementação, sem tocar em tela nenhuma. É a condição que o ADR-002
 * impôs ao decidir não ter servidor agora.
 *
 * ── A escolha de desenho, e por quê ──────────────────────────────────────
 *
 * Uma coleção por entidade no banco, mas **o estado inteiro em memória**.
 *
 * O núcleo trabalha assim: toda função é `(estado, agora) => resultado`. Se o
 * banco guardasse um documento único, cada mudança reescreveria megabytes; se
 * a leitura fosse sob demanda, cada tela remontaria o estado inteiro para
 * chamar o núcleo. O meio-termo — escrita granular, leitura uma vez no
 * arranque — é o que serve os dois.
 *
 * Cabe na memória com folga: cinco anos de uso intenso dão poucos megabytes.
 */

import type {
  Categoria,
  Conquista,
  DataImportante,
  EstadoDominio,
  Evento,
  ItemInbox,
  Nota,
  Notificacao,
  Perfil,
  Projeto,
  RegistroHistorico,
  SessaoFoco,
  Tarefa,
} from '@nucleo/tipos';

/** As coleções guardadas. O perfil fica de fora: é um registro só. */
export interface Colecoes {
  tarefas: Tarefa;
  eventos: Evento;
  projetos: Projeto;
  categorias: Categoria;
  notas: Nota;
  inbox: ItemInbox;
  notificacoes: Notificacao;
  conquistas: Conquista;
  datasImportantes: DataImportante;
  sessoesFoco: SessaoFoco;
  historico: RegistroHistorico;
}

export type NomeColecao = keyof Colecoes;

export const NOMES_COLECOES: NomeColecao[] = [
  'tarefas',
  'eventos',
  'projetos',
  'categorias',
  'notas',
  'inbox',
  'notificacoes',
  'conquistas',
  'datasImportantes',
  'sessoesFoco',
  'historico',
];

export interface Repositorio {
  /** Abre (e migra, se preciso). Idempotente. */
  abrir(): Promise<void>;

  /** Lê tudo de uma vez, no arranque. */
  carregarTudo(): Promise<EstadoDominio>;

  /** Grava ou substitui itens de uma coleção. Uma transação só. */
  salvar<K extends NomeColecao>(colecao: K, itens: Colecoes[K][]): Promise<void>;

  /** Remove por id. Ids inexistentes são ignorados em silêncio. */
  remover(colecao: NomeColecao, ids: string[]): Promise<void>;

  salvarPerfil(perfil: Perfil): Promise<void>;

  /** Troca o conteúdo inteiro — é o que a importação usa. Atômico. */
  substituirTudo(estado: EstadoDominio): Promise<void>;

  /** Apaga tudo. Só o botão "apagar meus dados" chama isto. */
  apagarTudo(): Promise<void>;

  fechar(): void;
}

/** Erro da camada de dados, com mensagem que pode ir para a tela. */
export class ErroDeArmazenamento extends Error {
  constructor(
    /** o que dizer para a pessoa, sem jargão (§12 do 01_SEGURANCA) */
    readonly mensagemHumana: string,
    /** o detalhe técnico, para o console e para o relatório de erro */
    causa?: unknown,
  ) {
    super(mensagemHumana);
    this.name = 'ErroDeArmazenamento';
    if (causa !== undefined) this.cause = causa;
  }
}

/**
 * O histórico é a única coleção que cresce para sempre.
 *
 * Sem teto, cinco anos de uso viram centenas de milhares de registros que
 * ninguém lê e que atrasam todo arranque. O corte é por idade, e generoso: as
 * estatísticas do produto olham no máximo o mês, e a revisão semanal, a semana.
 */
export const DIAS_DE_HISTORICO = 400;
