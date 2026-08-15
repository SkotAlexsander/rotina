/**
 * Repetição — §21 do PDF: diário, semanal, mensal, dias específicos.
 *
 * A escolha de modelagem: a repetição NÃO gera mil linhas no banco. Guarda-se a
 * regra, e as ocorrências são calculadas para a janela que a tela precisa
 * mostrar. Gerar tudo de antemão significa decidir hoje até quando repetir, e
 * refazer o banco toda vez que a regra mudar.
 */

import type { Data, Recorrencia } from './tipos';
import { diaDaSemana, diasEntre, diasNoMes, partesDaData, somarDias, somarMeses } from './datas';

const doisDigitos = (n: number) => String(n).padStart(2, '0');

/** A regra faz sentido? Regra inválida repetiria para sempre, ou nunca. */
export function recorrenciaValida(r: Recorrencia): boolean {
  if (!Number.isInteger(r.intervalo) || r.intervalo < 1) return false;
  if (r.tipo === 'dias_semana') {
    if (!r.diasSemana || r.diasSemana.length === 0) return false;
    if (r.diasSemana.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) return false;
  }
  if (r.tipo === 'mensal' && r.diaDoMes !== undefined) {
    if (!Number.isInteger(r.diaDoMes) || r.diaDoMes < 1 || r.diaDoMes > 31) return false;
  }
  if (r.vezes !== undefined && (!Number.isInteger(r.vezes) || r.vezes < 1)) return false;
  return true;
}

/** Aquela data cai na regra, contada a partir da data de origem? */
export function ocorreNaData(origem: Data, r: Recorrencia, alvo: Data): boolean {
  if (!recorrenciaValida(r)) return false;
  const distancia = diasEntre(origem, alvo);
  if (distancia < 0) return false;
  if (r.ate && diasEntre(alvo, r.ate) < 0) return false;

  switch (r.tipo) {
    case 'diaria':
    case 'personalizada':
      return distancia % r.intervalo === 0;

    case 'semanal':
      return distancia % (7 * r.intervalo) === 0;

    case 'dias_semana': {
      if (!r.diasSemana?.includes(diaDaSemana(alvo))) return false;
      if (r.intervalo === 1) return true;
      // "a cada N semanas, nestes dias": conta as semanas cheias desde a origem
      const semanas = Math.floor(diasEntre(inicioSemanaSimples(origem), inicioSemanaSimples(alvo)) / 7);
      return semanas % r.intervalo === 0;
    }

    case 'mensal': {
      const o = partesDaData(origem);
      const a = partesDaData(alvo);
      if (!o || !a) return false;
      const mesesDeDistancia = (a.ano - o.ano) * 12 + (a.mes - o.mes);
      if (mesesDeDistancia < 0 || mesesDeDistancia % r.intervalo !== 0) return false;
      const diaAlvo = r.diaDoMes ?? o.dia;
      // dia 31 em mês curto cai no último dia — a data existe todo mês
      return a.dia === Math.min(diaAlvo, diasNoMes(a.ano, a.mes));
    }

    default:
      return false;
  }
}

/** Semana começando no domingo — só para contar distância entre semanas. */
function inicioSemanaSimples(data: Data): Data {
  return somarDias(data, -diaDaSemana(data));
}

/**
 * As ocorrências dentro de uma janela. Limitada por `maximo` para que uma regra
 * diária num intervalo de dez anos não trave a tela.
 */
