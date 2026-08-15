/**
 * As ações — transições puras do estado.
 *
 * Isto é o coração do §40 do prompt 04: "quando algo mudar em uma área, a
 * informação relacionada deve atualizar nas demais". Concluir uma tarefa tem
 * que refletir em Hoje, Calendário, Projeto, Progresso, Histórico e Conquistas.
 *
 * A maneira ERRADA de conseguir isso é cada tela lembrar de se atualizar — vira
 * o estado duplicado que o §5 do prompt 05 proíbe, e um dia alguém esquece.
 * A maneira certa é ter **uma ação só**, com todos os efeitos dentro dela, e
 * todas as telas lendo do mesmo estado.
 *
 * Toda função aqui é pura: `(estado, comando, agora) => resultado`. Não grava,
 * não lê relógio, não toca em tela. Quem persiste é a camada de cima, que
 * compara o estado antigo com o novo e grava só a coleção que mudou.
 *
 * ── Sobre a forma deste arquivo ───────────────────────────────────────────
 *
 * `aplicar` é um despachante e nada mais: um `switch` que é a lista de tudo o
 * que o produto sabe fazer, cada linha apontando para uma função nomeada. A
 * primeira versão tinha os 30 casos escritos dentro do próprio `switch` — 587
 * linhas numa função só, que é a "função gigante" que o §8 do prompt 05 e o
 * §56 do PDF proíbem. Ler o que "concluir tarefa" faz exigia rolar por vinte
 * casos que não interessavam.
 */

import type {
  Adiamento,
  Conquista,
  Data,
  DataImportante,
  EstadoDominio,
  Evento,
  Nota,
  Notificacao,
  Perfil,
  Projeto,
  RegistroHistorico,
  SessaoFoco,
  StatusTarefa,
  Tarefa,
} from './tipos';
import { dataDoInstante, diasEntre, hoje as dataDe, paraInstante } from './datas';
import { conquistasNovas, type DefinicaoConquista } from './conquistas';
import { avaliar, mesclar } from './notificacoes';
import { refazerLembretes } from './lembretes';
import { organizarMeuDia, type PropostaDeDia } from './agenda';

// ────────────────────────────────────────────────────────────── resultado ────

export interface Aviso {
  texto: string;
  tom: 'ok' | 'info' | 'atencao';
  /** ação de desfazer, quando existir. A tela decide se mostra. */
  desfazer?: Comando;
}

export interface ResultadoAcao {
  estado: EstadoDominio;
  avisos: Aviso[];
  /** conquistas desbloqueadas AGORA — a tela mostra a comemoração */
  conquistas: DefinicaoConquista[];
}

const semMudanca = (estado: EstadoDominio): ResultadoAcao => ({
  estado,
  avisos: [],
  conquistas: [],
});

const so = (estado: EstadoDominio, ...avisos: Aviso[]): ResultadoAcao => ({
  estado,
  avisos,
  conquistas: [],
});

// ─────────────────────────────────────────────────────────────── comandos ────

export type Comando =
  | { tipo: 'criar-tarefa'; tarefa: Partial<Tarefa> & Pick<Tarefa, 'titulo'> }
  | { tipo: 'editar-tarefa'; id: string; mudancas: Partial<Tarefa> }
  | { tipo: 'concluir-tarefa'; id: string }
  | { tipo: 'reabrir-tarefa'; id: string }
  | { tipo: 'adiar-tarefa'; id: string; para: Data | null }
  | { tipo: 'arquivar-tarefa'; id: string }
  | { tipo: 'excluir-tarefa'; id: string }
  | { tipo: 'criar-evento'; evento: Partial<Evento> & Pick<Evento, 'titulo' | 'data' | 'horaInicio'> }
  | { tipo: 'editar-evento'; id: string; mudancas: Partial<Evento> }
  | { tipo: 'excluir-evento'; id: string }
  | { tipo: 'criar-projeto'; projeto: Partial<Projeto> & Pick<Projeto, 'nome'> }
  | { tipo: 'editar-projeto'; id: string; mudancas: Partial<Projeto> }
  | { tipo: 'excluir-projeto'; id: string }
  | { tipo: 'adicionar-inbox'; texto: string }
  | { tipo: 'remover-inbox'; id: string }
  | { tipo: 'inbox-para-tarefa'; id: string; tarefa: Partial<Tarefa> }
  | { tipo: 'criar-nota'; nota: Partial<Nota> & Pick<Nota, 'texto'> }
  | { tipo: 'editar-nota'; id: string; texto: string }
  | { tipo: 'excluir-nota'; id: string }
  | {
      tipo: 'criar-data-importante';
      /* só título e dia são obrigatórios; o resto tem padrão sensato */
      data: Pick<DataImportante, 'titulo' | 'data'> & Partial<DataImportante>;
    }
  | { tipo: 'excluir-data-importante'; id: string }
  | { tipo: 'notificacao-lida'; id: string }
  | { tipo: 'notificacao-adiada'; id: string; ate: string }
  | { tipo: 'notificacao-dispensada'; id: string }
  | { tipo: 'notificacao-entregue'; ids: string[] }
  | { tipo: 'notificacoes-todas-lidas' }
  | { tipo: 'sincronizar-notificacoes' }
  | { tipo: 'iniciar-foco'; tarefaId?: string; minutos: number }
  | { tipo: 'concluir-foco'; sessaoId: string }
  | { tipo: 'cancelar-foco'; sessaoId: string }
  | { tipo: 'atualizar-perfil'; mudancas: Partial<Perfil> }
  | { tipo: 'aplicar-organizacao'; proposta: PropostaDeDia };

