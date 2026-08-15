/**
 * As entidades do produto.
 *
 * Convenções que valem em todo o arquivo (ver ADR-004):
 *   Data      texto 'AAAA-MM-DD'   — data do calendário, nunca um instante
 *   Hora      texto 'HH:MM'        — 24h
 *   Instante  texto ISO completo   — quando algo aconteceu de fato
 *   duração   minutos inteiros
 *   id        crypto.randomUUID()  — nunca Date.now(), que colide
 */

/** Data do calendário no formato 'AAAA-MM-DD'. */
export type Data = string;
/** Horário no formato 'HH:MM', 24h. */
export type Hora = string;
/** Instante completo em ISO 8601, com fuso. */
export type Instante = string;
export type Id = string;

// ─────────────────────────────────────────────────────────────── escalas ────

/** "Quanto isso importa?" — §8 do 04_FUNCIONALIDADE */
export const IMPORTANCIAS = ['baixa', 'media', 'alta', 'muito_alta'] as const;
export type Importancia = (typeof IMPORTANCIAS)[number];

/** "O que acontece se eu não fizer?" — §9 do 04_FUNCIONALIDADE */
export const GRAVIDADES = ['normal', 'atencao', 'critica', 'urgente'] as const;
export type Gravidade = (typeof GRAVIDADES)[number];

/** "O que deve vir primeiro?" — sugerida pelo sistema, decidida pela pessoa. §10 */
export const PRIORIDADES = ['normal', 'importante', 'urgente'] as const;
export type Prioridade = (typeof PRIORIDADES)[number];

export const STATUS_TAREFA = ['pendente', 'em_andamento', 'concluida', 'arquivada'] as const;
export type StatusTarefa = (typeof STATUS_TAREFA)[number];

export const STATUS_PROJETO = ['ativo', 'pausado', 'concluido', 'arquivado'] as const;
export type StatusProjeto = (typeof STATUS_PROJETO)[number];

/**
 * "Atrasada" NÃO é status armazenado: é uma leitura do prazo contra o dia de
 * hoje. Guardar como status obriga alguém a varrer o banco à meia-noite pra
 * corrigir — e a primeira vez que o app não abrir naquele dia, o dado mente.
 */
export type SituacaoTarefa = StatusTarefa | 'atrasada';

export const TIPOS_NOTIFICACAO = [
  'lembrete',
  'compromisso',
  'prazo',
  'atraso',
  'acumulo',
  'conflito',
  'planejamento',
  'revisao',
  'conquista',
  'aniversario',
  'resumo',
] as const;
export type TipoNotificacao = (typeof TIPOS_NOTIFICACAO)[number];

/** §20.4 do 04: a prioridade visual da notificação reflete o contexto. */
export const NIVEIS_NOTIFICACAO = ['baixa', 'media', 'alta', 'critica'] as const;
export type NivelNotificacao = (typeof NIVEIS_NOTIFICACAO)[number];

export type AlvoTipo = 'tarefa' | 'evento' | 'projeto' | 'data_importante';

// ────────────────────────────────────────────────────────────── entidades ────

export interface Recorrencia {
  tipo: 'diaria' | 'semanal' | 'mensal' | 'dias_semana' | 'personalizada';
  /** a cada N dias/semanas/meses. 1 = toda vez. */
  intervalo: number;
  /** para 'dias_semana': 0=domingo … 6=sábado */
  diasSemana?: number[];
  /** para 'mensal': dia do mês. 31 cai no último dia dos meses curtos. */
  diaDoMes?: number;
  /** para quando parar. Sem isto, repete indefinidamente. */
  ate?: Data;
  /** ou pare depois de N ocorrências. */
  vezes?: number;
}

export interface Lembrete {
  id: Id;
  /** minutos antes do horário do alvo. 0 = na hora. */
  minutosAntes: number;
  /** o instante calculado em que deve disparar. Recalculado se o alvo mudar. */
  disparaEm: Instante | null;
  status: 'agendado' | 'disparado' | 'cancelado';
  /** true quando foi o sistema que sugeriu, não a pessoa. §20 do 04 */
  sugeridoPeloSistema?: boolean;
}

export interface Adiamento {
  em: Instante;
  de: Data | null;
  para: Data | null;
}

export interface Tarefa {
  id: Id;
  titulo: string;
  descricao?: string;
  categoriaId?: Id;
  projetoId?: Id;

  importancia?: Importancia;
  gravidade?: Gravidade;
  /** definida na mão pela pessoa; quando existe, vence a sugestão. */
  prioridadeManual?: Prioridade;

  status: StatusTarefa;
  data?: Data;
  horario?: Hora;
  duracaoMin?: number;

  lembretes: Lembrete[];
  recorrencia?: Recorrencia;
  /** ids de tarefas que precisam terminar antes desta. §17 do 04 */
  dependeDe: Id[];
  tags: string[];

  criadaEm: Instante;
  concluidaEm?: Instante;
  /** §22 do 04: adiar não é falha, mas fica registrado. */
  adiamentos: Adiamento[];
  /** quando nasce de uma repetição, aponta pra tarefa que a gerou. */
  origemRecorrenteId?: Id;
}

export interface Evento {
  id: Id;
  titulo: string;
  descricao?: string;
  data: Data;
  horaInicio: Hora;
  duracaoMin: number;
  local?: string;
  lembretes: Lembrete[];
  recorrencia?: Recorrencia;
  criadoEm: Instante;
}

export interface Projeto {
  id: Id;
  nome: string;
  descricao?: string;
  status: StatusProjeto;
  prazo?: Data;
  criadoEm: Instante;
  /** progresso NÃO mora aqui: é derivado das tarefas (§3 do prompt 06). */
}

