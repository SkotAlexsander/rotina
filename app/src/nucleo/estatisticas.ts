/**
 * Estatísticas e progresso — §24 e §27 do prompt 04, §38 do PDF.
 *
 * Aqui mora a correção do defeito D4 da auditoria: o protótipo mostrava 72% de
 * progresso com 2 de 6 tarefas concluídas, porque o número era uma constante
 * com ±8 por clique. **Todo número deste arquivo é derivado dos dados.**
 *
 * Duas regras que o §27 do prompt 04 impõe e que valem para tudo aqui:
 *
 *   "Evitar métricas sem propósito. Cada métrica deve responder uma pergunta útil."
 *   "Não transformar produtividade em pressão. O progresso deve ser informativo."
 *
 * Delas sai a regra da média: **média só sobre dia registrado.** Contar dia sem
 * nenhum registro como "zero tarefas" transforma férias em queda de desempenho.
 */

import type { Data, EstadoDominio, Projeto, Tarefa } from './tipos';
import {
  dataDoInstante,
  diasEntre,
  fimDoMes,
  inicioDaSemana,
  inicioDoMes,
  intervaloDeDatas,
  somarDias,
} from './datas';
import { calcularPrioridade } from './prioridade';
import { tarefasAtrasadas } from './agenda';

// ─────────────────────────────────────────────────────────── progresso ────

export interface ProgressoDoDia {
  total: number;
  concluidas: number;
  /** 0 a 100. `null` quando não há tarefa nenhuma — não é 0%, é "não se aplica". */
  percentual: number | null;
  atrasadas: number;
  compromissos: number;
}

/**
 * O progresso do dia, calculado das tarefas.
 *
 * Devolve `null` quando o dia está vazio, em vez de 0%. São coisas diferentes:
 * "não fiz nada de 8 tarefas" e "não tinha nada para fazer" não podem aparecer
 * na tela com a mesma cara.
 */
export function progressoDoDia(estado: EstadoDominio, data: Data): ProgressoDoDia {
  const doDia = estado.tarefas.filter((t) => t.data === data && t.status !== 'arquivada');
  const concluidas = doDia.filter((t) => t.status === 'concluida').length;
  return {
    total: doDia.length,
    concluidas,
    percentual: doDia.length === 0 ? null : Math.round((concluidas / doDia.length) * 100),
    atrasadas: tarefasAtrasadas(estado.tarefas, data).length,
    compromissos: estado.eventos.filter((e) => e.data === data).length,
  };
}

/**
 * O progresso de um projeto. `null` quando o projeto não tem tarefa —
 * é a correção do defeito D9, que mostrava `NaN%`.
 */
export function progressoDoProjeto(
  estado: EstadoDominio,
  projetoId: string,
): { total: number; concluidas: number; percentual: number | null } {
  const doProjeto = estado.tarefas.filter(
    (t) => t.projetoId === projetoId && t.status !== 'arquivada',
  );
  const concluidas = doProjeto.filter((t) => t.status === 'concluida').length;
  return {
    total: doProjeto.length,
    concluidas,
    percentual: doProjeto.length === 0 ? null : Math.round((concluidas / doProjeto.length) * 100),
  };
}

/** Projetos em risco: prazo perto e muita coisa aberta (§16 do PDF). */
export function projetosEmRisco(
  estado: EstadoDominio,
  hoje: Data,
): { projeto: Projeto; diasRestantes: number; pendentes: number; aviso: string }[] {
  return estado.projetos
    .filter((p) => p.status === 'ativo' && p.prazo)
    .map((p) => {
      const diasRestantes = diasEntre(hoje, p.prazo!);
      const pendentes = estado.tarefas.filter(
        (t) => t.projetoId === p.id && t.status !== 'concluida' && t.status !== 'arquivada',
      ).length;
      return { projeto: p, diasRestantes, pendentes };
    })
    .filter(({ diasRestantes, pendentes }) => pendentes > 0 && diasRestantes <= 7)
    .map((r) => ({
      ...r,
      aviso:
        r.diasRestantes < 0
          ? `Passou do prazo e ainda ${r.pendentes === 1 ? 'há 1 tarefa aberta' : `há ${r.pendentes} tarefas abertas`}.`
          : `Vence ${r.diasRestantes === 0 ? 'hoje' : r.diasRestantes === 1 ? 'amanhã' : `em ${r.diasRestantes} dias`} e ainda ${r.pendentes === 1 ? 'há 1 tarefa aberta' : `há ${r.pendentes} tarefas abertas`}.`,
    }));
}

// ───────────────────────────────────────────────────────────── resumos ────

export interface ResumoPeriodo {
  de: Data;
  ate: Data;
  concluidas: number;
  criadas: number;
  adiadas: number;
  aindaAbertas: number;
  compromissos: number;
  minutosEmFoco: number;
  sessoesDeFoco: number;
  /** dias em que houve QUALQUER registro — a base honesta da média */
  diasComRegistro: number;
  /** concluídas ÷ dias com registro. `null` sem base. */
  mediaPorDiaAtivo: number | null;
  /** conclusões por dia, para o gráfico. Só dias do período. */
  porDia: { data: Data; concluidas: number }[];
  projetosMovimentados: number;
}

