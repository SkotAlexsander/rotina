/**
 * O MOTOR DE NOTIFICAÇÕES INTELIGENTES — §20 do 04_FUNCIONALIDADE, das 15
 * subseções, mais os §17 a §20 do PDF mestre.
 *
 * A regra que manda em tudo está no §20.15:
 *
 *     Antes de enviar qualquer notificação, o sistema deve responder:
 *     "Isso realmente ajuda a usuária agora?" Se a resposta for não, não envie.
 *     A inteligência do sistema deve aparecer principalmente na capacidade
 *     de NÃO INCOMODAR.
 *
 * Duas coisas ficam separadas de propósito, e é o que faz o motor testável:
 *
 *   avaliar()          o que DEVERIA existir, dado o estado e o instante.
 *                      Função pura. Não entrega nada, não toca em nada.
 *   deveEntregarAgora() se aquilo pode interromper a pessoa neste momento.
 *                      Silêncio, Modo Foco e preferências entram aqui.
 *
 * O antídoto contra a série de avisos repetidos que o §20.13 proíbe é a
 * `chave`: ela carrega a granularidade do aviso. "atraso:t7:2026-08-14" só
 * existe uma vez naquele dia, não importa quantas vezes o app abra.
 */

import type {
  Data,
  EstadoDominio,
  Instante,
  NivelNotificacao,
  Notificacao,
  Tarefa,
  TipoNotificacao,
} from './tipos';
import {
  dentroDoSilencio,
  diasAteAniversario,
  diasEntre,
  duracaoEmPalavras,
  hoje as dataDe,
  horaDeMinutos,
  instanteDe,
  minutosDaHora,
  paraInstante,
  somarDias,
} from './datas';
import { avaliarCarga, conflitosDoDia, itensDoDia, tarefasAtrasadas } from './agenda';
import { calcularPrioridade } from './prioridade';

export interface ContextoMotor {
  estado: EstadoDominio;
  agora: Date;
  /** o Modo Foco está rodando neste instante */
  emModoFoco?: boolean;
}

/** Uma notificação ainda sem id — o id é dado por quem grava. */
export type Candidata = Omit<Notificacao, 'id'>;

/** Quanto antes de um compromisso o app avisa, quando não há lembrete próprio. */
export const AVISO_PADRAO_COMPROMISSO_MIN = 30;
/** Prazo a partir de quantos dias o app começa a falar. */
export const AVISO_PRAZO_DIAS = 1;

// ────────────────────────────────────────────────────────── construção ────

function nova(
  tipo: TipoNotificacao,
  nivel: NivelNotificacao,
  chave: string,
  titulo: string,
  mensagem: string,
  agendadaPara: Instante,
  alvo?: { tipo: Notificacao['alvoTipo']; id: string },
): Candidata {
  return {
    tipo, nivel, chave, titulo, mensagem, agendadaPara,
    ...(alvo ? { alvoTipo: alvo.tipo, alvoId: alvo.id } : {}),
  };
}

// ─────────────────────────────────────────────────── regras, uma a uma ────

/** Lembretes que a pessoa (ou o sistema) marcou e que já venceram. */
function deLembretes(ctx: ContextoMotor): Candidata[] {
  const { estado, agora } = ctx;
  const saida: Candidata[] = [];
  const agoraMs = agora.getTime();

  const varrer = (
    alvoTipo: 'tarefa' | 'evento',
    id: string,
    titulo: string,
    lembretes: Tarefa['lembretes'],
    encerrado: boolean,
  ) => {
    if (encerrado) return; // §20.12: concluir cancela os lembretes futuros
    for (const l of lembretes) {
      if (l.status !== 'agendado' || !l.disparaEm) continue;
      if (new Date(l.disparaEm).getTime() > agoraMs) continue;
      saida.push(
        nova(
          'lembrete', 'media', `lembrete:${l.id}`,
          titulo,
          l.minutosAntes > 0
            ? `Começa em ${duracaoEmPalavras(l.minutosAntes)}.`
            : 'É agora.',
          l.disparaEm,
          { tipo: alvoTipo, id },
        ),
      );
    }
  };

  for (const t of estado.tarefas) {
    varrer('tarefa', t.id, t.titulo, t.lembretes, t.status === 'concluida' || t.status === 'arquivada');
  }
  for (const e of estado.eventos) varrer('evento', e.id, e.titulo, e.lembretes, false);
  return saida;
}