/** Dependências que o núcleo não pode produzir sozinho: id novo e o instante. */
export interface Contexto {
  agora: Date;
  novoId: () => string;
}

// ────────────────────────────────────────────────────────────── ajudantes ────

function registrar(
  estado: EstadoDominio,
  ctx: Contexto,
  acao: RegistroHistorico['acao'],
  entidadeTipo: RegistroHistorico['entidadeTipo'],
  entidadeId: string,
  resumo?: string,
): RegistroHistorico[] {
  return [
    ...estado.historico,
    {
      id: ctx.novoId(),
      acao,
      entidadeTipo,
      entidadeId,
      em: paraInstante(ctx.agora),
      ...(resumo ? { resumo } : {}),
    },
  ];
}

/** Cancela os lembretes de um alvo — §20.12: concluir cancela o que viria. */
function cancelarLembretes<T extends { lembretes: Tarefa['lembretes'] }>(alvo: T): T {
  return {
    ...alvo,
    lembretes: alvo.lembretes.map((l) =>
      l.status === 'agendado' ? { ...l, status: 'cancelado' as const } : l,
    ),
  };
}

/** Tira da agenda de notificações o que ainda não apareceu para um alvo. */
function descartarNotificacoesDe(
  notificacoes: Notificacao[],
  alvoId: string,
  agora: Date,
): Notificacao[] {
  const agoraIso = paraInstante(agora);
  return notificacoes.map((n) =>
    n.alvoId === alvoId && !n.lidaEm && !n.dispensadaEm ? { ...n, dispensadaEm: agoraIso } : n,
  );
}

/** Avalia conquistas depois de uma mudança e já marca as novas. */
function comConquistas(
  estado: EstadoDominio,
  ctx: Contexto,
  ...avisos: Aviso[]
): ResultadoAcao {
  const novas = conquistasNovas(estado, ctx.agora);
  if (novas.length === 0) return { estado, avisos, conquistas: [] };

  const registros: Conquista[] = novas.map((d) => ({
    id: d.id,
    nome: d.nome,
    descricao: d.descricao,
    icone: d.icone,
    desbloqueadaEm: paraInstante(ctx.agora),
  }));

  let historico = estado.historico;
  for (const c of registros) {
    historico = [
      ...historico,
      {
        id: ctx.novoId(),
        acao: 'desbloqueou_conquista',
        entidadeTipo: 'conquista',
        entidadeId: c.id,
        em: paraInstante(ctx.agora),
        resumo: c.nome,
      },
    ];
  }

  return {
    estado: {
      ...estado,
      conquistas: [
        ...estado.conquistas.filter((c) => !novas.some((n) => n.id === c.id)),
        ...registros,
      ],
      historico,
    },
    avisos,
    conquistas: novas,
  };
}

// ───────────────────────────────────────────────────────────────── tarefas ────

function criarTarefa(
  estado: EstadoDominio,
  campos: Partial<Tarefa> & Pick<Tarefa, 'titulo'>,
  ctx: Contexto,
): ResultadoAcao {
  const nova: Tarefa = {
    status: 'pendente',
    lembretes: [],
    dependeDe: [],
    tags: [],
    adiamentos: [],
    ...campos,
    id: ctx.novoId(),
    criadaEm: paraInstante(ctx.agora),
  };
  return comConquistas(
    {
      ...estado,
      tarefas: [...estado.tarefas, nova],
      historico: registrar(estado, ctx, 'criou', 'tarefa', nova.id, nova.titulo),
    },
    ctx,
    { texto: 'Tarefa criada.', tom: 'ok' },
  );
}