function tarefasConcluidasNoPeriodo(estado: EstadoDominio, de: Data, ate: Data): Tarefa[] {
  return estado.tarefas.filter((t) => {
    if (t.status !== 'concluida' || !t.concluidaEm) return false;
    const d = dataDoInstante(t.concluidaEm);
    return d >= de && d <= ate;
  });
}

export function resumoDoPeriodo(estado: EstadoDominio, de: Data, ate: Data): ResumoPeriodo {
  const dias = intervaloDeDatas(de, ate);
  const concluidas = tarefasConcluidasNoPeriodo(estado, de, ate);

  const criadas = estado.tarefas.filter((t) => {
    const d = dataDoInstante(t.criadaEm);
    return d >= de && d <= ate;
  });

  const adiamentosNoPeriodo = estado.tarefas.flatMap((t) =>
    t.adiamentos.filter((a) => {
      const d = dataDoInstante(a.em);
      return d >= de && d <= ate;
    }),
  );

  const sessoes = estado.sessoesFoco.filter((s) => {
    const d = dataDoInstante(s.inicio);
    return s.concluida && d >= de && d <= ate;
  });

  const compromissos = estado.eventos.filter((e) => e.data >= de && e.data <= ate).length;

  const porDia = dias.map((data) => ({
    data,
    concluidas: concluidas.filter((t) => dataDoInstante(t.concluidaEm!) === data).length,
  }));

  /*
   * "Dia com registro" é dia em que alguma coisa aconteceu: concluir, criar,
   * adiar, focar, ou ter compromisso. Sem esse filtro, uma semana de prova em
   * que ela não abriu o app derruba a média e o app diz que ela piorou —
   * quando o que houve foi ausência de dado, não ausência de trabalho.
   */
  const diasComRegistro = dias.filter(
    (data) =>
      concluidas.some((t) => dataDoInstante(t.concluidaEm!) === data) ||
      criadas.some((t) => dataDoInstante(t.criadaEm) === data) ||
      adiamentosNoPeriodo.some((a) => dataDoInstante(a.em) === data) ||
      sessoes.some((s) => dataDoInstante(s.inicio) === data) ||
      estado.eventos.some((e) => e.data === data),
  ).length;

  const projetosMovimentados = new Set(
    concluidas.map((t) => t.projetoId).filter((id): id is string => Boolean(id)),
  ).size;

  return {
    de,
    ate,
    concluidas: concluidas.length,
    criadas: criadas.length,
    adiadas: adiamentosNoPeriodo.length,
    aindaAbertas: estado.tarefas.filter(
      (t) => t.data !== undefined && t.data >= de && t.data <= ate && t.status === 'pendente',
    ).length,
    compromissos,
    minutosEmFoco: sessoes.reduce((s, x) => s + x.duracaoMin, 0),
    sessoesDeFoco: sessoes.length,
    diasComRegistro,
    mediaPorDiaAtivo:
      diasComRegistro === 0 ? null : Math.round((concluidas.length / diasComRegistro) * 10) / 10,
    porDia,
    projetosMovimentados,
  };
}

export function resumoDaSemana(
  estado: EstadoDominio,
  hoje: Data,
  primeiroDia: 0 | 1 = 1,
): ResumoPeriodo {
  const de = inicioDaSemana(hoje, primeiroDia);
  return resumoDoPeriodo(estado, de, somarDias(de, 6));
}

export function resumoDoMes(estado: EstadoDominio, hoje: Data): ResumoPeriodo {
  return resumoDoPeriodo(estado, inicioDoMes(hoje), fimDoMes(hoje));
}

// ───────────────────────────────────────────────────────── observações ────

export interface Observacao {
  texto: string;
  tom: 'bom' | 'neutro' | 'atencao';
}

/**
 * As frases que o app diz sobre um período.
 *
 * Duas travas, das duas leis do topo do arquivo:
 *   1. **amostra mínima** — nada de "você caiu 40%" com base em dois dias;
 *   2. **diferença mínima** — variação de 5% é ruído, não tendência.
 *
 * E nenhuma frase culpa. O §44 do PDF proíbe "você falhou" e "você perdeu sua
 * sequência"; o §20.7 do prompt 04 proíbe linguagem que gere culpa.
 */
export const AMOSTRA_MINIMA = 3;
export const DIFERENCA_MINIMA = 0.2;