/** "Seu compromisso começa em 30 minutos." — §17 do PDF */
function deCompromissosProximos(ctx: ContextoMotor): Candidata[] {
  const { estado, agora } = ctx;
  if (!estado.perfil.configNotificacoes.compromissos) return [];
  const hoje = dataDe(agora);
  const agoraMin = agora.getHours() * 60 + agora.getMinutes();

  return estado.eventos
    .filter((e) => e.data === hoje)
    .filter((e) => {
      const faltam = minutosDaHora(e.horaInicio) - agoraMin;
      return faltam > 0 && faltam <= AVISO_PADRAO_COMPROMISSO_MIN;
    })
    .map((e) => {
      const faltam = minutosDaHora(e.horaInicio) - agoraMin;
      return nova(
        'compromisso', 'alta', `compromisso:${e.id}`,
        e.titulo,
        `Começa em ${duracaoEmPalavras(faltam)}, às ${e.horaInicio}.`,
        paraInstante(agora),
        { tipo: 'evento', id: e.id },
      );
    });
}

/** "Seu trabalho vence amanhã." — §17 do PDF */
function dePrazosProximos(ctx: ContextoMotor): Candidata[] {
  const { estado, agora } = ctx;
  if (!estado.perfil.configNotificacoes.tarefas) return [];
  const hoje = dataDe(agora);

  return estado.tarefas
    .filter((t) => t.status === 'pendente' || t.status === 'em_andamento')
    .filter((t) => t.data !== undefined)
    .filter((t) => diasEntre(hoje, t.data!) === AVISO_PRAZO_DIAS)
    .filter((t) => {
      const p = calcularPrioridade(t, hoje);
      return p.nivel !== 'normal'; // o §20.15 outra vez: só fala se ajuda
    })
    .map((t) =>
      nova(
        'prazo', 'media', `prazo:${t.id}:${t.data}`,
        t.titulo,
        'Vence amanhã.',
        paraInstante(agora),
        { tipo: 'tarefa', id: t.id },
      ),
    );
}

/**
 * "Essa tarefa passou do prazo. Quer reorganizar sua agenda?" — §20.7
 * O tom é neutro de propósito: o §20.7 proíbe linguagem que faça a pessoa se
 * sentir culpada, e o §44 do PDF proíbe "você falhou" / "você perdeu a sequência".
 *
 * A chave leva a data de hoje: um aviso por dia por tarefa, não um por abertura.
 */
function deAtrasos(ctx: ContextoMotor): Candidata[] {
  const { estado, agora } = ctx;
  if (!estado.perfil.configNotificacoes.alertasAtraso) return [];
  const hoje = dataDe(agora);
  const atrasadas = tarefasAtrasadas(estado.tarefas, hoje);
  if (atrasadas.length === 0) return [];

  // §20.13: agrupar em vez de disparar uma por uma
  if (atrasadas.length > 2) {
    return [
      nova(
        'atraso', 'media', `atraso-grupo:${hoje}`,
        `${atrasadas.length} tarefas passaram do prazo`,
        'Quer reorganizar sua agenda?',
        paraInstante(agora),
      ),
    ];
  }

  return atrasadas.map((t) =>
    nova(
      'atraso', 'media', `atraso:${t.id}:${hoje}`,
      t.titulo,
      'Essa tarefa passou do prazo. Quer manter para hoje ou reagendar?',
      paraInstante(agora),
      { tipo: 'tarefa', id: t.id },
    ),
  );
}

/**
 * "Você possui 3 atividades pendentes hoje. Duas são importantes e uma está
 * próxima do prazo." — o exemplo literal do §20.13.
 */
function deAcumulo(ctx: ContextoMotor): Candidata[] {
  const { estado, agora } = ctx;
  if (!estado.perfil.configNotificacoes.tarefas) return [];
  const hoje = dataDe(agora);
  const carga = avaliarCarga(estado.tarefas, estado.eventos, hoje);
  if (!carga.sobrecarregado || !carga.aviso) return [];

  const pendentes = estado.tarefas.filter(
    (t) => t.data === hoje && (t.status === 'pendente' || t.status === 'em_andamento'),
  );

  /*
   * O destaque conta as URGENTES, não as "não-normais".
   *
   * Um teste pegou o motivo: toda tarefa com prazo hoje já pontua como
   * "importante" só por ser de hoje, então num dia cheio a frase saía
   * "11 tarefas. 11 são importantes." — verdade inútil, e justamente o ruído
   * que o §20.13 manda evitar. Destacar só faz sentido quando destaca ALGUMAS.
   */
  const urgentes = pendentes.filter((t) => calcularPrioridade(t, hoje).nivel === 'urgente').length;
  const detalhe =
    urgentes > 0 && urgentes < pendentes.length
      ? ` ${urgentes === 1 ? 'Uma delas é urgente' : `${urgentes} delas são urgentes`}.`
      : '';

  return [
    nova(
      'acumulo', 'media', `acumulo:${hoje}`,
      'Seu dia está bastante cheio',
      `${carga.aviso}${detalhe} Quer que eu ajude a organizar?`,
      paraInstante(agora),
    ),
  ];
}

