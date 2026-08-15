import { describe, it, expect, beforeEach } from 'vitest';
import { RepositorioEmMemoria } from '@dados/memoria';
import { NOMES_COLECOES } from '@dados/repositorio';
import { estadoInicial, precisaDeOnboarding, CATEGORIAS_INICIAIS } from '@dados/semente';
import {
  montarEnvelope,
  paraJSON,
  lerEnvelope,
  nomeDoArquivo,
  descreverImportacao,
  precisaLembrarDeBackup,
  MARCA_DO_ARQUIVO,
} from '@dados/transferencia';
import { VERSAO_ESQUEMA, migrarConteudo, completarEstado } from '@dados/migracoes';
import { paraInstante } from '@nucleo/datas';
import { estado, tarefa, em } from './ajudantes';
import type { EstadoDominio } from '@nucleo/tipos';

const AGORA = em('2026-08-14', '10:00');
let n = 0;
const novoId = () => `id-${++n}`;

// ─────────────────────────────────────────────────────────── a semente ────

describe('primeira abertura', () => {
  it('nasce com categorias e sem nenhuma tarefa de mentira', () => {
    const e = estadoInicial(novoId, paraInstante(AGORA));
    expect(e.categorias).toHaveLength(CATEGORIAS_INICIAIS.length);
    expect(e.tarefas).toHaveLength(0);
    expect(e.projetos).toHaveLength(0);
    expect(e.inbox).toHaveLength(0);
  });

  it('cada categoria recebe id próprio', () => {
    const e = estadoInicial(novoId, paraInstante(AGORA));
    expect(new Set(e.categorias.map((c) => c.id)).size).toBe(e.categorias.length);
  });

  it('o silêncio já vem ligado, mas deixa compromisso passar', () => {
    const s = estadoInicial(novoId, paraInstante(AGORA)).perfil.configNotificacoes.silencio;
    expect(s.ativo).toBe(true);
    expect(s.excecoes).toContain('compromisso');
  });

  it('sem nome no perfil, o app sabe que precisa do onboarding', () => {
    const e = estadoInicial(novoId, paraInstante(AGORA));
    expect(precisaDeOnboarding(e)).toBe(true);
    e.perfil.nome = 'Marina';
    expect(precisaDeOnboarding(e)).toBe(false);
  });
});

// ────────────────────────────────────── o contrato do repositório ────

describe('o contrato do repositório (provado na implementação em memória)', () => {
  let repo: RepositorioEmMemoria;
  let inicial: EstadoDominio;

  beforeEach(async () => {
    inicial = estado({ perfil: { ...estado().perfil, nome: 'Marina' } });
    repo = new RepositorioEmMemoria(inicial);
    await repo.abrir();
  });

  it('não deixa usar antes de abrir', async () => {
    const fechado = new RepositorioEmMemoria(inicial);
    await expect(fechado.carregarTudo()).rejects.toThrow();
  });

  it('salva e lê de volta', async () => {
    const t = tarefa({ id: 't1', titulo: 'Estudar' });
    await repo.salvar('tarefas', [t]);
    const lido = await repo.carregarTudo();
    expect(lido.tarefas).toHaveLength(1);
    expect(lido.tarefas[0]?.titulo).toBe('Estudar');
  });

  it('salvar com o mesmo id substitui, não duplica', async () => {
    await repo.salvar('tarefas', [tarefa({ id: 't1', titulo: 'antes' })]);
    await repo.salvar('tarefas', [tarefa({ id: 't1', titulo: 'depois' })]);
    const lido = await repo.carregarTudo();
    expect(lido.tarefas).toHaveLength(1);
    expect(lido.tarefas[0]?.titulo).toBe('depois');
  });

  it('remover ignora id que não existe, em silêncio', async () => {
    await repo.salvar('tarefas', [tarefa({ id: 't1' })]);
    await expect(repo.remover('tarefas', ['nao-existe', 't1'])).resolves.toBeUndefined();
    expect((await repo.carregarTudo()).tarefas).toHaveLength(0);
  });

  it('mutar o objeto depois de salvar NÃO muda o que está guardado', async () => {
    const t = tarefa({ id: 't1', titulo: 'original' });
    await repo.salvar('tarefas', [t]);
    t.titulo = 'mexido por fora';
    expect((await repo.carregarTudo()).tarefas[0]?.titulo).toBe('original');
  });

  it('mutar o que foi LIDO também não muda o guardado', async () => {
    await repo.salvar('tarefas', [tarefa({ id: 't1', titulo: 'original' })]);
    const primeira = await repo.carregarTudo();
    primeira.tarefas[0]!.titulo = 'mexido por fora';
    expect((await repo.carregarTudo()).tarefas[0]?.titulo).toBe('original');
  });

  it('salvar vetor vazio não é erro', async () => {
    await expect(repo.salvar('tarefas', [])).resolves.toBeUndefined();
  });

  it('o perfil é um registro só, e substituir troca inteiro', async () => {
    await repo.salvarPerfil({ ...inicial.perfil, nome: 'Marina Alves' });
    expect((await repo.carregarTudo()).perfil.nome).toBe('Marina Alves');
  });

  it('substituirTudo troca o conteúdo inteiro', async () => {
    await repo.salvar('tarefas', [tarefa({ id: 'velha' })]);
    await repo.substituirTudo(estado({ tarefas: [tarefa({ id: 'nova' })] }));
    const lido = await repo.carregarTudo();
    expect(lido.tarefas.map((t) => t.id)).toEqual(['nova']);
  });

  it('apagar tudo apaga tudo, inclusive o perfil', async () => {
    await repo.salvar('tarefas', [tarefa({})]);
    await repo.apagarTudo();
    await expect(repo.carregarTudo()).rejects.toThrow();
  });

  it('toda coleção declarada é gravável', async () => {
    for (const nome of NOMES_COLECOES) {
      await expect(
        repo.salvar(nome, [{ id: `x-${nome}` } as never]),
      ).resolves.toBeUndefined();
    }
    const lido = await repo.carregarTudo();
    for (const nome of NOMES_COLECOES) expect(lido[nome], nome).toHaveLength(1);
  });
});