function editarTarefa(
  estado: EstadoDominio,
  id: string,
  mudancas: Partial<Tarefa>,
  ctx: Contexto,
): ResultadoAcao {
  const alvo = estado.tarefas.find((t) => t.id === id);
  if (!alvo) return semMudanca(estado);

  const atualizada: Tarefa = { ...alvo, ...mudancas, id: alvo.id };

  /*
   * Mudou o dia ou a hora? Os lembretes vão junto.
   *
   * Sem isto, mover a prova de quinta para sexta deixaria o aviso tocando na
   * quinta — e o aviso errado é pior que aviso nenhum, porque ela confia nele.
   */
  const mexeuNoQuando =
    ('data' in mudancas && mudancas.data !== alvo.data) ||
    ('horario' in mudancas && mudancas.horario !== alvo.horario);
  if (mexeuNoQuando) {
    atualizada.lembretes = refazerLembretes(
      atualizada.lembretes,
      atualizada.data,
      atualizada.horario,
    );
  }

  return comConquistas(
    { ...estado, tarefas: estado.tarefas.map((t) => (t.id === alvo.id ? atualizada : t)) },
    ctx,
    { texto: 'Tudo certo.', tom: 'ok' },
  );
}

/**
 * CONCLUIR — a ação que o §40 usa de exemplo. Seis efeitos numa transição:
 * marca, cancela lembrete, descarta notificação pendente, registra no
 * histórico, avisa quem dependia dela, e avalia conquista. O progresso e o
 * andamento do projeto não precisam de efeito: são derivados.
 */
function concluirTarefa(estado: EstadoDominio, id: string, ctx: Contexto): ResultadoAcao {
  const alvo = estado.tarefas.find((t) => t.id === id);
  if (!alvo || alvo.status === 'concluida') return semMudanca(estado);

  const concluida: Tarefa = cancelarLembretes({
    ...alvo,
    status: 'concluida' as StatusTarefa,
    concluidaEm: paraInstante(ctx.agora),
  });

  const liberadas = estado.tarefas.filter(
    (t) => t.id !== alvo.id && t.dependeDe.includes(alvo.id),
  );

  const avisos: Aviso[] = [
    { texto: 'Tudo certo.', tom: 'ok', desfazer: { tipo: 'reabrir-tarefa', id: alvo.id } },
  ];
  if (liberadas.length > 0) {
    avisos.push({
      texto:
        liberadas.length === 1
          ? `"${liberadas[0]!.titulo}" já pode começar.`
          : `${liberadas.length} tarefas já podem começar.`,
      tom: 'info',
    });
  }

  return comConquistas(
    {
      ...estado,
      tarefas: estado.tarefas.map((t) => (t.id === alvo.id ? concluida : t)),
      notificacoes: descartarNotificacoesDe(estado.notificacoes, alvo.id, ctx.agora),
      historico: registrar(estado, ctx, 'concluiu', 'tarefa', alvo.id, alvo.titulo),
    },
    ctx,
    ...avisos,
  );
}

function reabrirTarefa(estado: EstadoDominio, id: string, ctx: Contexto): ResultadoAcao {
  const alvo = estado.tarefas.find((t) => t.id === id);
  if (!alvo || alvo.status !== 'concluida') return semMudanca(estado);
  const reaberta: Tarefa = { ...alvo, status: 'pendente' };
  delete reaberta.concluidaEm;
  return so(
    {
      ...estado,
      tarefas: estado.tarefas.map((t) => (t.id === alvo.id ? reaberta : t)),
      historico: registrar(estado, ctx, 'reabriu', 'tarefa', alvo.id, alvo.titulo),
    },
    { texto: 'Tarefa reaberta.', tom: 'info' },
  );
}

/**
 * ADIAR — §22 do prompt 04: "adiar não deve parecer falha". O adiamento é
 * REGISTRADO (alimenta a conquista "devagar, mas foi") e a mensagem é neutra.
 * Nada de "você não deu conta".
 */
