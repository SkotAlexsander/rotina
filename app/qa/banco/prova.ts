/**
 * O MESMO contrato do repositório, rodando contra o IndexedDB de verdade.
 *
 * Os testes do Vitest provam o contrato na implementação em memória — o que
 * garante que as REGRAS estão certas, e nada sobre a implementação que a Marina
 * vai realmente usar. Transação, clonagem estruturada, `onupgradeneeded`,
 * atomicidade: nada disso existe fora do navegador.
 *
 * Este arquivo fecha esse buraco. É carregado pelo `qa/banco.mjs`, que sobe o
 * Vite e abre a página num Chromium.
 */

import { RepositorioIndexedDB, pedirArmazenamentoPersistente, espacoUsado } from '../../src/dados/indexeddb';
import { NOMES_COLECOES } from '../../src/dados/repositorio';
import { estadoInicial } from '../../src/dados/semente';
import { paraJSON, lerEnvelope } from '../../src/dados/transferencia';
import type { EstadoDominio, Tarefa } from '../../src/nucleo/tipos';

type Achado = { nome: string; passou: boolean; detalhe?: string };
const achados: Achado[] = [];

function conferir(nome: string, passou: boolean, detalhe = ''): void {
  achados.push({ nome, passou, ...(detalhe ? { detalhe } : {}) });
}

const tarefaDeProva = (id: string, titulo: string): Tarefa => ({
  id, titulo, status: 'pendente', lembretes: [], dependeDe: [], tags: [],
  adiamentos: [], criadaEm: '2026-08-14T09:00:00.000Z',
});

let contador = 0;
const novoId = () => `id-${++contador}`;