// ─────────────────────────────────────────────────────── migrações ────

describe('migrações', () => {
  it('mesma versão não mexe em nada', () => {
    const dados = { tarefas: [{ id: 'a' }] };
    const r = migrarConteudo(dados, VERSAO_ESQUEMA);
    expect(r.dados).toEqual(dados);
    expect(r.passos).toEqual([]);
  });

  it('recusa dados de uma versão mais nova, com explicação', () => {
    expect(() => migrarConteudo({}, VERSAO_ESQUEMA + 1)).toThrow(/versão mais nova/i);
  });

  it('recusa quando falta o caminho, e diz que nada foi alterado', () => {
    expect(() => migrarConteudo({}, 0, VERSAO_ESQUEMA)).toThrow(/não foram alterados/i);
  });

  it('coleção faltando vira vetor vazio, e não tela branca', () => {
    const completo = completarEstado({ perfil: { id: 'p' } });
    for (const nome of NOMES_COLECOES) expect(completo[nome], nome).toEqual([]);
  });
});

// ───────────────────────────────────────── exportar e importar ────

describe('exportar', () => {
  it('o envelope carrega marca, versão, data e o resumo por coleção', () => {
    const e = estado({ tarefas: [tarefa({}), tarefa({})] });
    const env = montarEnvelope(e, AGORA);
    expect(env.aplicativo).toBe(MARCA_DO_ARQUIVO);
    expect(env.versaoEsquema).toBe(VERSAO_ESQUEMA);
    expect(env.resumo['tarefas']).toBe(2);
    expect(env.resumo['eventos']).toBe(0);
  });

  it('o arquivo é JSON legível por gente', () => {
    const texto = paraJSON(estado({ tarefas: [tarefa({ titulo: 'Estudar Fisiologia' })] }), AGORA);
    expect(texto).toContain('Estudar Fisiologia');
    expect(texto.split('\n').length).toBeGreaterThan(10); // indentado
  });

  it('o nome do arquivo ordena por data', () => {
    expect(nomeDoArquivo(em('2026-08-14', '10:00'))).toBe('central-pessoal-2026-08-14.json');
    expect(nomeDoArquivo(em('2026-01-05', '10:00'))).toBe('central-pessoal-2026-01-05.json');
  });
});