function adiarTarefa(
  estado: EstadoDominio,
  id: string,
  para: Data | null,
  ctx: Contexto,
): ResultadoAcao {
  const alvo = estado.tarefas.find((t) => t.id === id);
  if (!alvo) return semMudanca(estado);

  const registro: Adiamento = { em: paraInstante(ctx.agora), de: alvo.data ?? null, para };
  const adiada: Tarefa = {
    ...alvo,
    adiamentos: [...alvo.adiamentos, registro],
    ...(para ? { data: para } : {}),
  };
  if (!para) delete adiada.data;
  // adiar move o dia, e o lembrete acompanha
  adiada.lembretes = refazerLembretes(adiada.lembretes, adiada.data, adiada.horario);

  const hoje = dataDe(ctx.agora);
  const quando =
    para === null ? 'sem data' : diasEntre(hoje, para) === 1 ? 'para amanhã' : `para ${para}`;

  return so(
    {
      ...estado,
      tarefas: estado.tarefas.map((t) => (t.id === alvo.id ? adiada : t)),
      notificacoes: descartarNotificacoesDe(estado.notificacoes, alvo.id, ctx.agora),
      historico: registrar(estado, ctx, 'adiou', 'tarefa', alvo.id, alvo.titulo),
    },
    { texto: `Ficou ${quando}. Sem drama.`, tom: 'info' },
  );
}

function arquivarTarefa(estado: EstadoDominio, id: string, ctx: Contexto): ResultadoAcao {
  const alvo = estado.tarefas.find((t) => t.id === id);
  if (!alvo) return semMudanca(estado);
  return so(
    {
      ...estado,
      tarefas: estado.tarefas.map((t) =>
        t.id === alvo.id ? cancelarLembretes({ ...t, status: 'arquivada' as StatusTarefa }) : t,
      ),
      notificacoes: descartarNotificacoesDe(estado.notificacoes, alvo.id, ctx.agora),
      historico: registrar(estado, ctx, 'arquivou', 'tarefa', alvo.id, alvo.titulo),
    },
    { texto: 'Guardada no arquivo.', tom: 'info' },
  );
}

/**
 * EXCLUIR limpa o que apontava para a tarefa. Sem isso ficam dependências
 * apontando para o nada, notas órfãs e notificações de uma tarefa que não
 * existe mais — o §3 do prompt 06 pede consistência entre referências.
 */
function excluirTarefa(estado: EstadoDominio, id: string, ctx: Contexto): ResultadoAcao {
  const alvo = estado.tarefas.find((t) => t.id === id);
  if (!alvo) return semMudanca(estado);
  return so(
    {
      ...estado,
      tarefas: estado.tarefas
        .filter((t) => t.id !== alvo.id)
        .map((t) =>
          t.dependeDe.includes(alvo.id)
            ? { ...t, dependeDe: t.dependeDe.filter((d) => d !== alvo.id) }
            : t,
        ),
      notas: estado.notas.filter((n) => n.tarefaId !== alvo.id),
      notificacoes: estado.notificacoes.filter((n) => n.alvoId !== alvo.id),
      historico: registrar(estado, ctx, 'excluiu', 'tarefa', alvo.id, alvo.titulo),
    },
    { texto: 'Tarefa excluída.', tom: 'info' },
  );
}

// ──────────────────────────────────────────────────────────────── eventos ────

function criarEvento(
  estado: EstadoDominio,
  campos: Partial<Evento> & Pick<Evento, 'titulo' | 'data' | 'horaInicio'>,
  ctx: Contexto,
): ResultadoAcao {
  const novo: Evento = {
    lembretes: [],
    duracaoMin: 60,
    ...campos,
    id: ctx.novoId(),
    criadoEm: paraInstante(ctx.agora),
  };
  return so(
    {
      ...estado,
      eventos: [...estado.eventos, novo],
      historico: registrar(estado, ctx, 'criou', 'evento', novo.id, novo.titulo),
    },
    { texto: 'Compromisso criado.', tom: 'ok' },
  );
}

function editarEvento(
  estado: EstadoDominio,
  id: string,
  mudancas: Partial<Evento>,
): ResultadoAcao {
  const alvo = estado.eventos.find((e) => e.id === id);
  if (!alvo) return semMudanca(estado);

  const atualizado: Evento = { ...alvo, ...mudancas, id: alvo.id };
  const mexeuNoQuando =
    ('data' in mudancas && mudancas.data !== alvo.data) ||
    ('horaInicio' in mudancas && mudancas.horaInicio !== alvo.horaInicio);
  if (mexeuNoQuando) {
    atualizado.lembretes = refazerLembretes(
      atualizado.lembretes,
      atualizado.data,
      atualizado.horaInicio,
    );
  }

  return so(
    { ...estado, eventos: estado.eventos.map((e) => (e.id === alvo.id ? atualizado : e)) },
    { texto: 'Tudo certo.', tom: 'ok' },
  );
}

