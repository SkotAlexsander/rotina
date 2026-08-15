/**
 * Exportar, importar e apagar.
 *
 * É o que substitui o backup em nuvem que o ADR-002 decidiu não ter. O §47 do
 * PDF pede backup, exportação de dados e exclusão de conta; sem servidor, isso
 * vira um arquivo que a pessoa guarda onde quiser.
 *
 * O arquivo é JSON legível de propósito. Ninguém precisa deste aplicativo para
 * ler o que escreveu — e um formato que só o próprio app entende é uma prisão
 * educada.
 */

import type { EstadoDominio } from '@nucleo/tipos';
import { NOMES_COLECOES } from './repositorio';
import { VERSAO_ESQUEMA, completarEstado, migrarConteudo } from './migracoes';

export const MARCA_DO_ARQUIVO = 'central-pessoal-inteligente';

export interface Envelope {
  aplicativo: string;
  versaoEsquema: number;
  exportadoEm: string;
  /** contagem por coleção — deixa a conferência possível sem abrir os dados */
  resumo: Record<string, number>;
  dados: EstadoDominio;
}

// ────────────────────────────────────────────────────────── exportar ────

export function montarEnvelope(estado: EstadoDominio, agora: Date): Envelope {
  const resumo: Record<string, number> = {};
  for (const nome of NOMES_COLECOES) resumo[nome] = estado[nome].length;

  return {
    aplicativo: MARCA_DO_ARQUIVO,
    versaoEsquema: VERSAO_ESQUEMA,
    exportadoEm: agora.toISOString(),
    resumo,
    dados: estado,
  };
}

export function paraJSON(estado: EstadoDominio, agora: Date): string {
  return JSON.stringify(montarEnvelope(estado, agora), null, 2);
}

/** `central-pessoal-2026-08-14.json` — ordenável por nome, que é o que se quer. */
export function nomeDoArquivo(agora: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `central-pessoal-${agora.getFullYear()}-${p(agora.getMonth() + 1)}-${p(agora.getDate())}.json`;
}

// ────────────────────────────────────────────────────────── importar ────

/**
 * Escreve uma coleção já limpa de volta no estado.
 *
 * O `EstadoDominio` não tem assinatura de índice — de propósito, para o
 * TypeScript pegar nome de coleção errado. Aqui a chave já foi validada contra
 * `NOMES_COLECOES`, então a conversão é segura e fica isolada num lugar só.
 */
function atribuirColecao(
  estado: EstadoDominio,
  nome: (typeof NOMES_COLECOES)[number],
  itens: unknown[],
): void {
  (estado as unknown as Record<string, unknown>)[nome] = itens;
}

export type ResultadoImportacao =
  | { ok: true; estado: EstadoDominio; avisos: string[]; passos: string[] }
  | { ok: false; erro: string };

/**
 * Lê um arquivo exportado e devolve o estado, ou uma recusa explicada.
 *
 * A postura é a do §5 do 01_SEGURANCA: **o arquivo é entrada não confiável.**
 * Pode ter sido editado à mão, truncado no meio, ou vir de uma versão futura.
 * Nada aqui confia na forma; tudo é conferido antes de virar dado.
 */
