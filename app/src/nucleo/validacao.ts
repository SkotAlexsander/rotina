/**
 * Validação de entrada.
 *
 * O §5 do 01_SEGURANCA é a regra: "toda entrada deve ser considerada não
 * confiável" e "não confiar apenas na validação visual do formulário".
 *
 * A postura aqui é NORMALIZAR e ACEITAR sempre que der, e recusar só quando o
 * dado for realmente impossível. Um app pessoal que rejeita o que a pessoa
 * digitou é um app que ela para de usar. Espaço sobrando, título com quebra de
 * linha, hora escrita como "9:5" — nada disso é erro; é entrada humana.
 *
 * O que NÃO se faz aqui: escapar HTML. O React já escapa por construção, e
 * escapar duas vezes produz `&amp;lt;` na tela. Sanitizar na entrada corromperia
 * o dado da pessoa — o lugar de escapar é a saída, e ela já está coberta.
 */

import type { Data, Gravidade, Hora, Importancia, Prioridade } from './tipos';
import { ehDataValida, ehDataFutura, ehHoraValida, minutosDaHora } from './datas';
import { GRAVIDADES, IMPORTANCIAS, PRIORIDADES } from './tipos';

/** Limites de tamanho. Existem para proteger o banco e a tela, não a pessoa. */
export const LIMITES = {
  titulo: 200,
  descricao: 5000,
  nota: 20_000,
  nome: 80,
  profissao: 80,
  tag: 40,
  tagsPorItem: 20,
  duracaoMinutos: 24 * 60,
  itemInbox: 500,
} as const;

export type Resultado<T> =
  | { ok: true; valor: T }
  | { ok: false; erro: string; campo?: string };

const ok = <T>(valor: T): Resultado<T> => ({ ok: true, valor });
const erro = <T>(mensagem: string, campo?: string): Resultado<T> =>
  ({ ok: false, erro: mensagem, ...(campo ? { campo } : {}) });

// ────────────────────────────────────────────────── caracteres invisíveis ────

/**
 * Remove o que não se vê: caracteres de controle e os invisíveis de largura
 * zero. Eles entram sozinhos ao colar texto de PDF ou de página web, não
 * aparecem na tela, e depois quebram a busca — a pessoa procura "prova" e não
 * acha porque o título tem um U+200B no meio.
 *
 * Por que comparação de código, e não classe de caractere numa regex: escrever
 * esses caracteres direto no fonte transforma o arquivo em binário aos olhos do
 * git, do grep e do diff. Aconteceu com a primeira versão deste arquivo — e o
 * TypeScript compilou sem uma reclamação. Defeito que não dá erro.
 */
function ehInvisivel(codigo: number): boolean {
  const controle =
    codigo <= 8 || codigo === 11 || codigo === 12 || (codigo >= 14 && codigo <= 31) || codigo === 127;
  const larguraZero =
    (codigo >= 0x200b && codigo <= 0x200d) || codigo === 0x2060 || codigo === 0xfeff;
  return controle || larguraZero;
}

function tirarInvisiveis(texto: string): string {
  let saida = '';
  for (const caractere of texto) {
    const codigo = caractere.codePointAt(0);
    if (codigo === undefined || !ehInvisivel(codigo)) saida += caractere;
  }
  return saida;
}

// ────────────────────────────────────────────────────────── normalizar ────

/** Colapsa espaço, tira quebra de linha e apara as pontas. */
export function normalizarTexto(bruto: string): string {
  return tirarInvisiveis(bruto).replace(/\s+/g, ' ').trim();
}

/** Igual à de cima, mas preserva os parágrafos — para descrição e nota. */
export function normalizarTextoLongo(bruto: string): string {
  return tirarInvisiveis(bruto)
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .split('\n')
    .map((linha) => linha.trim())
    .join('\n')
    .trim();
}

/**
 * Aceita o horário escrito como a pessoa digita: "9:5", "9h", "19h30", "0930".
 * Devolve sempre 'HH:MM'.
 */
export function normalizarHora(bruto: string): Hora | null {
  const texto = tirarInvisiveis(bruto).trim().toLowerCase().replace(/\s/g, '');
  if (!texto) return null;

  const padroes: RegExp[] = [
    /^(\d{1,2}):(\d{1,2})$/, // 9:5 · 19:30
    /^(\d{1,2})h(\d{1,2})$/, // 19h30
    /^(\d{1,2})h$/, // 19h
    /^(\d{1,2})$/, // 19
    /^(\d{2})(\d{2})$/, // 0930
  ];

  for (const p of padroes) {
    const m = p.exec(texto);
    if (!m) continue;
    const h = Number(m[1]);
    const min = m[2] === undefined ? 0 : Number(m[2]);
    if (h > 23 || min > 59) return null;
    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }
  return null;
}

