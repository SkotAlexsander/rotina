/**
 * TODA conversão de data do projeto mora aqui. Nenhum outro módulo constrói
 * `Date` a partir de texto.
 *
 * A regra que evita o bug clássico (ADR-004):
 *
 *   new Date('2026-08-14')       → meia-noite em UTC → 13/08 às 21h em Brasília
 *   new Date(2026, 7, 14)        → meia-noite local  → 14/08, correto
 *
 * Uma prova marcada pra 14/08 vira 13/08 na tela de quem está a oeste de
 * Greenwich. Não dá erro, não aparece em teste rodado em UTC, e some do "hoje"
 * da pessoa. Por isso: data civil é TEXTO, e vira `Date` só por partes.
 */

import type { Data, Hora, Instante, HorarioSilencio, TipoNotificacao } from './tipos';

const RE_DATA = /^(\d{4})-(\d{2})-(\d{2})$/;
const RE_HORA = /^(\d{2}):(\d{2})$/;

const doisDigitos = (n: number) => String(n).padStart(2, '0');

// ───────────────────────────────────────────────────────── data civil ────

/** Quebra 'AAAA-MM-DD' em números. Devolve null se o texto não for uma data real. */
export function partesDaData(data: string): { ano: number; mes: number; dia: number } | null {
  const m = RE_DATA.exec(data);
  if (!m) return null;
  const ano = Number(m[1]);
  const mes = Number(m[2]);
  const dia = Number(m[3]);
  if (mes < 1 || mes > 12) return null;
  if (dia < 1 || dia > diasNoMes(ano, mes)) return null;
  return { ano, mes, dia };
}

export function ehDataValida(data: string): data is Data {
  return partesDaData(data) !== null;
}

/** Quantos dias tem o mês. Trata ano bissexto pela própria aritmética do Date. */
export function diasNoMes(ano: number, mes: number): number {
  // dia 0 do mês seguinte é o último dia deste mês
  return new Date(ano, mes, 0).getDate();
}

export function ehBissexto(ano: number): boolean {
  return diasNoMes(ano, 2) === 29;
}

/** `Date` local a partir de 'AAAA-MM-DD'. Meia-noite no fuso do aparelho. */
export function deData(data: Data): Date {
  const p = partesDaData(data);
  if (!p) throw new RangeError(`Data inválida: ${JSON.stringify(data)}`);
  return new Date(p.ano, p.mes - 1, p.dia);
}

/** 'AAAA-MM-DD' a partir de um `Date`, lendo os campos LOCAIS — nunca UTC. */
export function paraData(d: Date): Data {
  return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;
}

/** A data de hoje, no fuso do aparelho. Recebe o instante — não lê o relógio. */
export function hoje(agora: Date): Data {
  return paraData(agora);
}

export function somarDias(data: Data, dias: number): Data {
  const d = deData(data);
  d.setDate(d.getDate() + dias);
  return paraData(d);
}

export function somarMeses(data: Data, meses: number): Data {
  const p = partesDaData(data);
  if (!p) throw new RangeError(`Data inválida: ${data}`);
  const alvoMesAbsoluto = p.ano * 12 + (p.mes - 1) + meses;
  const ano = Math.floor(alvoMesAbsoluto / 12);
  const mes = (alvoMesAbsoluto % 12) + 1;
  // 31 de janeiro + 1 mês não é 3 de março: prende no último dia do mês curto.
  const dia = Math.min(p.dia, diasNoMes(ano, mes));
  return `${ano}-${doisDigitos(mes)}-${doisDigitos(dia)}`;
}