describe('importar — o arquivo é entrada não confiável', () => {
  const exportado = (e: EstadoDominio) => paraJSON(e, AGORA);

  it('a volta completa preserva os dados', () => {
    const original = estado({
      perfil: { ...estado().perfil, nome: 'Marina' },
      tarefas: [tarefa({ id: 't1', titulo: 'Estudar' })],
    });
    const r = lerEnvelope(exportado(original));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.estado.perfil.nome).toBe('Marina');
    expect(r.estado.tarefas[0]?.titulo).toBe('Estudar');
    expect(r.avisos).toEqual([]);
  });

  it('recusa texto que não é JSON', () => {
    const r = lerEnvelope('isto não é json {{{');
    expect(r.ok).toBe(false);
    expect(!r.ok && r.erro).toBe('Este arquivo não é um backup da Central Pessoal.');
  });

  it('recusa JSON de outro aplicativo', () => {
    const r = lerEnvelope(JSON.stringify({ aplicativo: 'outra-coisa', versaoEsquema: 1, dados: {} }));
    expect(!r.ok && r.erro).toBe('Este arquivo é de outro aplicativo.');
  });

  it('recusa backup de versão futura, e diz o que fazer', () => {
    const r = lerEnvelope(
      JSON.stringify({ aplicativo: MARCA_DO_ARQUIVO, versaoEsquema: 99, dados: { perfil: {} } }),
    );
    expect(!r.ok && r.erro).toMatch(/versão mais nova/i);
  });

  it('recusa backup sem perfil — não dá para restaurar', () => {
    const r = lerEnvelope(
      JSON.stringify({ aplicativo: MARCA_DO_ARQUIVO, versaoEsquema: 1, dados: { tarefas: [] } }),
    );
    expect(!r.ok && r.erro).toMatch(/sem o perfil/i);
  });

  it('recusa coleção corrompida em vez de importar lixo', () => {
    const r = lerEnvelope(
      JSON.stringify({
        aplicativo: MARCA_DO_ARQUIVO, versaoEsquema: 1,
        dados: { perfil: { id: 'p' }, tarefas: 'isso deveria ser uma lista' },
      }),
    );
    expect(!r.ok && r.erro).toMatch(/corrompida/i);
  });

  it('coleção ausente entra vazia, com aviso — não derruba a importação', () => {
    const r = lerEnvelope(
      JSON.stringify({ aplicativo: MARCA_DO_ARQUIVO, versaoEsquema: 1, dados: { perfil: { id: 'p' } } }),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.estado.tarefas).toEqual([]);
    expect(r.avisos.length).toBeGreaterThan(0);
  });

  it('descarta item sem identificador e AVISA, em vez de recusar o arquivo inteiro', () => {
    const r = lerEnvelope(
      JSON.stringify({
        aplicativo: MARCA_DO_ARQUIVO, versaoEsquema: 1,
        dados: { perfil: { id: 'p' }, tarefas: [{ id: 'boa', titulo: 'ok' }, { titulo: 'sem id' }] },
      }),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.estado.tarefas).toHaveLength(1);
    expect(r.avisos.join(' ')).toMatch(/sem identificador/i);
  });

  it('deduplica id repetido', () => {
    const r = lerEnvelope(
      JSON.stringify({
        aplicativo: MARCA_DO_ARQUIVO, versaoEsquema: 1,
        dados: { perfil: { id: 'p' }, tarefas: [{ id: 'x', titulo: 'a' }, { id: 'x', titulo: 'b' }] },
      }),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.estado.tarefas).toHaveLength(1);
    expect(r.avisos.join(' ')).toMatch(/repetidos/i);
  });
});

describe('a tela de confirmar importação', () => {
  it('descreve em português o que vai entrar', () => {
    const e = estado({ tarefas: [tarefa({}), tarefa({})], inbox: [{ id: 'i', texto: 'x', criadoEm: '' }] });
    expect(descreverImportacao(e)).toBe('2 tarefas e 1 item na caixa de entrada');
  });

  it('avisa quando o backup está vazio', () => {
    expect(descreverImportacao(estado())).toBe('Este backup está vazio.');
  });

  it('usa singular quando é um só', () => {
    expect(descreverImportacao(estado({ tarefas: [tarefa({})] }))).toBe('1 tarefa');
  });
});

describe('lembrete de backup', () => {
  const cheio = estado({ tarefas: Array.from({ length: 12 }, () => tarefa({})) });

  it('não incomoda quem ainda não tem o que perder', () => {
    expect(precisaLembrarDeBackup(null, estado(), AGORA)).toBe(false);
  });

  it('lembra quem nunca fez backup e já tem conteúdo', () => {
    expect(precisaLembrarDeBackup(null, cheio, AGORA)).toBe(true);
  });

  it('não lembra de novo logo depois do último', () => {
    expect(precisaLembrarDeBackup(paraInstante(em('2026-08-10', '10:00')), cheio, AGORA)).toBe(false);
  });

  it('volta a lembrar depois de um mês', () => {
    expect(precisaLembrarDeBackup(paraInstante(em('2026-06-01', '10:00')), cheio, AGORA)).toBe(true);
  });
});