function excluirEvento(estado: EstadoDominio, id: string, ctx: Contexto): ResultadoAcao {
  const alvo = estado.eventos.find((e) => e.id === id);
  if (!alvo) return semMudanca(estado);
  return so(
    {
      ...estado,
      eventos: estado.eventos.filter((e) => e.id !== alvo.id),
      notas: estado.notas.filter((n) => n.eventoId !== alvo.id),
      notificacoes: estado.notificacoes.filter((n) => n.alvoId !== alvo.id),
      historico: registrar(estado, ctx, 'excluiu', 'evento', alvo.id, alvo.titulo),
    },
    { texto: 'Compromisso excluído.', tom: 'info' },
  );
}

// ─────────────────────────────────────────────────────────────── projetos ────

function criarProjeto(
  estado: EstadoDominio,
  campos: Partial<Projeto> & Pick<Projeto, 'nome'>,
  ctx: Contexto,
): ResultadoAcao {
  const novo: Projeto = {
    status: 'ativo',
    ...campos,
    id: ctx.novoId(),
    criadoEm: paraInstante(ctx.agora),
  };
  return so(
    {
      ...estado,
      projetos: [...estado.projetos, novo],
      historico: registrar(estado, ctx, 'criou', 'projeto', novo.id, novo.nome),
    },
    { texto: 'Projeto criado.', tom: 'ok' },
  );
}

function editarProjeto(
  estado: EstadoDominio,
  id: string,
  mudancas: Partial<Projeto>,
  ctx: Contexto,
): ResultadoAcao {
  const alvo = estado.projetos.find((p) => p.id === id);
  if (!alvo) return semMudanca(estado);
  return comConquistas(
    {
      ...estado,
      projetos: estado.projetos.map((p) =>
        p.id === alvo.id ? { ...p, ...mudancas, id: p.id } : p,
      ),
    },
    ctx,
    { texto: 'Projeto atualizado.', tom: 'ok' },
  );
}

/**
 * Excluir projeto NÃO apaga as tarefas dele. Apagar trabalho junto com a pasta
 * é a forma mais rápida de perder dado sem querer — as tarefas ficam, soltas,
 * e a pessoa decide o que fazer com elas.
 */
function excluirProjeto(estado: EstadoDominio, id: string, ctx: Contexto): ResultadoAcao {
  const alvo = estado.projetos.find((p) => p.id === id);
  if (!alvo) return semMudanca(estado);
  const soltas = estado.tarefas.filter((t) => t.projetoId === alvo.id).length;

  return so(
    {
      ...estado,
      projetos: estado.projetos.filter((p) => p.id !== alvo.id),
      tarefas: estado.tarefas.map((t) => {
        if (t.projetoId !== alvo.id) return t;
        const semProjeto = { ...t };
        delete semProjeto.projetoId;
        return semProjeto;
      }),
      notas: estado.notas.filter((n) => n.projetoId !== alvo.id),
      historico: registrar(estado, ctx, 'excluiu', 'projeto', alvo.id, alvo.nome),
    },
    {
      texto:
        soltas === 0
          ? 'Projeto excluído.'
          : `Projeto excluído. ${soltas === 1 ? 'A tarefa dele ficou' : `As ${soltas} tarefas dele ficaram`} na sua lista.`,
      tom: 'info',
    },
  );
}

// ────────────────────────────────────────────────────────────────── inbox ────

function adicionarInbox(estado: EstadoDominio, texto: string, ctx: Contexto): ResultadoAcao {
  const item = { id: ctx.novoId(), texto, criadoEm: paraInstante(ctx.agora) };
  return so({ ...estado, inbox: [...estado.inbox, item] }, { texto: 'Anotado.', tom: 'ok' });
}

function removerInbox(estado: EstadoDominio, id: string, ctx: Contexto): ResultadoAcao {
  const item = estado.inbox.find((i) => i.id === id);
  if (!item) return semMudanca(estado);
  return comConquistas(
    {
      ...estado,
      inbox: estado.inbox.filter((i) => i.id !== item.id),
      historico: registrar(estado, ctx, 'excluiu', 'item_inbox', item.id, item.texto),
    },
    ctx,
  );
}