/** "Você possui duas atividades no mesmo horário." — §17 do PDF */
function deConflitos(ctx: ContextoMotor): Candidata[] {
  const { estado, agora } = ctx;
  const hoje = dataDe(agora);
  const conflitos = conflitosDoDia(itensDoDia(estado.tarefas, estado.eventos, hoje));
  if (conflitos.length === 0) return [];

  return conflitos.slice(0, 1).map((c) =>
    nova(
      'conflito', 'alta', `conflito:${hoje}:${[c.a.id, c.b.id].sort().join('|')}`,
      'Duas coisas no mesmo horário',
      `"${c.a.titulo}" e "${c.b.titulo}" se sobrepõem${
        conflitos.length > 1 ? `, e há mais ${conflitos.length - 1} conflito(s) hoje` : ''
      }.`,
      paraInstante(agora),
    ),
  );
}

/** "Você ainda não organizou amanhã." — §17 do PDF, §22 (prepare seu amanhã) */
function dePlanejamento(ctx: ContextoMotor): Candidata[] {
  const { estado, agora } = ctx;
  if (!estado.perfil.configNotificacoes.tarefas) return [];
  // só faz sentido no fim do dia
  const horaResumo = minutosDaHora(estado.perfil.configNotificacoes.horaResumoDiario);
  const agoraMin = agora.getHours() * 60 + agora.getMinutes();
  if (agoraMin < horaResumo) return [];

  const hoje = dataDe(agora);
  const amanha = somarDias(hoje, 1);
  const pendentesDeHoje = estado.tarefas.filter(
    (t) => t.data === hoje && (t.status === 'pendente' || t.status === 'em_andamento'),
  );
  if (pendentesDeHoje.length === 0) return [];

  const jaTemAmanha = estado.tarefas.some((t) => t.data === amanha) ||
    estado.eventos.some((e) => e.data === amanha);
  if (jaTemAmanha) return [];

  return [
    nova(
      'planejamento', 'baixa', `planejamento:${hoje}`,
      'Prepare seu amanhã',
      `${pendentesDeHoje.length === 1 ? 'Ficou 1 tarefa' : `Ficaram ${pendentesDeHoje.length} tarefas`} de hoje. Quer levar para amanhã?`,
      paraInstante(agora),
    ),
  ];
}

/** Resumo do fim do dia — §30 do prompt 04. Mensagem humana, sem relatório. */
function deResumoDiario(ctx: ContextoMotor): Candidata[] {
  const { estado, agora } = ctx;
  if (!estado.perfil.configNotificacoes.resumoDiario) return [];
  const horaResumo = minutosDaHora(estado.perfil.configNotificacoes.horaResumoDiario);
  const agoraMin = agora.getHours() * 60 + agora.getMinutes();
  if (agoraMin < horaResumo) return [];

  const hoje = dataDe(agora);
  const doDia = estado.tarefas.filter((t) => t.data === hoje && t.status !== 'arquivada');
  if (doDia.length === 0) return [];

  const feitas = doDia.filter((t) => t.status === 'concluida').length;
  const abertas = doDia.length - feitas;

  const mensagem =
    abertas === 0
      ? `Você concluiu ${feitas === 1 ? 'sua única tarefa' : `todas as ${feitas} tarefas`} de hoje.`
      : `${feitas} de ${doDia.length} concluídas. ${abertas === 1 ? 'Ficou uma' : `Ficaram ${abertas}`} para depois.`;

  return [
    nova('resumo', 'baixa', `resumo-diario:${hoje}`, 'Como foi seu dia', mensagem,
      paraInstante(instanteDe(hoje, horaDeMinutos(horaResumo)))),
  ];
}