/** Dias de `de` até `ate`. Positivo = `ate` está no futuro. */
export function diasEntre(de: Data, ate: Data): number {
  const a = deData(de);
  const b = deData(ate);
  // normaliza pelo meio-dia: imune a horário de verão, que move a meia-noite
  a.setHours(12, 0, 0, 0);
  b.setHours(12, 0, 0, 0);
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

/** 0 = domingo … 6 = sábado. */
export function diaDaSemana(data: Data): number {
  return deData(data).getDay();
}

export function inicioDaSemana(data: Data, primeiroDia: 0 | 1 = 1): Data {
  const dow = diaDaSemana(data);
  const recuo = (dow - primeiroDia + 7) % 7;
  return somarDias(data, -recuo);
}

export function fimDaSemana(data: Data, primeiroDia: 0 | 1 = 1): Data {
  return somarDias(inicioDaSemana(data, primeiroDia), 6);
}

export function inicioDoMes(data: Data): Data {
  const p = partesDaData(data);
  if (!p) throw new RangeError(`Data inválida: ${data}`);
  return `${p.ano}-${doisDigitos(p.mes)}-01`;
}

export function fimDoMes(data: Data): Data {
  const p = partesDaData(data);
  if (!p) throw new RangeError(`Data inválida: ${data}`);
  return `${p.ano}-${doisDigitos(p.mes)}-${doisDigitos(diasNoMes(p.ano, p.mes))}`;
}

/**
 * A grade do calendário mensal: sempre semanas inteiras, com os dias vizinhos
 * que completam a primeira e a última linha. Devolve 35 ou 42 datas.
 */
export function gradeDoMes(data: Data, primeiroDia: 0 | 1 = 1): Data[] {
  const primeiro = inicioDoMes(data);
  const ultimo = fimDoMes(data);
  const comeco = inicioDaSemana(primeiro, primeiroDia);
  const fim = somarDias(inicioDaSemana(ultimo, primeiroDia), 6);
  const total = diasEntre(comeco, fim) + 1;
  return Array.from({ length: total }, (_, i) => somarDias(comeco, i));
}

/** Sequência de datas de `de` até `ate`, inclusive nas duas pontas. */
export function intervaloDeDatas(de: Data, ate: Data): Data[] {
  const n = diasEntre(de, ate);
  if (n < 0) return [];
  return Array.from({ length: n + 1 }, (_, i) => somarDias(de, i));
}

// ────────────────────────────────────────────────────────────── horário ────

export function ehHoraValida(hora: string): hora is Hora {
  const m = RE_HORA.exec(hora);
  if (!m) return false;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h >= 0 && h <= 23 && min >= 0 && min <= 59;
}

/** 'HH:MM' → minutos desde a meia-noite. */
export function minutosDaHora(hora: Hora): number {
  const m = RE_HORA.exec(hora);
  if (!m) throw new RangeError(`Hora inválida: ${JSON.stringify(hora)}`);
  return Number(m[1]) * 60 + Number(m[2]);
}

/** Minutos desde a meia-noite → 'HH:MM'. Dá a volta em 24h. */
export function horaDeMinutos(minutos: number): Hora {
  const m = ((Math.round(minutos) % 1440) + 1440) % 1440;
  return `${doisDigitos(Math.floor(m / 60))}:${doisDigitos(m % 60)}`;
}

export function paraHora(d: Date): Hora {
  return `${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`;
}

/**
 * Soma minutos a um horário, dizendo quantos dias virou.
 * Uma reunião das 23:30 que dura 60 min termina às 00:30 do dia seguinte.
 */
export function somarMinutos(hora: Hora, minutos: number): { hora: Hora; diasAdiante: number } {
  const total = minutosDaHora(hora) + minutos;
  return { hora: horaDeMinutos(total), diasAdiante: Math.floor(total / 1440) };
}

// ────────────────────────────────────────────────────────────── instante ────

/** `Date` local a partir de data + hora. Sem hora, meia-noite. */
export function instanteDe(data: Data, hora?: Hora | null): Date {
  const d = deData(data);
  if (hora) {
    const min = minutosDaHora(hora);
    d.setHours(Math.floor(min / 60), min % 60, 0, 0);
  }
  return d;
}

/** ISO completo com fuso — para carimbar quando algo aconteceu. */
export function paraInstante(d: Date): Instante {
  return d.toISOString();
}

export function deInstante(iso: Instante): Date {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) throw new RangeError(`Instante inválido: ${iso}`);
  return d;
}

/** A data civil (local) de um instante ISO. */
export function dataDoInstante(iso: Instante): Data {
  return paraData(deInstante(iso));
}

// ───────────────────────────────────────────────── horário de silêncio ────

/**
 * O intervalo pode dar a volta na meia-noite: 22:00 → 07:00 é o caso normal,
 * e comparar como faixa simples (inicio <= h < fim) reprova a noite inteira.
 *
 * O dia da semana considerado é o do INÍCIO do silêncio: uma janela que começa
 * na sexta às 22:00 continua valendo às 02:00 de sábado.
 */