/** O caminho do §18: capturar rápido agora, organizar depois. */
function inboxParaTarefa(
  estado: EstadoDominio,
  id: string,
  campos: Partial<Tarefa>,
  ctx: Contexto,
): ResultadoAcao {
  const item = estado.inbox.find((i) => i.id === id);
  if (!item) return semMudanca(estado);

  const nova: Tarefa = {
    titulo: item.texto,
    status: 'pendente',
    lembretes: [],
    dependeDe: [],
    tags: [],
    adiamentos: [],
    ...campos,
    id: ctx.novoId(),
    criadaEm: paraInstante(ctx.agora),
  };

  return comConquistas(
    {
      ...estado,
      inbox: estado.inbox.filter((i) => i.id !== item.id),
      tarefas: [...estado.tarefas, nova],
      historico: [
        ...registrar(estado, ctx, 'criou', 'tarefa', nova.id, nova.titulo),
        {
          id: ctx.novoId(),
          acao: 'excluiu',
          entidadeTipo: 'item_inbox',
          entidadeId: item.id,
          em: paraInstante(ctx.agora),
          resumo: item.texto,
        },
      ],
    },
    ctx,
    { texto: 'Virou tarefa.', tom: 'ok' },
  );
}

// ────────────────────────────────────────────────────── notas e datas ────

function criarNota(
  estado: EstadoDominio,
  campos: Partial<Nota> & Pick<Nota, 'texto'>,
  ctx: Contexto,
): ResultadoAcao {
  const nova: Nota = { ...campos, id: ctx.novoId(), criadaEm: paraInstante(ctx.agora) };
  return so({ ...estado, notas: [...estado.notas, nova] }, { texto: 'Nota salva.', tom: 'ok' });
}

function editarNota(
  estado: EstadoDominio,
  id: string,
  texto: string,
  ctx: Contexto,
): ResultadoAcao {
  return so(
    {
      ...estado,
      notas: estado.notas.map((n) =>
        n.id === id ? { ...n, texto, atualizadaEm: paraInstante(ctx.agora) } : n,
      ),
    },
    { texto: 'Nota salva.', tom: 'ok' },
  );
}

function criarDataImportante(
  estado: EstadoDominio,
  campos: Pick<DataImportante, 'titulo' | 'data'> & Partial<DataImportante>,
  ctx: Contexto,
): ResultadoAcao {
  const nova: DataImportante = {
    anual: true,
    avisarDiasAntes: [0, 1, 7],
    notificar: true,
    tipo: 'pessoal',
    ...campos,
    id: ctx.novoId(),
  };
  return so(
    { ...estado, datasImportantes: [...estado.datasImportantes, nova] },
    { texto: 'Data guardada.', tom: 'ok' },
  );
}

// ─────────────────────────────────────────────────────────── notificações ────

function marcarLida(estado: EstadoDominio, id: string, ctx: Contexto): ResultadoAcao {
  return so({
    ...estado,
    notificacoes: estado.notificacoes.map((n) =>
      n.id === id && !n.lidaEm ? { ...n, lidaEm: paraInstante(ctx.agora) } : n,
    ),
  });
}

/**
 * Carimba o que o sistema operacional já mostrou.
 *
 * Sem esse carimbo, toda abertura do app entregaria de novo o mesmo aviso —
 * o §20.13 proíbe exatamente essa repetição.
 */
function marcarEntregue(estado: EstadoDominio, ids: string[], ctx: Contexto): ResultadoAcao {
  const alvos = new Set(ids);
  if (alvos.size === 0) return semMudanca(estado);
  let mudou = false;
  const atualizadas = estado.notificacoes.map((n) => {
    if (!alvos.has(n.id) || n.entregueEm) return n;
    mudou = true;
    return { ...n, entregueEm: paraInstante(ctx.agora) };
  });
  return mudou ? so({ ...estado, notificacoes: atualizadas }) : semMudanca(estado);
}

/** Roda o motor e grava só o que ainda não existe. */
function sincronizarNotificacoes(estado: EstadoDominio, ctx: Contexto): ResultadoAcao {
  const candidatas = avaliar({ estado, agora: ctx.agora });
  const { criar } = mesclar(estado.notificacoes, candidatas, ctx.novoId);
  if (criar.length === 0) return semMudanca(estado);
  return so({ ...estado, notificacoes: [...estado.notificacoes, ...criar] });
}