async function rodar(): Promise<void> {
  // banco próprio por execução: a prova nunca encosta nos dados de ninguém
  const nomeDoBanco = `prova-contrato-${Date.now()}`;

  try {
    const repo = new RepositorioIndexedDB(nomeDoBanco);
    await repo.abrir();
    conferir('abre o banco e cria a estrutura', true);

    // abrir de novo é inofensivo
    await repo.abrir();
    conferir('abrir duas vezes não quebra', true);

    // ── perfil e carga inicial ──────────────────────────────────────────
    const inicial: EstadoDominio = estadoInicial(novoId, new Date().toISOString());
    inicial.perfil.nome = 'Marina';
    await repo.substituirTudo(inicial);

    const lido = await repo.carregarTudo();
    conferir('grava e lê o perfil', lido.perfil.nome === 'Marina', `nome=${lido.perfil.nome}`);
    conferir(
      'as categorias iniciais sobreviveram',
      lido.categorias.length === inicial.categorias.length,
      `${lido.categorias.length} de ${inicial.categorias.length}`,
    );

    // ── salvar e substituir por id ──────────────────────────────────────
    await repo.salvar('tarefas', [tarefaDeProva('t1', 'antes')]);
    await repo.salvar('tarefas', [tarefaDeProva('t1', 'depois')]);
    const apos = await repo.carregarTudo();
    conferir(
      'salvar com o mesmo id substitui, não duplica',
      apos.tarefas.length === 1 && apos.tarefas[0]?.titulo === 'depois',
      `${apos.tarefas.length} tarefa(s), título="${apos.tarefas[0]?.titulo}"`,
    );

    // ── clonagem estruturada: mutar depois não afeta o banco ────────────
    const t = tarefaDeProva('t2', 'original');
    await repo.salvar('tarefas', [t]);
    t.titulo = 'mexido por fora';
    const depoisDeMutar = await repo.carregarTudo();
    conferir(
      'mutar o objeto depois de salvar não muda o banco',
      depoisDeMutar.tarefas.find((x) => x.id === 't2')?.titulo === 'original',
    );

    // ── remover ─────────────────────────────────────────────────────────
    await repo.remover('tarefas', ['t1', 'nao-existe']);
    const aposRemover = await repo.carregarTudo();
    conferir(
      'remover ignora id inexistente, em silêncio',
      aposRemover.tarefas.length === 1 && aposRemover.tarefas[0]?.id === 't2',
    );

    // ── vetor vazio ─────────────────────────────────────────────────────
    await repo.salvar('tarefas', []);
    await repo.remover('tarefas', []);
    conferir('salvar e remover vetor vazio não é erro', true);

    // ── toda coleção declarada existe mesmo no banco ────────────────────
    let todasGravaveis = true;
    let colecaoQueFalhou = '';
    for (const nome of NOMES_COLECOES) {
      try {
        await repo.salvar(nome, [{ id: `x-${nome}` } as never]);
      } catch (e) {
        todasGravaveis = false;
        colecaoQueFalhou = `${nome}: ${String(e)}`;
        break;
      }
    }
    conferir('toda coleção declarada existe no banco', todasGravaveis, colecaoQueFalhou);

    // ── persistência de verdade: fechar, reabrir, conferir ──────────────
    repo.fechar();
    const outro = new RepositorioIndexedDB(nomeDoBanco);
    await outro.abrir();
    const depoisDeFechar = await outro.carregarTudo();
    conferir(
      'os dados sobrevivem a fechar e reabrir o banco',
      depoisDeFechar.perfil.nome === 'Marina' &&
        depoisDeFechar.tarefas.some((x) => x.id === 't2'),
    );

    // ── substituirTudo é atômico e troca o conteúdo inteiro ────────────
    const novo = estadoInicial(novoId, new Date().toISOString());
    novo.perfil.nome = 'Outra pessoa';
    novo.tarefas = [tarefaDeProva('nova', 'só esta')];
    await outro.substituirTudo(novo);
    const aposTrocar = await outro.carregarTudo();
    conferir(
      'substituirTudo troca o conteúdo inteiro',
      aposTrocar.tarefas.length === 1 &&
        aposTrocar.tarefas[0]?.id === 'nova' &&
        aposTrocar.perfil.nome === 'Outra pessoa',
      `${aposTrocar.tarefas.length} tarefa(s)`,
    );

    // ── a volta completa de exportar e importar, com dado real ─────────
    const json = paraJSON(aposTrocar, new Date());
    const relido = lerEnvelope(json);
    conferir('exportar e importar preserva os dados', relido.ok && relido.estado.tarefas.length === 1);
    if (relido.ok) {
      await outro.substituirTudo(relido.estado);
      const restaurado = await outro.carregarTudo();
      conferir(
        'o estado importado grava de volta sem perda',
        restaurado.tarefas.length === 1 && restaurado.perfil.nome === 'Outra pessoa',
      );
    }

    // ── apagar tudo ─────────────────────────────────────────────────────
    await outro.apagarTudo();
    let recusouDepoisDeApagar = false;
    try {
      await outro.carregarTudo();
    } catch {
      recusouDepoisDeApagar = true;
    }
    conferir('apagar tudo apaga inclusive o perfil', recusouDepoisDeApagar);

    outro.fechar();

    // ── capacidades do navegador (informativo, não é falha) ────────────
    const persistente = await pedirArmazenamentoPersistente();
    const espaco = await espacoUsado();
    achados.push({
      nome: 'INFORMATIVO · armazenamento persistente',
      passou: true,
      detalhe: `suportado=${persistente.suportado} concedido=${persistente.concedido}`,
    });
    achados.push({
      nome: 'INFORMATIVO · cota',
      passou: true,
      detalhe: espaco
        ? `${(espaco.usadoBytes / 1024).toFixed(1)} KB de ${(espaco.cotaBytes / 1024 / 1024).toFixed(0)} MB`
        : 'o navegador não informa',
    });

    // limpa o banco da prova
    indexedDB.deleteDatabase(nomeDoBanco);
  } catch (e) {
    conferir('a prova rodou até o fim', false, String(e));
  }

  const falhas = achados.filter((a) => !a.passou);
  const texto = achados
    .map((a) => `${a.passou ? 'OK   ' : 'FALHA'} · ${a.nome}${a.detalhe ? ' · ' + a.detalhe : ''}`)
    .join('\n');

  const saida = document.getElementById('saida');
  if (saida) saida.textContent = texto;

  (window as unknown as Record<string, unknown>)['__resultado'] = {
    achados,
    falhas: falhas.length,
    texto,
  };
}

void rodar();