/** Aniversário — §27 e §28 do PDF. Discreto, e só se ela deixou. */
function deAniversario(ctx: ContextoMotor): Candidata[] {
  const { estado, agora } = ctx;
  if (!estado.perfil.configNotificacoes.aniversarios) return [];
  const hoje = dataDe(agora);
  const saida: Candidata[] = [];

  const nascimento = estado.perfil.dataNascimento;
  if (nascimento) {
    const faltam = diasAteAniversario(nascimento, hoje);
    if (faltam === 0) {
      const nome = estado.perfil.nomeExibicao || estado.perfil.nome;
      saida.push(
        nova('aniversario', 'baixa', `aniversario-perfil:${hoje}`,
          `Feliz aniversário, ${nome}! 🎉`, 'Hoje é o seu dia.', paraInstante(agora)),
      );
    }
  }

  for (const d of estado.datasImportantes) {
    if (!d.notificar) continue;
    const faltam = d.anual ? diasAteAniversario(d.data, hoje) : diasEntre(hoje, d.data);
    if (faltam === null || faltam < 0) continue;
    if (!d.avisarDiasAntes.includes(faltam)) continue;
    saida.push(
      nova('aniversario', faltam === 0 ? 'media' : 'baixa',
        `data:${d.id}:${hoje}`,
        d.titulo,
        faltam === 0 ? 'É hoje.' : faltam === 1 ? 'É amanhã.' : `Em ${faltam} dias.`,
        paraInstante(agora),
        { tipo: 'data_importante', id: d.id }),
    );
  }
  return saida;
}

// ─────────────────────────────────────────────────────────── o motor ────

const REGRAS = [
  deLembretes,
  deCompromissosProximos,
  dePrazosProximos,
  deAtrasos,
  deConflitos,
  deAcumulo,
  dePlanejamento,
  deResumoDiario,
  deAniversario,
] as const;

/**
 * O que DEVERIA existir agora. Função pura: mesmo estado e mesmo instante,
 * mesma resposta, sempre.
 */
export function avaliar(ctx: ContextoMotor): Candidata[] {
  const candidatas = REGRAS.flatMap((regra) => regra(ctx));

  // Se a mesma chave sair duas vezes, fica a de maior nível.
  const porChave = new Map<string, Candidata>();
  for (const c of candidatas) {
    const existente = porChave.get(c.chave);
    if (!existente || ordemNivel(c.nivel) < ordemNivel(existente.nivel)) porChave.set(c.chave, c);
  }
  return [...porChave.values()].sort((a, b) => ordemNivel(a.nivel) - ordemNivel(b.nivel));
}

const ordemNivel = (n: NivelNotificacao) =>
  ({ critica: 0, alta: 1, media: 2, baixa: 3 })[n];

/**
 * Junta o que já existe com o que deveria existir, sem duplicar.
 * Uma chave que já está no banco não vira notificação nova — nem que a pessoa
 * já a tenha lido ou dispensado. É o §20.3 ("evitar notificações duplicadas")
 * e o §20.13 ("nunca criar uma sequência excessiva sobre o mesmo item").
 */
export function mesclar(
  existentes: Notificacao[],
  candidatas: Candidata[],
  novoId: () => string,
): { manter: Notificacao[]; criar: Notificacao[] } {
  const chavesConhecidas = new Set(existentes.map((n) => n.chave));
  const criar = candidatas
    .filter((c) => !chavesConhecidas.has(c.chave))
    .map((c) => ({ ...c, id: novoId() }));
  return { manter: existentes, criar };
}

/**
 * Pode interromper a pessoa AGORA?
 *
 * Separado de `avaliar` de propósito: a notificação continua existindo na
 * central mesmo quando não pode tocar. Silenciar não é apagar.
 */
export function deveEntregarAgora(
  n: Notificacao,
  ctx: ContextoMotor,
): { entregar: boolean; motivo?: string; adiarPara?: Instante } {
  const { estado, agora, emModoFoco } = ctx;

  if (n.entregueEm) return { entregar: false, motivo: 'já foi entregue' };
  if (n.dispensadaEm) return { entregar: false, motivo: 'dispensada' };
  if (n.adiadaPara && new Date(n.adiadaPara).getTime() > agora.getTime()) {
    return { entregar: false, motivo: 'adiada', adiarPara: n.adiadaPara };
  }
  if (new Date(n.agendadaPara).getTime() > agora.getTime()) {
    return { entregar: false, motivo: 'ainda não é a hora' };
  }

  // §20.8 — no Modo Foco, só o que é realmente importante passa.
  if (emModoFoco && n.nivel !== 'critica' && n.nivel !== 'alta') {
    return { entregar: false, motivo: 'Modo Foco' };
  }

  // §20.9 — horário de silêncio. O crítico fura; o resto espera o silêncio acabar.
  const silencio = estado.perfil.configNotificacoes.silencio;
  if (dentroDoSilencio(agora, silencio, n.tipo) && n.nivel !== 'critica') {
    return { entregar: false, motivo: 'horário de silêncio', adiarPara: fimDoSilencio(agora, silencio.fim) };
  }

  return { entregar: true };
}