// ─────────────────────────────────────────────────────────────────── foco ────

function iniciarFoco(
  estado: EstadoDominio,
  minutos: number,
  tarefaId: string | undefined,
  ctx: Contexto,
): ResultadoAcao {
  const sessao: SessaoFoco = {
    id: ctx.novoId(),
    inicio: paraInstante(ctx.agora),
    duracaoMin: minutos,
    concluida: false,
    ...(tarefaId ? { tarefaId } : {}),
  };
  return so({ ...estado, sessoesFoco: [...estado.sessoesFoco, sessao] });
}

function concluirFoco(estado: EstadoDominio, sessaoId: string, ctx: Contexto): ResultadoAcao {
  const sessao = estado.sessoesFoco.find((s) => s.id === sessaoId);
  if (!sessao || sessao.concluida) return semMudanca(estado);

  // o tempo REAL, medido do início até agora — não o que foi pedido
  const minutosReais = Math.max(
    1,
    Math.round((ctx.agora.getTime() - new Date(sessao.inicio).getTime()) / 60_000),
  );

  return comConquistas(
    {
      ...estado,
      sessoesFoco: estado.sessoesFoco.map((s) =>
        s.id === sessao.id
          ? { ...s, fim: paraInstante(ctx.agora), duracaoMin: minutosReais, concluida: true }
          : s,
      ),
      historico: registrar(estado, ctx, 'sessao_foco', 'sessao_foco', sessao.id, `${minutosReais} min`),
    },
    ctx,
    { texto: 'Sessão concluída.', tom: 'ok' },
  );
}

// ────────────────────────────────────────────────────── perfil e agenda ────

/**
 * Aplica a proposta de "organizar meu dia" — e SÓ depois da confirmação.
 * O §14 do prompt 04 é explícito: nunca alterar automaticamente.
 */
function aplicarOrganizacao(
  estado: EstadoDominio,
  proposta: PropostaDeDia,
  ctx: Contexto,
): ResultadoAcao {
  const horarios = new Map(proposta.encaixes.map((e) => [e.tarefaId, e.horario]));
  if (horarios.size === 0) return semMudanca(estado);

  return comConquistas(
    {
      ...estado,
      tarefas: estado.tarefas.map((t) =>
        horarios.has(t.id) ? { ...t, horario: horarios.get(t.id)!, data: proposta.data } : t,
      ),
    },
    ctx,
    {
      texto:
        horarios.size === 1
          ? 'Uma tarefa entrou na agenda.'
          : `${horarios.size} tarefas entraram na agenda.`,
      tom: 'ok',
    },
  );
}

// ───────────────────────────────────────────────────────── o despachante ────

/**
 * O mapa de tudo o que o produto sabe fazer.
 *
 * Cada linha aponta para uma função nomeada logo acima. Ler o que uma ação faz
 * é abrir a função dela — não rolar por vinte casos que não interessam.
 */
