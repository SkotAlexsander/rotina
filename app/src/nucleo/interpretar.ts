/**
 * Interpretador de português — §32 do PDF mestre.
 *
 * Lê uma frase e devolve um RASCUNHO para a pessoa confirmar. Determinístico,
 * roda no aparelho, não chama ninguém. Ver [ADR-005].
 *
 * A regra que governa o arquivo inteiro:
 *
 *   **o que não foi entendido é declarado, nunca chutado.**
 *
 * O protótipo respondia "Entendi. Encontrei 3 atividades" para qualquer coisa,
 * inclusive para texto sem sentido. Era o defeito D3 da auditoria — e é o pior
 * tipo, porque não quebra: mente.
 *
 * ── A mecânica ────────────────────────────────────────────────────────────
 *
 * Casar padrão em português esbarra em acento: "amanhã" e "amanha" são a mesma
 * palavra para quem digita, e duas para uma regex. A saída é comparar sobre uma
 * cópia SEM acento e do MESMO comprimento da original — assim as posições
 * coincidem, e o que é reconhecido pode ser recortado do texto original, com
 * acento e maiúscula preservados.
 *
 * (A primeira versão tentava remover o trecho sem acento do texto com acento.
 * Não removia nada, e "Revisar Farmacologia amanhã" virava título inteiro.)
 */

import type { Data, Hora, Recorrencia } from './tipos';
import { diaDaSemana, diasNoMes, ehDataValida, partesDaData, somarDias } from './datas';

export interface Rascunho {
  /** o que sobrou da frase depois de tirar data, hora e repetição */
  titulo: string;
  tipo: 'tarefa' | 'compromisso';
  data?: Data;
  horario?: Hora;
  duracaoMin?: number;
  recorrencia?: Recorrencia;
  /** o que FOI entendido, em palavras, para a tela mostrar antes de confirmar */
  entendido: string[];
  /** o que NÃO foi — dito, nunca escondido */
  naoEntendido: string[];
}

interface Faixa {
  inicio: number;
  fim: number;
}

interface Achado<T> {
  valor: T;
  faixas: Faixa[];
  frase: string;
}

const doisDigitos = (n: number) => String(n).padStart(2, '0');

/**
 * Cópia sem acento e em minúscula, **com o mesmo comprimento** da original.
 *
 * Não usa `normalize('NFD')` sobre a string inteira de propósito: a
 * decomposição aumenta o comprimento (á vira dois caracteres) e desalinha as
 * posições. Aqui a decomposição é feita caractere a caractere, e só a letra
 * base é mantida — um caractere entra, um caractere sai.
 */
export function semAcentoMesmoTamanho(texto: string): string {
  let saida = '';
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charAt(i);
    const base = c.normalize('NFD').charAt(0) || c;
    saida += base;
  }
  return saida.toLowerCase();
}

const DIAS_DA_SEMANA: { nomes: string[]; indice: number }[] = [
  { nomes: ['domingos', 'domingo'], indice: 0 },
  { nomes: ['segunda-feira', 'segundas', 'segunda'], indice: 1 },
  { nomes: ['terca-feira', 'tercas', 'terca'], indice: 2 },
  { nomes: ['quarta-feira', 'quartas', 'quarta'], indice: 3 },
  { nomes: ['quinta-feira', 'quintas', 'quinta'], indice: 4 },
  { nomes: ['sexta-feira', 'sextas', 'sexta'], indice: 5 },
  { nomes: ['sabados', 'sabado'], indice: 6 },
];

