/**
 * O estado da primeira abertura.
 *
 * O que entra aqui é só o que a pessoa precisaria criar antes de conseguir usar
 * o app — categorias e as preferências padrão. **Nenhuma tarefa de exemplo,
 * nenhum projeto de mentira.** Dado falso vira dado real esquecido no meio do
 * verdadeiro, e é a diferença entre um app pessoal e uma demonstração.
 */

import type { Categoria, EstadoDominio, Perfil } from '@nucleo/tipos';

/** Categorias iniciais do §36 do PDF, ajustadas para quem estuda medicina. */
export const CATEGORIAS_INICIAIS: Omit<Categoria, 'id'>[] = [
  { nome: 'Faculdade', icone: 'livro', cor: 'var(--info)' },
  { nome: 'Estudos', icone: 'lampada', cor: 'var(--cor)' },
  { nome: 'Plantão', icone: 'pulso', cor: 'var(--urgente)' },
  { nome: 'Pessoal', icone: 'coracao', cor: 'var(--realce)' },
  { nome: 'Saúde', icone: 'folha', cor: 'var(--sucesso)' },
  { nome: 'Casa', icone: 'casa', cor: 'var(--normal)' },
];

export function perfilPadrao(id: string, agora: string): Perfil {
  return {
    id,
    nome: '',
    criadoEm: agora,
    atualizadoEm: agora,
    preferencias: {
      tema: 'sistema',
      usarNome: true,
      mostrarIdadeNoAniversario: false,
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
      silencio: {
        ativo: true,
        inicio: '22:00',
        fim: '07:00',
        diasSemana: [],
        // um compromisso que começa às 07:15 precisa poder avisar às 06:45
        excecoes: ['compromisso'],
      },
    },
  };
}

export function estadoInicial(novoId: () => string, agora: string): EstadoDominio {
  return {
    perfil: perfilPadrao(novoId(), agora),
    tarefas: [],
    eventos: [],
    projetos: [],
    categorias: CATEGORIAS_INICIAIS.map((c) => ({ ...c, id: novoId() })),
    notas: [],
    inbox: [],
    notificacoes: [],
    conquistas: [],
    datasImportantes: [],
    sessoesFoco: [],
    historico: [],
  };
}

/** A primeira abertura é a que ainda não tem nome no perfil. */
export function precisaDeOnboarding(estado: EstadoDominio): boolean {
  return estado.perfil.nome.trim() === '';
}