export function ocorrenciasEntre(
  origem: Data,
  r: Recorrencia,
  de: Data,
  ate: Data,
  maximo = 400,
): Data[] {
  if (!recorrenciaValida(r)) return [];
  const encontradas: Data[] = [];

  // se a regra tem limite de vezes, ele conta desde a origem — não desde `de`
  let contagemTotal = 0;
  const inicioVarredura = diasEntre(origem, de) > 0 ? origem : de;
  const dias = diasEntre(inicioVarredura, ate);
  if (dias < 0) return [];

  // varre por mês quando for mensal: pular de dia em dia por anos é desperdício
  if (r.tipo === 'mensal') {
    const o = partesDaData(origem);
    if (!o) return [];
    for (let i = 0; i < 1200; i++) {
      const candidatoMes = somarMeses(origem, i * r.intervalo);
      const p = partesDaData(candidatoMes);
      if (!p) break;
      const dia = Math.min(r.diaDoMes ?? o.dia, diasNoMes(p.ano, p.mes));
      const dataOcorrencia: Data = `${p.ano}-${doisDigitos(p.mes)}-${doisDigitos(dia)}`;
      if (diasEntre(dataOcorrencia, ate) < 0) break;
      if (r.ate && diasEntre(dataOcorrencia, r.ate) < 0) break;
      contagemTotal++;
      if (r.vezes && contagemTotal > r.vezes) break;
      if (diasEntre(de, dataOcorrencia) >= 0) encontradas.push(dataOcorrencia);
      if (encontradas.length >= maximo) break;
    }
    return encontradas;
  }

  for (let i = 0; i <= dias; i++) {
    const candidato = somarDias(inicioVarredura, i);
    if (!ocorreNaData(origem, r, candidato)) continue;
    contagemTotal = contarAte(origem, r, candidato);
    if (r.vezes && contagemTotal > r.vezes) break;
    if (diasEntre(de, candidato) >= 0) encontradas.push(candidato);
    if (encontradas.length >= maximo) break;
  }
  return encontradas;
}

/** Qual é a n-ésima ocorrência, contando a origem como a primeira. */
function contarAte(origem: Data, r: Recorrencia, alvo: Data): number {
  const distancia = diasEntre(origem, alvo);
  switch (r.tipo) {
    case 'diaria':
    case 'personalizada':
      return Math.floor(distancia / r.intervalo) + 1;
    case 'semanal':
      return Math.floor(distancia / (7 * r.intervalo)) + 1;
    case 'dias_semana': {
      // contagem exata: varre. São poucos itens porque a janela é limitada.
      let n = 0;
      for (let i = 0; i <= distancia; i++) {
        if (ocorreNaData(origem, { ...r, vezes: undefined }, somarDias(origem, i))) n++;
      }
      return n;
    }
    default:
      return 1;
  }
}

/** A próxima ocorrência depois de uma data (exclusive). Null se acabou. */
export function proximaOcorrencia(origem: Data, r: Recorrencia, depoisDe: Data): Data | null {
  const limite = r.ate ?? somarDias(depoisDe, 366 * 2);
  const lista = ocorrenciasEntre(origem, r, somarDias(depoisDe, 1), limite, 1);
  return lista[0] ?? null;
}

/** Como se descreve a regra em português, para a tela mostrar. */
export function recorrenciaEmPalavras(r: Recorrencia): string {
  if (!recorrenciaValida(r)) return 'repetição inválida';
  const nomes = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  let base: string;

  switch (r.tipo) {
    case 'diaria':
    case 'personalizada':
      base = r.intervalo === 1 ? 'todo dia' : `a cada ${r.intervalo} dias`;
      break;
    case 'semanal':
      base = r.intervalo === 1 ? 'toda semana' : `a cada ${r.intervalo} semanas`;
      break;
    case 'dias_semana': {
      const dias = [...(r.diasSemana ?? [])].sort((a, b) => a - b).map((d) => nomes[d]);
      const lista = dias.length === 1
        ? dias[0]
        : `${dias.slice(0, -1).join(', ')} e ${dias[dias.length - 1]}`;
      base = r.intervalo === 1 ? `toda ${lista}` : `a cada ${r.intervalo} semanas, ${lista}`;
      break;
    }
    case 'mensal':
      base = r.intervalo === 1 ? 'todo mês' : `a cada ${r.intervalo} meses`;
      if (r.diaDoMes) base += `, no dia ${r.diaDoMes}`;
      break;
    default:
      base = 'repete';
  }

  if (r.vezes) base += `, ${r.vezes} vezes`;
  return base;
}