/** Tag vira minúscula, sem `#` e sem espaço. */
export function normalizarTag(bruto: string): string {
  return normalizarTexto(bruto)
    .replace(/^#+/, '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .slice(0, LIMITES.tag);
}

// ──────────────────────────────────────────────────────────── validar ────

export function validarTitulo(bruto: string): Resultado<string> {
  const t = normalizarTexto(bruto);
  if (!t) return erro('Escreva um título.', 'titulo');
  if (t.length > LIMITES.titulo) {
    return erro(`O título ficou muito longo (máximo ${LIMITES.titulo} caracteres).`, 'titulo');
  }
  return ok(t);
}

export function validarTextoOpcional(
  bruto: string | undefined,
  limite: number,
  nomeDoCampo: string,
): Resultado<string | undefined> {
  if (bruto === undefined) return ok(undefined);
  const t = normalizarTextoLongo(bruto);
  if (!t) return ok(undefined);
  if (t.length > limite) return erro(`${nomeDoCampo} passou de ${limite} caracteres.`);
  return ok(t);
}

export function validarData(bruto: string | undefined): Resultado<Data | undefined> {
  if (bruto === undefined || bruto === '') return ok(undefined);
  if (!ehDataValida(bruto)) return erro('Essa data não existe.', 'data');
  return ok(bruto);
}

export function validarHora(bruto: string | undefined): Resultado<Hora | undefined> {
  if (bruto === undefined || bruto === '') return ok(undefined);
  const h = normalizarHora(bruto);
  if (!h || !ehHoraValida(h)) return erro('Esse horário não existe.', 'horario');
  return ok(h);
}

export function validarDuracao(bruto: number | string | undefined): Resultado<number | undefined> {
  if (bruto === undefined || bruto === '') return ok(undefined);
  const n = typeof bruto === 'number' ? bruto : Number(String(bruto).replace(',', '.'));
  if (!Number.isFinite(n)) return erro('A duração precisa ser um número de minutos.', 'duracao');
  const inteiro = Math.round(n);
  if (inteiro <= 0) return erro('A duração precisa ser maior que zero.', 'duracao');
  if (inteiro > LIMITES.duracaoMinutos) {
    return erro('Uma atividade não pode durar mais que um dia. Quebre em partes.', 'duracao');
  }
  return ok(inteiro);
}

/**
 * §26 do PDF: data válida, sem data futura, ano bissexto tratado, e a idade
 * calculada dinamicamente — nunca armazenada.
 */
export function validarDataNascimento(
  bruto: string | undefined,
  hoje: Data,
): Resultado<Data | undefined> {
  if (bruto === undefined || bruto === '') return ok(undefined);
  if (!ehDataValida(bruto)) return erro('Essa data não existe.', 'dataNascimento');
  if (ehDataFutura(bruto, hoje)) {
    return erro('A data de nascimento não pode estar no futuro.', 'dataNascimento');
  }
  // 130 anos é o limite superior praticado em registro civil
  const ano = Number(bruto.slice(0, 4));
  const anoHoje = Number(hoje.slice(0, 4));
  if (anoHoje - ano > 130) return erro('Confira o ano de nascimento.', 'dataNascimento');
  return ok(bruto);
}

export function validarNome(bruto: string): Resultado<string> {
  const n = normalizarTexto(bruto);
  if (!n) return erro('Como você quer ser chamada?', 'nome');
  if (n.length > LIMITES.nome) return erro('Esse nome é longo demais para caber na tela.', 'nome');
  return ok(n);
}

export function validarTags(brutas: string[]): Resultado<string[]> {
  const limpas = [...new Set(brutas.map(normalizarTag).filter(Boolean))];
  if (limpas.length > LIMITES.tagsPorItem) {
    return erro(`No máximo ${LIMITES.tagsPorItem} tags por item.`, 'tags');
  }
  return ok(limpas);
}

/** Guardas de tipo para valores vindos de fora (importação, formulário). */
export const ehImportancia = (v: unknown): v is Importancia =>
  typeof v === 'string' && (IMPORTANCIAS as readonly string[]).includes(v);
export const ehGravidade = (v: unknown): v is Gravidade =>
  typeof v === 'string' && (GRAVIDADES as readonly string[]).includes(v);
export const ehPrioridade = (v: unknown): v is Prioridade =>
  typeof v === 'string' && (PRIORIDADES as readonly string[]).includes(v);

// ──────────────────────────────────────────── o formulário de tarefa ────

export interface RascunhoTarefa {
  titulo: string;
  descricao?: string;
  data?: string;
  horario?: string;
  duracaoMin?: number | string;
  importancia?: string;
  gravidade?: string;
  prioridadeManual?: string;
  tags?: string[];
}

export interface TarefaValidada {
  titulo: string;
  descricao?: string;
  data?: Data;
  horario?: Hora;
  duracaoMin?: number;
  importancia?: Importancia;
  gravidade?: Gravidade;
  prioridadeManual?: Prioridade;
  tags: string[];
}

export type ResultadoFormulario<T> = Resultado<T> & { erros?: string[] };

/**
 * Valida o formulário inteiro e devolve TODOS os problemas de uma vez.
 *
 * Um erro por vez faz a pessoa corrigir, salvar, ver o próximo, corrigir de
 * novo. Em formulário de app pessoal isso é motivo para desistir.
 */
export function validarTarefa(r: RascunhoTarefa): ResultadoFormulario<TarefaValidada> {
  const problemas: string[] = [];
  const valor: Partial<TarefaValidada> = { tags: [] };

  const titulo = validarTitulo(r.titulo);
  if (!titulo.ok) problemas.push(titulo.erro);
  else valor.titulo = titulo.valor;

  const desc = validarTextoOpcional(r.descricao, LIMITES.descricao, 'A descrição');
  if (!desc.ok) problemas.push(desc.erro);
  else if (desc.valor !== undefined) valor.descricao = desc.valor;

  const data = validarData(r.data);
  if (!data.ok) problemas.push(data.erro);
  else if (data.valor !== undefined) valor.data = data.valor;

  const hora = validarHora(r.horario);
  if (!hora.ok) problemas.push(hora.erro);
  else if (hora.valor !== undefined) valor.horario = hora.valor;

  const dur = validarDuracao(r.duracaoMin);
  if (!dur.ok) problemas.push(dur.erro);
  else if (dur.valor !== undefined) valor.duracaoMin = dur.valor;

  if (r.importancia !== undefined && r.importancia !== '') {
    if (!ehImportancia(r.importancia)) problemas.push('Importância desconhecida.');
    else valor.importancia = r.importancia;
  }
  if (r.gravidade !== undefined && r.gravidade !== '') {
    if (!ehGravidade(r.gravidade)) problemas.push('Gravidade desconhecida.');
    else valor.gravidade = r.gravidade;
  }
  if (r.prioridadeManual !== undefined && r.prioridadeManual !== '') {
    if (!ehPrioridade(r.prioridadeManual)) problemas.push('Prioridade desconhecida.');
    else valor.prioridadeManual = r.prioridadeManual;
  }

  const tags = validarTags(r.tags ?? []);
  if (!tags.ok) problemas.push(tags.erro);
  else valor.tags = tags.valor;

  /*
   * Horário sem data não faz sentido: "às 19h" de que dia? A tela resolve
   * preenchendo o dia antes de mandar — mas se chegar aqui sem, é erro
   * explícito, e não um "hoje" adivinhado pelas costas da pessoa.
   */
  if (valor.horario && !valor.data) problemas.push('Escolha o dia antes do horário.');

  if (problemas.length > 0) return { ok: false, erro: problemas[0]!, erros: problemas };
  return { ok: true, valor: valor as TarefaValidada };
}

/** Validação de compromisso: aqui dia e horário são obrigatórios. */
export function validarEvento(r: RascunhoTarefa): ResultadoFormulario<TarefaValidada> {
  const base = validarTarefa(r);
  const problemas = base.erros ? [...base.erros] : [];

  if (!r.data) problemas.push('Um compromisso precisa de dia.');
  if (!r.horario) problemas.push('Um compromisso precisa de horário.');

  if (problemas.length > 0) return { ok: false, erro: problemas[0]!, erros: problemas };
  return base;
}

/** Verifica se um intervalo de silêncio é utilizável (pode cruzar a meia-noite). */
export function validarIntervalo(
  inicio: string,
  fim: string,
): Resultado<{ inicio: Hora; fim: Hora }> {
  const i = normalizarHora(inicio);
  const f = normalizarHora(fim);
  if (!i || !f) return erro('Horário inválido.');
  if (minutosDaHora(i) === minutosDaHora(f)) {
    return erro('O início e o fim não podem ser o mesmo horário.');
  }
  return ok({ inicio: i, fim: f });
}