export function dentroDoSilencio(
  agora: Date,
  silencio: HorarioSilencio,
  tipo?: TipoNotificacao,
): boolean {
  if (!silencio.ativo) return false;
  if (tipo && silencio.excecoes.includes(tipo)) return false;

  const inicio = minutosDaHora(silencio.inicio);
  const fim = minutosDaHora(silencio.fim);
  const agoraMin = agora.getHours() * 60 + agora.getMinutes();
  const dow = agora.getDay();

  const daVolta = inicio > fim;
  const dentro = daVolta
    ? agoraMin >= inicio || agoraMin < fim
    : agoraMin >= inicio && agoraMin < fim;

  if (!dentro) return false;
  if (silencio.diasSemana.length === 0) return true;

  // se deu a volta e estamos na parte da madrugada, o dia que conta é o anterior
  const diaDoInicio = daVolta && agoraMin < fim ? (dow + 6) % 7 : dow;
  return silencio.diasSemana.includes(diaDoInicio);
}

// ───────────────────────────────────────────────── aniversário e idade ────

/** Idade em anos completos. Calculada, nunca armazenada (§26 do PDF). */
export function calcularIdade(nascimento: Data, emQueDia: Data): number | null {
  const n = partesDaData(nascimento);
  const h = partesDaData(emQueDia);
  if (!n || !h) return null;
  let idade = h.ano - n.ano;
  if (h.mes < n.mes || (h.mes === n.mes && h.dia < n.dia)) idade--;
  return idade < 0 ? null : idade;
}

export function ehDataFutura(data: Data, hoje: Data): boolean {
  return diasEntre(hoje, data) > 0;
}

/**
 * Quantos dias faltam para o próximo aniversário de uma data anual.
 * 0 = é hoje. Nunca devolve negativo: se já passou, aponta o do ano que vem.
 *
 * 29 de fevereiro em ano comum cai em 28/02 — o mesmo critério que o Brasil
 * usa para a maioridade civil, e o único que faz a data existir todo ano.
 */
export function diasAteAniversario(dataAnual: Data, hoje: Data): number | null {
  const alvo = partesDaData(dataAnual);
  const h = partesDaData(hoje);
  if (!alvo || !h) return null;

  const nesteAno = (ano: number): Data => {
    const dia = Math.min(alvo.dia, diasNoMes(ano, alvo.mes));
    return `${ano}-${doisDigitos(alvo.mes)}-${doisDigitos(dia)}`;
  };

  const dias = diasEntre(hoje, nesteAno(h.ano));
  return dias >= 0 ? dias : diasEntre(hoje, nesteAno(h.ano + 1));
}

// ───────────────────────────────────────────────────────── formatação ────

const LOCAL = 'pt-BR';
const cacheFmt = new Map<string, Intl.DateTimeFormat>();

function fmt(opcoes: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const chave = JSON.stringify(opcoes);
  let f = cacheFmt.get(chave);
  if (!f) {
    f = new Intl.DateTimeFormat(LOCAL, opcoes);
    cacheFmt.set(chave, f);
  }
  return f;
}

export function capitalizar(texto: string): string {
  return texto ? texto.charAt(0).toUpperCase() + texto.slice(1) : texto;
}

/** "quinta-feira, 14 de agosto" */
export function formatarDataLonga(data: Data): string {
  return fmt({ weekday: 'long', day: 'numeric', month: 'long' }).format(deData(data));
}

/** "14 de agosto de 2026" */
export function formatarDataCompleta(data: Data): string {
  return fmt({ day: 'numeric', month: 'long', year: 'numeric' }).format(deData(data));
}

/** "14/08" */
export function formatarDataCurta(data: Data): string {
  return fmt({ day: '2-digit', month: '2-digit' }).format(deData(data));
}

/** "agosto de 2026" */
export function formatarMesAno(data: Data): string {
  return fmt({ month: 'long', year: 'numeric' }).format(deData(data));
}

/** A inicial do dia da semana, para a faixa do calendário: D S T Q Q S S */
export function inicialDiaSemana(dow: number): string {
  const iniciais = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
  return iniciais[((dow % 7) + 7) % 7] ?? '';
}

/**
 * Como uma pessoa fala da data: "hoje", "amanhã", "ontem", "quinta-feira"
 * (dentro da semana) ou "14 de agosto".
 */
export function dataEmPalavras(data: Data, hoje: Data): string {
  const dias = diasEntre(hoje, data);
  if (dias === 0) return 'hoje';
  if (dias === 1) return 'amanhã';
  if (dias === -1) return 'ontem';
  if (dias > 1 && dias <= 6) return fmt({ weekday: 'long' }).format(deData(data));
  if (dias < -1 && dias >= -6) return `há ${Math.abs(dias)} dias`;
  return fmt({ day: 'numeric', month: 'long' }).format(deData(data));
}

/** "2 h", "45 min", "1 h 30 min" */
export function duracaoEmPalavras(minutos: number): string {
  if (minutos < 60) return `${minutos} min`;
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