export function observacoesDaSemana(
  estado: EstadoDominio,
  hoje: Data,
  primeiroDia: 0 | 1 = 1,
): Observacao[] {
  const estaSemana = resumoDaSemana(estado, hoje, primeiroDia);
  const inicioAnterior = somarDias(inicioDaSemana(hoje, primeiroDia), -7);
  const semanaAnterior = resumoDoPeriodo(estado, inicioAnterior, somarDias(inicioAnterior, 6));

  const observacoes: Observacao[] = [];

  if (estaSemana.concluidas === 0 && estaSemana.diasComRegistro === 0) {
    return [{ texto: 'Ainda não há nada registrado nesta semana.', tom: 'neutro' }];
  }

  observacoes.push({
    texto:
      estaSemana.concluidas === 1
        ? 'Você concluiu 1 tarefa nesta semana.'
        : `Você concluiu ${estaSemana.concluidas} tarefas nesta semana.`,
    tom: 'neutro',
  });

  // comparação só quando as duas semanas têm base suficiente
  const temBase =
    estaSemana.diasComRegistro >= AMOSTRA_MINIMA &&
    semanaAnterior.diasComRegistro >= AMOSTRA_MINIMA &&
    estaSemana.mediaPorDiaAtivo !== null &&
    semanaAnterior.mediaPorDiaAtivo !== null;

  if (temBase) {
    const agora = estaSemana.mediaPorDiaAtivo!;
    const antes = semanaAnterior.mediaPorDiaAtivo!;
    const variacao = antes === 0 ? 0 : (agora - antes) / antes;
    if (Math.abs(variacao) >= DIFERENCA_MINIMA) {
      observacoes.push(
        variacao > 0
          ? { texto: 'Seu ritmo está mais alto que o da semana passada.', tom: 'bom' }
          : { texto: 'Esta semana rendeu menos que a anterior. Acontece.', tom: 'neutro' },
      );
    }
  }

  if (estaSemana.minutosEmFoco > 0) {
    const horas = Math.round((estaSemana.minutosEmFoco / 60) * 10) / 10;
    observacoes.push({
      texto: `${horas.toString().replace('.', ',')} h em Modo Foco, em ${estaSemana.sessoesDeFoco} ${estaSemana.sessoesDeFoco === 1 ? 'sessão' : 'sessões'}.`,
      tom: 'bom',
    });
  }

  if (estaSemana.aindaAbertas > 0) {
    observacoes.push({
      texto:
        estaSemana.aindaAbertas === 1
          ? 'Ficou 1 tarefa em aberto. Quer levar para a próxima semana?'
          : `Ficaram ${estaSemana.aindaAbertas} tarefas em aberto. Quer levar para a próxima semana?`,
      tom: 'atencao',
    });
  }

  return observacoes;
}

// ─────────────────────────────────────────────────────── distribuições ────

/** Conclusões por categoria — responde "onde meu tempo está indo?". */
export function porCategoria(
  estado: EstadoDominio,
  de: Data,
  ate: Data,
): { categoriaId: string | null; nome: string; quantidade: number }[] {
  const nomes = new Map(estado.categorias.map((c) => [c.id, c.nome]));
  const contagem = new Map<string | null, number>();

  for (const t of tarefasConcluidasNoPeriodo(estado, de, ate)) {
    const chave = t.categoriaId ?? null;
    contagem.set(chave, (contagem.get(chave) ?? 0) + 1);
  }

  return [...contagem.entries()]
    .map(([categoriaId, quantidade]) => ({
      categoriaId,
      nome: categoriaId ? (nomes.get(categoriaId) ?? 'Categoria removida') : 'Sem categoria',
      quantidade,
    }))
    .sort((a, b) => b.quantidade - a.quantidade);
}

/** A distribuição de prioridade do que está aberto — responde "o que me espera?". */
export function distribuicaoDePrioridade(
  estado: EstadoDominio,
  hoje: Data,
): { urgente: number; importante: number; normal: number } {
  const abertas = estado.tarefas.filter(
    (t) => t.status === 'pendente' || t.status === 'em_andamento',
  );
  const contagem = { urgente: 0, importante: 0, normal: 0 };
  for (const t of abertas) contagem[calcularPrioridade(t, hoje).nivel]++;
  return contagem;
}

/**
 * A mensagem do topo do dia — §43 do PDF de design, mensagens contextuais.
 * Sem pressão, sem cobrança, e diferente conforme o que está acontecendo.
 */
export function mensagemDoDia(progresso: ProgressoDoDia): string {
  if (progresso.total === 0) {
    return progresso.compromissos > 0
      ? 'Sem tarefas hoje. Só os compromissos.'
      : 'Seu dia está livre.';
  }
  if (progresso.percentual === 100) return 'Missão cumprida.';
  if (progresso.atrasadas > 0 && progresso.concluidas === 0) {
    return 'Tem algumas coisas esperando por você. Vamos organizar?';
  }
  if (progresso.percentual !== null && progresso.percentual >= 70) return 'Você está quase lá.';
  if (progresso.percentual !== null && progresso.percentual >= 40) return 'No seu ritmo. Uma de cada vez.';
  if (progresso.concluidas > 0) return 'Já saiu a primeira. Segue.';
  return 'Vamos começar com calma.';
}