export function lerEnvelope(texto: string): ResultadoImportacao {
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch {
    return { ok: false, erro: 'Este arquivo não é um backup da Central Pessoal.' };
  }

  if (typeof bruto !== 'object' || bruto === null || Array.isArray(bruto)) {
    return { ok: false, erro: 'Este arquivo não é um backup da Central Pessoal.' };
  }
  const envelope = bruto as Partial<Envelope>;

  if (envelope.aplicativo !== MARCA_DO_ARQUIVO) {
    return { ok: false, erro: 'Este arquivo é de outro aplicativo.' };
  }

  const versao = envelope.versaoEsquema;
  if (typeof versao !== 'number' || !Number.isInteger(versao) || versao < 1) {
    return { ok: false, erro: 'Este backup não diz de qual versão veio.' };
  }
  if (versao > VERSAO_ESQUEMA) {
    return {
      ok: false,
      erro:
        'Este backup foi feito por uma versão mais nova do aplicativo. ' +
        'Atualize a Central Pessoal antes de importar.',
    };
  }

  if (typeof envelope.dados !== 'object' || envelope.dados === null) {
    return { ok: false, erro: 'O backup está sem os dados.' };
  }

  let migrado: Record<string, unknown>;
  let passos: string[];
  try {
    const r = migrarConteudo(envelope.dados as unknown as Record<string, unknown>, versao);
    migrado = r.dados;
    passos = r.passos;
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : 'Não foi possível ler este backup.' };
  }

  const avisos: string[] = [];

  const perfil = migrado['perfil'];
  if (typeof perfil !== 'object' || perfil === null) {
    return { ok: false, erro: 'O backup está sem o perfil. Não dá para restaurar.' };
  }

  for (const nome of NOMES_COLECOES) {
    if (migrado[nome] !== undefined && !Array.isArray(migrado[nome])) {
      return { ok: false, erro: `A parte "${nome}" do backup está corrompida.` };
    }
    if (migrado[nome] === undefined) {
      avisos.push(`O backup não tinha "${nome}". Essa parte entrou vazia.`);
    }
  }

  const estado = completarEstado(migrado);

  /*
   * Item sem id não pode entrar: o repositório usa o id como chave, e um item
   * sem chave desapareceria na primeira gravação — ou pior, sobrescreveria
   * outro. Descartar e AVISAR é melhor que recusar o arquivo inteiro por causa
   * de uma linha ruim.
   */
  for (const nome of NOMES_COLECOES) {
    const antes = estado[nome].length;
    const limpo = (estado[nome] as { id?: unknown }[]).filter(
      (item) => typeof item?.id === 'string' && item.id.length > 0,
    );
    if (limpo.length !== antes) {
      avisos.push(`${antes - limpo.length} ${antes - limpo.length === 1 ? 'item' : 'itens'} de "${nome}" ${antes - limpo.length === 1 ? 'estava' : 'estavam'} sem identificador e ${antes - limpo.length === 1 ? 'foi descartado' : 'foram descartados'}.`);
      atribuirColecao(estado, nome, limpo);
    }

    const ids = new Set<string>();
    const semRepetir = (estado[nome] as { id: string }[]).filter((item) => {
      if (ids.has(item.id)) return false;
      ids.add(item.id);
      return true;
    });
    if (semRepetir.length !== estado[nome].length) {
      avisos.push(`"${nome}" tinha itens repetidos. Ficou uma cópia de cada.`);
      atribuirColecao(estado, nome, semRepetir);
    }
  }

  return { ok: true, estado, avisos, passos };
}

/** Um resumo em português do que vai entrar, para a tela confirmar antes. */
export function descreverImportacao(estado: EstadoDominio): string {
  const partes: string[] = [];
  const rotulos: Partial<Record<(typeof NOMES_COLECOES)[number], [string, string]>> = {
    tarefas: ['tarefa', 'tarefas'],
    eventos: ['compromisso', 'compromissos'],
    projetos: ['projeto', 'projetos'],
    notas: ['nota', 'notas'],
    inbox: ['item na caixa de entrada', 'itens na caixa de entrada'],
  };

  for (const [nome, [singular, plural]] of Object.entries(rotulos) as [
    (typeof NOMES_COLECOES)[number],
    [string, string],
  ][]) {
    const n = estado[nome].length;
    if (n > 0) partes.push(`${n} ${n === 1 ? singular : plural}`);
  }

  if (partes.length === 0) return 'Este backup está vazio.';
  if (partes.length === 1) return partes[0]!;
  return `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`;
}

/**
 * Vale a pena lembrar de fazer backup?
 *
 * O risco real do local-first não é ataque — é a pessoa limpar os dados do
 * navegador sem saber o que está limpando. O aviso é discreto e só aparece
 * quando já há o que perder.
 */
export const DIAS_ATE_LEMBRAR_BACKUP = 30;

export function precisaLembrarDeBackup(
  ultimoBackup: string | null,
  estado: EstadoDominio,
  agora: Date,
): boolean {
  const temConteudo = estado.tarefas.length + estado.eventos.length + estado.notas.length >= 10;
  if (!temConteudo) return false;
  if (!ultimoBackup) return true;
  const dias = (agora.getTime() - new Date(ultimoBackup).getTime()) / 86_400_000;
  return dias >= DIAS_ATE_LEMBRAR_BACKUP;
}