const MESES = [
  'janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

/** Palavras que só existem para pedir — não fazem parte do título. */
const PREFIXOS_DESCARTAVEIS = [
  'me lembre de', 'me lembra de', 'me lembre', 'me lembra',
  'lembrar de', 'lembrar',
  'preciso de', 'preciso',
  'tenho que', 'tenho de', 'tenho',
  'quero', 'devo', 'vou',
  'anotar', 'agendar', 'marcar',
];

/** Indícios de que é compromisso, e não tarefa. */
const PALAVRAS_DE_COMPROMISSO = [
  'aula', 'reuniao', 'consulta', 'plantao', 'prova', 'exame', 'apresentacao',
  'seminario', 'palestra', 'consultorio', 'compromisso', 'encontro', 'visita',
];

const faixaDe = (m: RegExpExecArray): Faixa => ({ inicio: m.index, fim: m.index + m[0].length });

// ────────────────────────────────────────────────────────────── horário ────

const PERIODOS: { nomes: string[]; hora: string; rotulo: string }[] = [
  { nomes: ['de manha', 'pela manha', 'da manha', 'cedo'], hora: '09:00', rotulo: 'de manhã (09:00)' },
  { nomes: ['meio-dia', 'meio dia'], hora: '12:00', rotulo: 'meio-dia' },
  { nomes: ['a tarde', 'de tarde', 'pela tarde', 'da tarde'], hora: '14:00', rotulo: 'à tarde (14:00)' },
  { nomes: ['a noite', 'de noite', 'pela noite', 'da noite'], hora: '19:00', rotulo: 'à noite (19:00)' },
];

/*
 * Ordem importa: a mais específica primeiro. "às 19h" precisa consumir o "às"
 * junto — senão sobra um "às" solto no título, que foi o que aconteceu.
 */
const PADROES_DE_HORA: RegExp[] = [
  /\b(?:as)\s+(\d{1,2})\s*[:h]\s*(\d{1,2})\b/, // às 19h30 · às 19:30
  /\b(?:as)\s+(\d{1,2})\s*h\b/, // às 19h
  /\b(?:as)\s+(\d{1,2})\b(?!\s*[/\d])/, // às 19
  /\b(\d{1,2})\s*[:h]\s*(\d{2})\b/, // 19h30 · 19:30
  /\b(\d{1,2})\s*h\b/, // 19h
];

function acharHorario(plano: string): Achado<Hora> | null {
  for (const padrao of PADROES_DE_HORA) {
    const m = padrao.exec(plano);
    if (!m) continue;
    const h = Number(m[1]);
    const min = m[2] === undefined ? 0 : Number(m[2]);
    if (h > 23 || min > 59) continue;
    const hora: Hora = `${doisDigitos(h)}:${doisDigitos(min)}`;
    return { valor: hora, faixas: [faixaDe(m)], frase: `às ${hora}` };
  }

  for (const p of PERIODOS) {
    for (const nome of p.nomes) {
      const posicao = plano.indexOf(nome);
      if (posicao >= 0) {
        return {
          valor: p.hora as Hora,
          faixas: [{ inicio: posicao, fim: posicao + nome.length }],
          frase: p.rotulo,
        };
      }
    }
  }
  return null;
}

// ───────────────────────────────────────────────────────────────── data ────

function proximoDiaDaSemana(hoje: Data, alvo: number): Data {
  const atual = diaDaSemana(hoje);
  const avanco = ((alvo - atual + 7) % 7) || 7; // nunca hoje: "sexta" numa sexta é a próxima
  return somarDias(hoje, avanco);
}

function acharData(plano: string, hoje: Data): Achado<Data> | null {
  const relativos: { padrao: RegExp; dias: number; frase: string }[] = [
    { padrao: /\bdepois de amanha\b/, dias: 2, frase: 'depois de amanhã' },
    { padrao: /\bamanha\b/, dias: 1, frase: 'amanhã' },
    { padrao: /\bhoje\b/, dias: 0, frase: 'hoje' },
    { padrao: /\b(?:semana que vem|proxima semana)\b/, dias: 7, frase: 'na semana que vem' },
  ];
  for (const r of relativos) {
    const m = r.padrao.exec(plano);
    if (m) return { valor: somarDias(hoje, r.dias), faixas: [faixaDe(m)], frase: r.frase };
  }

  // 20/08 · 20/08/2026 · 20/08/26
  const barra = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(plano);
  if (barra) {
    const dia = Number(barra[1]);
    const mes = Number(barra[2]);
    const anoBruto = barra[3];
    const ano = anoBruto
      ? anoBruto.length === 2
        ? 2000 + Number(anoBruto)
        : Number(anoBruto)
      : Number(hoje.slice(0, 4));
    const candidata = `${ano}-${doisDigitos(mes)}-${doisDigitos(dia)}`;
    if (ehDataValida(candidata)) {
      const final =
        !anoBruto && candidata < hoje
          ? `${ano + 1}-${doisDigitos(mes)}-${doisDigitos(dia)}`
          : candidata;
      if (ehDataValida(final)) {
        return { valor: final as Data, faixas: [faixaDe(barra)], frase: `em ${dia}/${doisDigitos(mes)}` };
      }
    }
  }

  // dia 20 de agosto · 20 de agosto
  const porExtenso = /\b(?:dia\s+)?(\d{1,2})\s+de\s+([a-z]+)\b/.exec(plano);
  if (porExtenso) {
    const dia = Number(porExtenso[1]);
    const mes = MESES.indexOf(porExtenso[2] ?? '') + 1;
    if (mes > 0) {
      const ano = Number(hoje.slice(0, 4));
      const diaValido = Math.min(dia, diasNoMes(ano, mes));
      const candidata = `${ano}-${doisDigitos(mes)}-${doisDigitos(diaValido)}`;
      const final =
        candidata < hoje
          ? `${ano + 1}-${doisDigitos(mes)}-${doisDigitos(Math.min(dia, diasNoMes(ano + 1, mes)))}`
          : candidata;
      if (ehDataValida(final)) {
        return {
          valor: final as Data,
          faixas: [faixaDe(porExtenso)],
          frase: `em ${dia} de ${porExtenso[2]}`,
        };
      }
    }
  }

  // "dia 20" sozinho: o próximo dia 20 que existir
  const soDia = /\bdia\s+(\d{1,2})\b/.exec(plano);
  if (soDia) {
    const dia = Number(soDia[1]);
    const p = partesDaData(hoje)!;
    if (dia >= 1 && dia <= 31) {
      const desteMes = `${p.ano}-${doisDigitos(p.mes)}-${doisDigitos(dia)}`;
      let escolhida = desteMes;
      if (!ehDataValida(desteMes) || desteMes < hoje) {
        const proximoMes = p.mes === 12 ? 1 : p.mes + 1;
        const proximoAno = p.mes === 12 ? p.ano + 1 : p.ano;
        escolhida = `${proximoAno}-${doisDigitos(proximoMes)}-${doisDigitos(
          Math.min(dia, diasNoMes(proximoAno, proximoMes)),
        )}`;
      }
      if (ehDataValida(escolhida)) {
        return { valor: escolhida as Data, faixas: [faixaDe(soDia)], frase: `no dia ${dia}` };
      }
    }
  }

  // dia da semana: "quinta", "na segunda", "próxima sexta"
  for (const d of DIAS_DA_SEMANA) {
    for (const nome of d.nomes) {
      const m = new RegExp(`\\b(?:proxim[ao]\\s+|na\\s+|no\\s+)?${nome}\\b`).exec(plano);
      if (m) {
        return {
          valor: proximoDiaDaSemana(hoje, d.indice),
          faixas: [faixaDe(m)],
          frase: `na ${d.nomes[d.nomes.length - 1]}`,
        };
      }
    }
  }

  return null;
}

// ───────────────────────────────────────────────────────── recorrência ────

function acharRecorrencia(plano: string): Achado<Recorrencia> | null {
  const diarios: { padrao: RegExp; frase: string }[] = [
    { padrao: /\btodos os dias\b/, frase: 'todo dia' },
    { padrao: /\btodo dia\b/, frase: 'todo dia' },
    { padrao: /\bdiariamente\b/, frase: 'todo dia' },
  ];
  for (const d of diarios) {
    const m = d.padrao.exec(plano);
    if (m) {
      return { valor: { tipo: 'diaria', intervalo: 1 }, faixas: [faixaDe(m)], frase: d.frase };
    }
  }

  const marcador = /\btod[ao]s?\b/.exec(plano);
  if (!marcador) return null;

  // "toda segunda, quarta e sexta": junta todos os dias citados
  const faixas: Faixa[] = [faixaDe(marcador)];
  const indices: number[] = [];
  for (const d of DIAS_DA_SEMANA) {
    for (const nome of d.nomes) {
      const m = new RegExp(`\\b${nome}\\b`).exec(plano);
      if (m) {
        if (!indices.includes(d.indice)) {
          indices.push(d.indice);
          faixas.push(faixaDe(m));
        }
        break;
      }
    }
  }

  if (indices.length > 0) {
    const ordenados = [...indices].sort((a, b) => a - b);
    return {
      valor: { tipo: 'dias_semana', intervalo: 1, diasSemana: ordenados },
      faixas,
      frase: `toda ${ordenados.map((i) => DIAS_DA_SEMANA[i]!.nomes.at(-1)).join(', ')}`,
    };
  }

  const semanal = /\btoda semana\b/.exec(plano);
  if (semanal) {
    return { valor: { tipo: 'semanal', intervalo: 1 }, faixas: [faixaDe(semanal)], frase: 'toda semana' };
  }
  const mensal = /\btodo mes\b/.exec(plano);
  if (mensal) {
    return { valor: { tipo: 'mensal', intervalo: 1 }, faixas: [faixaDe(mensal)], frase: 'todo mês' };
  }
  return null;
}

// ─────────────────────────────────────────────────────────────── duração ────

function acharDuracao(plano: string): Achado<number> | null {
  const horas = /\b(?:por|durante|leva)\s+(\d{1,2})(?:[.,](\d))?\s*(?:h|hora|horas)\b/.exec(plano);
  if (horas) {
    const inteiro = Number(horas[1]);
    const decimo = horas[2] ? Number(horas[2]) : 0;
    const minutos = Math.round(inteiro * 60 + decimo * 6);
    return { valor: minutos, faixas: [faixaDe(horas)], frase: `${minutos} minutos` };
  }
  const minutos = /\b(?:por|durante|leva)\s+(\d{1,3})\s*(?:min|minuto|minutos)\b/.exec(plano);
  if (minutos) {
    const m = Number(minutos[1]);
    return { valor: m, faixas: [faixaDe(minutos)], frase: `${m} minutos` };
  }
  return null;
}

// ───────────────────────────────────────────────────────── o interpretador ────

/** Recorta as faixas reconhecidas do texto ORIGINAL, com acento e caixa. */
function recortar(original: string, faixas: Faixa[]): string {
  if (faixas.length === 0) return original;
  const ordenadas = [...faixas].sort((a, b) => a.inicio - b.inicio);
  let saida = '';
  let cursor = 0;
  for (const f of ordenadas) {
    if (f.inicio > cursor) saida += original.slice(cursor, f.inicio);
    if (f.fim > cursor) cursor = f.fim;
  }
  saida += original.slice(cursor);
  return saida;
}

function tirarPrefixo(texto: string): string {
  const plano = semAcentoMesmoTamanho(texto);
  for (const prefixo of PREFIXOS_DESCARTAVEIS) {
    if (plano.startsWith(`${prefixo} `) || plano === prefixo) {
      return texto.slice(prefixo.length).replace(/^\s+/, '');
    }
  }
  return texto;
}

/*
 * Sobra de recorte.
 *
 * Recortar "toda segunda, quarta e sexta" deixa a pontuação e a conjunção que
 * ligavam os dias: "academia , e". Um passe só não resolve — cada remoção
 * revela a próxima —, então o laço roda até parar de mudar.
 */
function limparSobras(texto: string): string {
  let limpo = texto.replace(/\s+/g, ' ').replace(/\s*,\s*(?=[,;])/g, '').trim();
  let anterior: string;
  do {
    anterior = limpo;
    limpo = limpo
      .replace(/[\s,;.\-]+$/, '')
      .replace(/\s+\be\b$/i, '')
      // preposição órfã que ficou onde o trecho foi recortado
      .replace(/\s+\b(?:as|às|a|ao|aos|na|no|em|de|da|do|pra|para)\b$/i, '')
      .trim();
  } while (limpo !== anterior);
  return limpo.replace(/^[\s,;.\-]+/, '');
}

function arrumarTitulo(bruto: string): string {
  const limpo = limparSobras(bruto);
  const semPrefixo = limparSobras(tirarPrefixo(limpo));
  return semPrefixo ? semPrefixo.charAt(0).toUpperCase() + semPrefixo.slice(1) : semPrefixo;
}

/**
 * Interpreta UMA frase. Devolve sempre um rascunho — mesmo quando não entende
 * nada, e nesse caso a frase inteira vira o título, com a falta declarada.
 */
export function interpretarFrase(frase: string, hoje: Data): Rascunho | null {
  const original = frase.trim();
  if (!original) return null;

  const plano = semAcentoMesmoTamanho(original);
  const faixas: Faixa[] = [];
  const entendido: string[] = [];
  const naoEntendido: string[] = [];

  const recorrencia = acharRecorrencia(plano);
  if (recorrencia) {
    faixas.push(...recorrencia.faixas);
    entendido.push(`repete ${recorrencia.frase}`);
  }

  /*
   * Com repetição, o dia da semana JÁ foi consumido por ela. Procurar data de
   * novo transformaria "toda segunda" em "na próxima segunda", e a tarefa
   * deixaria de repetir.
   */
  const data = recorrencia ? null : acharData(plano, hoje);
  if (data) {
    faixas.push(...data.faixas);
    entendido.push(data.frase);
  }

  const horario = acharHorario(plano);
  if (horario) {
    faixas.push(...horario.faixas);
    entendido.push(horario.frase);
  }

  const duracao = acharDuracao(plano);
  if (duracao) {
    faixas.push(...duracao.faixas);
    entendido.push(`dura ${duracao.frase}`);
  }

  const titulo = arrumarTitulo(recortar(original, faixas));
  if (!titulo) return null;

  if (!data && !recorrencia) naoEntendido.push('não identifiquei o dia');
  if (!horario) naoEntendido.push('não identifiquei o horário');

  const ehCompromisso =
    horario !== null && PALAVRAS_DE_COMPROMISSO.some((p) => plano.includes(p));

  return {
    titulo,
    tipo: ehCompromisso ? 'compromisso' : 'tarefa',
    ...(data ? { data: data.valor } : {}),
    ...(horario ? { horario: horario.valor } : {}),
    ...(duracao ? { duracaoMin: duracao.valor } : {}),
    ...(recorrencia ? { recorrencia: recorrencia.valor } : {}),
    entendido,
    naoEntendido,
  };
}

/**
 * Quebra o texto em atividades e interpreta cada uma.
 *
 * A quebra é conservadora: ponto, ponto-e-vírgula, quebra de linha, e " e " só
 * quando o que vem depois é claramente outro pedido. Quebrar demais transforma
 * "estudar e revisar anatomia" em duas tarefas pela metade — pior que juntar.
 */
export function interpretar(texto: string, hoje: Data): Rascunho[] {
  const partes = texto
    .split(/[\n;.]+|\s+e\s+(?=(?:preciso|tenho|quero|devo|vou|lembrar|marcar|agendar)\b)/i)
    .map((p) => p.trim())
    .filter((p) => p.length > 1);

  const rascunhos: Rascunho[] = [];
  for (const parte of partes) {
    const r = interpretarFrase(parte, hoje);
    if (r) rascunhos.push(r);
  }
  return rascunhos;
}

/** A frase-resumo que a tela mostra antes de confirmar. Sem exagero. */
export function resumirRascunho(r: Rascunho): string {
  if (r.entendido.length === 0) return 'Só o título — o resto você completa.';
  return r.entendido.join(', ');
}
