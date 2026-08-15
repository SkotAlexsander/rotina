/**
 * Fábricas para os testes. Existem para que cada teste diga só o que importa
 * nele — o resto vem com padrão sensato.
 */
import type { EstadoDominio, Evento, Perfil, Tarefa } from '@nucleo/tipos';
import { instanteDe } from '@nucleo/datas';

let contador = 0;
export const idDeTeste = (prefixo = 'id') => `${prefixo}-${++contador}`;

export function tarefa(campos: Partial<Tarefa> = {}): Tarefa {
  return {
    id: campos.id ?? idDeTeste('tar'),
    titulo: 'Tarefa de teste',
    status: 'pendente',
    lembretes: [],
    dependeDe: [],
    tags: [],
    adiamentos: [],
    criadaEm: '2026-08-01T09:00:00.000Z',
    ...campos,
  };
}

export function evento(campos: Partial<Evento> = {}): Evento {
  return {
    id: campos.id ?? idDeTeste('evt'),
    titulo: 'Evento de teste',
    data: '2026-08-14',
    horaInicio: '08:00',
    duracaoMin: 60,
    lembretes: [],
    criadoEm: '2026-08-01T09:00:00.000Z',
    ...campos,
  };
}

export function perfil(campos: Partial<Perfil> = {}): Perfil {
  return {
    id: 'perfil-teste',
    nome: 'Marina',
    profissao: 'Estudante MD',
    criadoEm: '2026-08-01T09:00:00.000Z',
    atualizadoEm: '2026-08-01T09:00:00.000Z',
    preferencias: {
      tema: 'sistema',
      usarNome: true,
      mostrarIdadeNoAniversario: true,
      mostrarMensagensEspeciais: true,
      minutosFoco: 25,
      primeiroDiaSemana: 1,
      somDoAlarme: 'sino',
      fundoVivo: true,
    },
    configNotificacoes: {
      tarefas: true,
      compromissos: true,
      lembretesInteligentes: true,
      alertasAtraso: true,
      conquistas: true,
      aniversarios: true,
      resumoDiario: true,
      resumoSemanal: true,
      horaResumoDiario: '20:00',
      silencio: { ativo: true, inicio: '22:00', fim: '07:00', diasSemana: [], excecoes: [] },
    },
    ...campos,
  };
}

export function estado(campos: Partial<EstadoDominio> = {}): EstadoDominio {
  return {
    perfil: perfil(),
    tarefas: [],
    eventos: [],
    projetos: [],
    categorias: [],
    notas: [],
    inbox: [],
    notificacoes: [],
    conquistas: [],
    datasImportantes: [],
    sessoesFoco: [],
    historico: [],
    ...campos,
  };
}

/** Um instante local, escrito como a pessoa fala: `em('2026-08-14', '09:30')`. */
export const em = (data: string, hora: string) => instanteDe(data, hora);