/** O instante em que o silêncio acaba — hoje se ainda vem, senão amanhã. */
function fimDoSilencio(agora: Date, fim: string): Instante {
  const hoje: Data = dataDe(agora);
  const agoraMin = agora.getHours() * 60 + agora.getMinutes();
  const fimMin = minutosDaHora(fim);
  const dia = agoraMin < fimMin ? hoje : somarDias(hoje, 1);
  return paraInstante(instanteDe(dia, fim));
}

// ───────────────────────────────────────────── a central de notificações ────

/** O que aparece na central, mais recente primeiro. §20.11 */
export function paraCentral(notificacoes: Notificacao[], agora: Date): Notificacao[] {
  const agoraMs = agora.getTime();
  return notificacoes
    .filter((n) => !n.dispensadaEm)
    .filter((n) => new Date(n.agendadaPara).getTime() <= agoraMs)
    .sort((a, b) => (a.agendadaPara < b.agendadaPara ? 1 : a.agendadaPara > b.agendadaPara ? -1 : 0));
}

export function naoLidas(notificacoes: Notificacao[], agora: Date): Notificacao[] {
  return paraCentral(notificacoes, agora).filter((n) => !n.lidaEm);
}

/**
 * Agrupa a central por período, como pede o §20 do PDF: hoje, ontem, anteriores.
 */
export function agruparPorPeriodo(
  notificacoes: Notificacao[],
  agora: Date,
): { hoje: Notificacao[]; ontem: Notificacao[]; anteriores: Notificacao[] } {
  const hojeData = dataDe(agora);
  const ontemData = somarDias(hojeData, -1);
  const grupos = { hoje: [] as Notificacao[], ontem: [] as Notificacao[], anteriores: [] as Notificacao[] };

  for (const n of paraCentral(notificacoes, agora)) {
    const dia = dataDe(new Date(n.agendadaPara));
    if (dia === hojeData) grupos.hoje.push(n);
    else if (dia === ontemData) grupos.ontem.push(n);
    else grupos.anteriores.push(n);
  }
  return grupos;
}

/** Opções de adiamento do §19 do PDF. */
export const OPCOES_ADIAR = [
  { rotulo: '10 minutos', minutos: 10 },
  { rotulo: '30 minutos', minutos: 30 },
  { rotulo: '1 hora', minutos: 60 },
  { rotulo: 'Amanhã de manhã', minutos: null },
] as const;

export function adiarNotificacao(n: Notificacao, minutos: number | null, agora: Date): Notificacao {
  const destino = minutos === null
    ? instanteDe(somarDias(dataDe(agora), 1), '08:00')
    : new Date(agora.getTime() + minutos * 60_000);
  return { ...n, adiadaPara: paraInstante(destino) };
}

/**
 * Lembretes que o sistema sugere sozinho — §20 e §20.1 do prompt 04.
 * Devolve null quando não há o que sugerir. O app não pergunta à toa.
 */
export function sugerirLembrete(
  alvo: { titulo: string; data?: Data; horario?: string; duracaoMin?: number },
  prioridade: 'normal' | 'importante' | 'urgente',
  jaTemLembrete: boolean,
): { minutosAntes: number; pergunta: string } | null {
  if (jaTemLembrete) return null;
  if (!alvo.data) return null;
  if (prioridade === 'normal') return null;

  if (alvo.horario) {
    const minutosAntes = prioridade === 'urgente' ? 60 : 30;
    const antes = horaDeMinutos(minutosDaHora(alvo.horario) - minutosAntes);
    return {
      minutosAntes,
      pergunta: `Começa às ${alvo.horario}. Quer ser lembrada às ${antes}?`,
    };
  }

  // sem horário: avisa na véspera
  return {
    minutosAntes: 24 * 60,
    pergunta: 'Essa atividade parece importante. Quer um lembrete no dia anterior?',
  };
}
