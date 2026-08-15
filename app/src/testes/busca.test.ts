import { describe, it, expect } from 'vitest';
import { buscar, normalizarParaBusca, agruparPorTipo, MINIMO_DE_CARACTERES } from '@nucleo/busca';
import { paraInstante } from '@nucleo/datas';
import { estado, tarefa, evento, em } from './ajudantes';

const HOJE = '2026-08-14';
const AGORA = paraInstante(em(HOJE, '10:00'));

const titulos = (a: ReturnType<typeof buscar>) => a.map((x) => x.titulo);

describe('normalização', () => {
  it('tira acento e caixa', () => {
    expect(normalizarParaBusca('Fisiologia')).toBe('fisiologia');
    expect(normalizarParaBusca('ANATOMIA')).toBe('anatomia');
    expect(normalizarParaBusca('Revisão')).toBe('revisao');
    expect(normalizarParaBusca('Cirúrgico')).toBe('cirurgico');
    expect(normalizarParaBusca('Ação')).toBe('acao');
  });

  it('preserva o resto do texto', () => {
    expect(normalizarParaBusca('  Prova 2 — Cap. 3  ')).toBe('prova 2 — cap. 3');
  });
});

describe('achar', () => {
  const base = estado({
    tarefas: [
      tarefa({ id: 't1', titulo: 'Estudar Fisiologia', data: HOJE }),
      tarefa({ id: 't2', titulo: 'Revisão de Anatomia', descricao: 'capítulo 3 do Netter' }),
      tarefa({ id: 't3', titulo: 'Comprar leite' }),
      tarefa({ id: 't4', titulo: 'Fisiologia — prova antiga', status: 'concluida', concluidaEm: AGORA }),
      tarefa({ id: 't5', titulo: 'Nada a ver', status: 'arquivada' }),
    ],
    eventos: [evento({ id: 'e1', titulo: 'Aula de Fisiologia', data: HOJE, local: 'Bloco A' })],
    projetos: [{ id: 'p1', nome: 'TCC de Fisiologia', status: 'ativo', criadoEm: AGORA }],
    notas: [{ id: 'n1', texto: 'Lembrar: fisiologia renal cai na prova', criadaEm: AGORA }],
    inbox: [{ id: 'i1', texto: 'ver vídeo de fisiologia', criadoEm: AGORA }],
  });

  it('acha em todas as áreas de uma vez', () => {
    const r = buscar(base, 'fisiologia', HOJE);
    expect(new Set(r.map((a) => a.tipo))).toEqual(
      new Set(['tarefa', 'evento', 'projeto', 'nota', 'inbox']),
    );
  });

  it('acha sem acento o que foi escrito com acento', () => {
    expect(titulos(buscar(base, 'revisao', HOJE))).toContain('Revisão de Anatomia');
    expect(titulos(buscar(base, 'REVISÃO', HOJE))).toContain('Revisão de Anatomia');
  });

  it('acha pela descrição, não só pelo título', () => {
    expect(titulos(buscar(base, 'netter', HOJE))).toContain('Revisão de Anatomia');
  });

  it('todas as palavras precisam bater, em qualquer ordem', () => {
    expect(titulos(buscar(base, 'anatomia revisao', HOJE))).toContain('Revisão de Anatomia');
    expect(titulos(buscar(base, 'revisao anatomia', HOJE))).toContain('Revisão de Anatomia');
    expect(titulos(buscar(base, 'anatomia leite', HOJE))).toHaveLength(0);
  });

  it('não devolve o que está arquivado', () => {
    expect(titulos(buscar(base, 'nada a ver', HOJE))).toHaveLength(0);
  });

  it('termo curto demais não lista o banco inteiro', () => {
    expect(buscar(base, 'f', HOJE)).toHaveLength(0);
    expect(buscar(base, '', HOJE)).toHaveLength(0);
    expect(buscar(base, ' ', HOJE)).toHaveLength(0);
    expect(MINIMO_DE_CARACTERES).toBe(2);
  });

  it('nada encontrado devolve lista vazia, não erro', () => {
    expect(buscar(base, 'xilofone', HOJE)).toEqual([]);
  });

  it('o que está aberto vem antes do que já foi concluído', () => {
    const r = buscar(base, 'fisiologia', HOJE).filter((a) => a.tipo === 'tarefa');
    const posicaoAberta = r.findIndex((a) => a.titulo === 'Estudar Fisiologia');
    const posicaoConcluida = r.findIndex((a) => a.titulo === 'Fisiologia — prova antiga');
    expect(posicaoAberta).toBeLessThan(posicaoConcluida);
  });

  it('marca o que está concluído, para a tela poder mostrar', () => {
    const r = buscar(base, 'prova antiga', HOJE);
    expect(r[0]?.concluido).toBe(true);
  });

  it('acha por tag', () => {
    const comTag = estado({ tarefas: [tarefa({ titulo: 'Seminário', tags: ['imunologia'] })] });
    expect(titulos(buscar(comTag, 'imunologia', HOJE))).toEqual(['Seminário']);
  });

  it('agrupa por tipo mantendo a ordem interna', () => {
    const grupos = agruparPorTipo(buscar(base, 'fisiologia', HOJE));
    expect(grupos.map((g) => g.tipo)).toEqual(['tarefa', 'evento', 'projeto', 'nota', 'inbox']);
    expect(grupos[0]?.itens.length).toBeGreaterThan(1);
  });

  it('estado vazio não quebra', () => {
    expect(buscar(estado(), 'qualquer coisa', HOJE)).toEqual([]);
  });
});