export function aplicar(estado: EstadoDominio, comando: Comando, ctx: Contexto): ResultadoAcao {
  switch (comando.tipo) {
    // tarefas
    case 'criar-tarefa': return criarTarefa(estado, comando.tarefa, ctx);
    case 'editar-tarefa': return editarTarefa(estado, comando.id, comando.mudancas, ctx);
    case 'concluir-tarefa': return concluirTarefa(estado, comando.id, ctx);
    case 'reabrir-tarefa': return reabrirTarefa(estado, comando.id, ctx);
    case 'adiar-tarefa': return adiarTarefa(estado, comando.id, comando.para, ctx);
    case 'arquivar-tarefa': return arquivarTarefa(estado, comando.id, ctx);
    case 'excluir-tarefa': return excluirTarefa(estado, comando.id, ctx);

    // compromissos
    case 'criar-evento': return criarEvento(estado, comando.evento, ctx);
    case 'editar-evento': return editarEvento(estado, comando.id, comando.mudancas);
    case 'excluir-evento': return excluirEvento(estado, comando.id, ctx);

    // projetos
    case 'criar-projeto': return criarProjeto(estado, comando.projeto, ctx);
    case 'editar-projeto': return editarProjeto(estado, comando.id, comando.mudancas, ctx);
    case 'excluir-projeto': return excluirProjeto(estado, comando.id, ctx);

    // caixa de entrada
    case 'adicionar-inbox': return adicionarInbox(estado, comando.texto, ctx);
    case 'remover-inbox': return removerInbox(estado, comando.id, ctx);
    case 'inbox-para-tarefa': return inboxParaTarefa(estado, comando.id, comando.tarefa, ctx);

    // notas e datas importantes
    case 'criar-nota': return criarNota(estado, comando.nota, ctx);
    case 'editar-nota': return editarNota(estado, comando.id, comando.texto, ctx);
    case 'excluir-nota':
      return so(
        { ...estado, notas: estado.notas.filter((n) => n.id !== comando.id) },
        { texto: 'Nota excluída.', tom: 'info' },
      );
    case 'criar-data-importante': return criarDataImportante(estado, comando.data, ctx);
    case 'excluir-data-importante':
      return so(
        {
          ...estado,
          datasImportantes: estado.datasImportantes.filter((d) => d.id !== comando.id),
        },
        { texto: 'Data removida.', tom: 'info' },
      );

    // avisos
    case 'notificacao-lida': return marcarLida(estado, comando.id, ctx);
    case 'notificacao-adiada':
      return so(
        {
          ...estado,
          notificacoes: estado.notificacoes.map((n) =>
            n.id === comando.id ? { ...n, adiadaPara: comando.ate } : n,
          ),
        },
        { texto: 'Aviso adiado.', tom: 'info' },
      );
    case 'notificacao-dispensada':
      return so({
        ...estado,
        notificacoes: estado.notificacoes.map((n) =>
          n.id === comando.id ? { ...n, dispensadaEm: paraInstante(ctx.agora) } : n,
        ),
      });
    case 'notificacao-entregue': return marcarEntregue(estado, comando.ids, ctx);
    case 'notificacoes-todas-lidas':
      return so({
        ...estado,
        notificacoes: estado.notificacoes.map((n) =>
          n.lidaEm ? n : { ...n, lidaEm: paraInstante(ctx.agora) },
        ),
      });
    case 'sincronizar-notificacoes': return sincronizarNotificacoes(estado, ctx);

    // modo foco
    case 'iniciar-foco': return iniciarFoco(estado, comando.minutos, comando.tarefaId, ctx);
    case 'concluir-foco': return concluirFoco(estado, comando.sessaoId, ctx);
    /** Sessão abandonada some: não vira estatística nem conquista. */
    case 'cancelar-foco':
      return so({
        ...estado,
        sessoesFoco: estado.sessoesFoco.filter((s) => s.id !== comando.sessaoId),
      });

    // perfil e agenda
    case 'atualizar-perfil':
      return so(
        {
          ...estado,
          perfil: {
            ...estado.perfil,
            ...comando.mudancas,
            id: estado.perfil.id,
            atualizadoEm: paraInstante(ctx.agora),
          },
        },
        { texto: 'Tudo certo.', tom: 'ok' },
      );
    case 'aplicar-organizacao': return aplicarOrganizacao(estado, comando.proposta, ctx);

    default: {
      // comando novo no tipo e não aqui: o TypeScript acusa nesta linha
      const _exaustivo: never = comando;
      void _exaustivo;
      return semMudanca(estado);
    }
  }
}

// ──────────────────────────────────────────────────────────────── extras ────

/** Atalho: aplica vários comandos em sequência, acumulando os avisos. */
export function aplicarVarios(
  estado: EstadoDominio,
  comandos: Comando[],
  ctx: Contexto,
): ResultadoAcao {
  let atual = estado;
  const avisos: Aviso[] = [];
  const conquistas: DefinicaoConquista[] = [];
  for (const c of comandos) {
    const r = aplicar(atual, c, ctx);
    atual = r.estado;
    avisos.push(...r.avisos);
    conquistas.push(...r.conquistas);
  }
  return { estado: atual, avisos, conquistas };
}

/**
 * Poda o histórico. Chamado no arranque, não a cada ação — é a única coleção
 * que cresce sem teto (ver `DIAS_DE_HISTORICO` no repositório).
 */
export function podarHistorico(
  estado: EstadoDominio,
  agora: Date,
  diasParaManter: number,
): EstadoDominio {
  const limite = dataDe(agora);
  const antigos = estado.historico.filter(
    (h) => diasEntre(dataDoInstante(h.em), limite) > diasParaManter,
  );
  if (antigos.length === 0) return estado;
  const idsAntigos = new Set(antigos.map((h) => h.id));
  return { ...estado, historico: estado.historico.filter((h) => !idsAntigos.has(h.id)) };
}

/** Reexportado para quem só quer a proposta, sem aplicar. */
export { organizarMeuDia };