export interface Categoria {
  id: Id;
  nome: string;
  icone: string;
  cor: string;
}

export interface Nota {
  id: Id;
  texto: string;
  tarefaId?: Id;
  projetoId?: Id;
  eventoId?: Id;
  criadaEm: Instante;
  atualizadaEm?: Instante;
}

export interface ItemInbox {
  id: Id;
  texto: string;
  criadoEm: Instante;
}

export interface Notificacao {
  id: Id;
  tipo: TipoNotificacao;
  nivel: NivelNotificacao;
  titulo: string;
  mensagem: string;
  agendadaPara: Instante;
  alvoTipo?: AlvoTipo;
  alvoId?: Id;
  lidaEm?: Instante;
  adiadaPara?: Instante;
  dispensadaEm?: Instante;
  /** entregue pelo sistema operacional (nível 2 ou 3 do ADR-003). */
  entregueEm?: Instante;
  /**
   * Chave estável do conteúdo. Duas notificações com a mesma chave são a
   * mesma notificação — é o que impede a série de avisos repetidos que o
   * §20.13 do 04 proíbe.
   */
  chave: string;
}

export interface Conquista {
  id: Id;
  nome: string;
  descricao: string;
  icone: string;
  desbloqueadaEm?: Instante;
}

export interface DataImportante {
  id: Id;
  titulo: string;
  /** 'AAAA-MM-DD'. Para datas que se repetem todo ano, o ano é o de origem. */
  data: Data;
  tipo: 'aniversario' | 'academica' | 'pessoal' | 'outra';
  descricao?: string;
  /** repete todo ano na mesma data (dia e mês). */
  anual: boolean;
  /** dias de antecedência para avisar: [0], [0,1], [0,1,3,7]… §28 do PDF */
  avisarDiasAntes: number[];
  notificar: boolean;
}

export interface SessaoFoco {
  id: Id;
  tarefaId?: Id;
  inicio: Instante;
  fim?: Instante;
  duracaoMin: number;
  concluida: boolean;
}

export interface RegistroHistorico {
  id: Id;
  acao:
    | 'criou'
    | 'concluiu'
    | 'reabriu'
    | 'adiou'
    | 'reagendou'
    | 'excluiu'
    | 'arquivou'
    | 'desbloqueou_conquista'
    | 'sessao_foco';
  entidadeTipo: AlvoTipo | 'conquista' | 'sessao_foco' | 'item_inbox';
  entidadeId: Id;
  em: Instante;
  /** o mínimo pra reconstituir o que aconteceu, sem copiar a entidade inteira. */
  resumo?: string;
}

// ─────────────────────────────────────────────────── perfil e preferências ────

export interface HorarioSilencio {
  ativo: boolean;
  /** pode cruzar a meia-noite: 22:00 → 07:00 é válido. */
  inicio: Hora;
  fim: Hora;
  /** 0=domingo … 6=sábado. Vazio = todos os dias. */
  diasSemana: number[];
  /** tipos que passam mesmo no silêncio. */
  excecoes: TipoNotificacao[];
}

export interface ConfigNotificacoes {
  tarefas: boolean;
  compromissos: boolean;
  lembretesInteligentes: boolean;
  alertasAtraso: boolean;
  conquistas: boolean;
  aniversarios: boolean;
  resumoDiario: boolean;
  resumoSemanal: boolean;
  /** hora do resumo do fim do dia. */
  horaResumoDiario: Hora;
  silencio: HorarioSilencio;
}

/**
 * Sons do alarme do cronômetro.
 *
 * O NOME mora aqui, no domínio, porque é preferência da pessoa e vai para o
 * banco. Como cada um soa é assunto da camada de serviço (`servicos/som.ts`), que
 * os sintetiza — o núcleo não faz barulho.
 */
export const SONS_DE_ALARME = ['sino', 'marimba', 'gota', 'sussurro', 'nenhum'] as const;
export type SomDeAlarme = (typeof SONS_DE_ALARME)[number];

export interface Preferencias {
  tema: 'claro' | 'escuro' | 'sistema';
  usarNome: boolean;
  mostrarIdadeNoAniversario: boolean;
  mostrarMensagensEspeciais: boolean;
  /** duração padrão da sessão de foco, em minutos. */
  minutosFoco: number;
  /** primeiro dia da semana: 0=domingo, 1=segunda. */
  primeiroDiaSemana: 0 | 1;
  /** o que toca quando o cronômetro chega ao fim. */
  somDoAlarme: SomDeAlarme;
  /** fundo com movimento lento no tema escuro. */
  fundoVivo: boolean;
}

export interface Perfil {
  id: Id;
  nome: string;
  nomeExibicao?: string;
  profissao?: string;
  /** data URL da foto. Fica no aparelho, como todo o resto. */
  avatar?: string;
  dataNascimento?: Data;
  preferencias: Preferencias;
  configNotificacoes: ConfigNotificacoes;
  criadoEm: Instante;
  atualizadoEm: Instante;
}

// ─────────────────────────────────────────────────────── estado completo ────

/**
 * Tudo o que o núcleo precisa saber para decidir qualquer coisa.
 * As funções do núcleo recebem isto e o instante — nunca leem o relógio,
 * nunca leem o banco. É o que as torna testáveis em qualquer data.
 */
export interface EstadoDominio {
  perfil: Perfil;
  tarefas: Tarefa[];
  eventos: Evento[];
  projetos: Projeto[];
  categorias: Categoria[];
  notas: Nota[];
  inbox: ItemInbox[];
  notificacoes: Notificacao[];
  conquistas: Conquista[];
  datasImportantes: DataImportante[];
  sessoesFoco: SessaoFoco[];
  historico: RegistroHistorico[];
}
