/**
 * A fonte única de estado da interface.
 *
 * Toda tela lê daqui e despacha comandos daqui. Nenhuma tela guarda cópia de
 * tarefa, de progresso ou de contagem — é a regra do §5 do prompt 05, e é o
 * que faz o §40 do prompt 04 funcionar sem ninguém se lembrar dele.
 *
 * A gravação é um efeito do despacho, não responsabilidade da tela. Quem
 * chama `despachar({tipo:'concluir-tarefa'})` não sabe que existe IndexedDB.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import type { EstadoDominio } from '@nucleo/tipos';
import { aplicar, podarHistorico, type Aviso, type Comando } from '@nucleo/acoes';
import { hoje as dataDe } from '@nucleo/datas';
import { deveEntregarAgora } from '@nucleo/notificacoes';
import type { DefinicaoConquista } from '@nucleo/conquistas';

import type { Repositorio } from '@dados/repositorio';
import { DIAS_DE_HISTORICO } from '@dados/repositorio';
import { RepositorioIndexedDB, pedirArmazenamentoPersistente } from '@dados/indexeddb';
import { RepositorioEmMemoria } from '@dados/memoria';
import { estadoInicial, precisaDeOnboarding } from '@dados/semente';

import { novoId, relogio } from '@servicos/relogio';
import { entregarPeloSistema, medirCapacidade } from '@servicos/notificador';
import { sincronizarAlarmes, type EstadoDoAgendador } from '@servicos/agendadorNativo';
import { persistirMudancas } from './persistir';

// ─────────────────────────────────────────────────────────── o formato ────

export type Carregamento =
  | { situacao: 'carregando' }
  | { situacao: 'pronto' }
  /** o banco não abriu, mas o app roda — e avisa que não vai lembrar */
  | { situacao: 'sem-memoria'; mensagem: string };

export interface AvisoNaTela extends Aviso {
  id: string;
}

export interface ValorDoContexto {
  estado: EstadoDominio;
  carregamento: Carregamento;
  /** o instante corrente, que avança sozinho a cada minuto */
  agora: Date;
  /** a data de hoje em texto — muda sozinha na virada da meia-noite */
  hoje: string;
  precisaOnboarding: boolean;

  despachar: (comando: Comando) => void;
  /** troca o estado inteiro (restaurar backup) */
  substituirEstado: (novo: EstadoDominio) => Promise<void>;
  apagarTudo: () => Promise<void>;

  avisos: AvisoNaTela[];
  dispensarAviso: (id: string) => void;
  conquistaNaFila: DefinicaoConquista | null;
  fecharConquista: () => void;

  /**
   * O que o SISTEMA OPERACIONAL sabe sobre os lembretes dela.
   *
   * `null` enquanto ninguém perguntou. No navegador vem com `disponivel:false`
   * e a explicação do porquê — a tela mostra a verdade em vez de prometer.
   */
  agendador: EstadoDoAgendador | null;
}

const Contexto = createContext<ValorDoContexto | null>(null);

export function useApp(): ValorDoContexto {
  const valor = useContext(Contexto);
  if (!valor) throw new Error('useApp precisa estar dentro de <ProvedorDoApp>.');
  return valor;
}

// ────────────────────────────────────────────────────────── o provedor ────

export function ProvedorDoApp({
  children,
  repositorio,
}: {
  children: ReactNode;
  /** injetável para teste e para a bancada de navegador */
  repositorio?: Repositorio;
}) {
  const [estado, setEstado] = useState<EstadoDominio | null>(null);
  const [carregamento, setCarregamento] = useState<Carregamento>({ situacao: 'carregando' });
  const [agora, setAgora] = useState<Date>(() => relogio.agora());
  const [avisos, setAvisos] = useState<AvisoNaTela[]>([]);
  const [filaConquistas, setFilaConquistas] = useState<DefinicaoConquista[]>([]);
  const [agendador, setAgendador] = useState<EstadoDoAgendador | null>(null);

  const repoRef = useRef<Repositorio | null>(repositorio ?? null);

  /*
   * A gravação é enfileirada. Sem isso, dois despachos seguidos abrem duas
   * transações concorrentes, e a segunda pode gravar por cima de um estado que
   * a primeira ainda não terminou de escrever.
   */
  const filaDeGravacao = useRef<Promise<void>>(Promise.resolve());

  /*
   * O estado corrente também vive numa referência.
   *
   * Isto NÃO é duplicação por comodidade — é a correção de um defeito que a
   * bancada de navegador pegou: a primeira versão calculava a ação DENTRO do
   * `setEstado(anterior => …)`. O React, em modo estrito, chama esse
   * atualizador DUAS vezes para detectar impureza, e o resultado da primeira
   * chamada é descartado. Como a gravação era disparada lá dentro, o estado
   * descartado também ia parar no banco — e cada tarefa criada aparecia
   * duplicada depois de recarregar.
   *
   * Atualizador tem que ser puro. O cálculo e os efeitos ficam aqui fora.
   */
  const estadoRef = useRef<EstadoDominio | null>(null);
  estadoRef.current = estado;

  // ── despachar ───────────────────────────────────────────────────────
  const despachar = useCallback((comando: Comando) => {
    const anterior = estadoRef.current;
    if (!anterior) return;

    const resultado = aplicar(anterior, comando, { agora: relogio.agora(), novoId });
    if (resultado.estado === anterior) return;

    // atualiza a referência já: despachos em sequência no mesmo tique
    // precisam enxergar o resultado do anterior
    estadoRef.current = resultado.estado;
    setEstado(resultado.estado);

    if (resultado.avisos.length > 0) {
      setAvisos((atuais) => [...atuais, ...resultado.avisos.map((a) => ({ ...a, id: novoId() }))]);
    }
    if (resultado.conquistas.length > 0) {
      setFilaConquistas((atuais) => [...atuais, ...resultado.conquistas]);
    }

    const repo = repoRef.current;
    if (!repo) return;

    filaDeGravacao.current = filaDeGravacao.current
      .then(() => persistirMudancas(repo, anterior, resultado.estado))
      .catch((e: unknown) => {
        /*
         * Falha de gravação NÃO pode ser silenciosa: a pessoa continuaria
         * usando o app achando que está salvo. O estado em memória fica como
         * está — perder o que ela acabou de fazer seria pior.
         */
        console.error('Falha ao gravar:', e);
        setAvisos((atuais) => [
          ...atuais,
          {
            id: novoId(),
            texto: 'Não consegui salvar esta alteração. Exporte seus dados por segurança.',
            tom: 'atencao' as const,
          },
        ]);
      });
  }, []);

  // ── arranque ────────────────────────────────────────────────────────
  useEffect(() => {
    let cancelado = false;

    const cairEmMemoria = (mensagem: string) => {
      if (cancelado) return;
      const inicial = estadoInicial(novoId, relogio.agora().toISOString());
      const repo = new RepositorioEmMemoria(inicial);
      void repo.abrir();
      repoRef.current = repo;
      estadoRef.current = inicial;
      setEstado(inicial);
      setCarregamento({ situacao: 'sem-memoria', mensagem });
    };

    void (async () => {
      try {
        const repo = repoRef.current ?? new RepositorioIndexedDB();
        await repo.abrir();
        repoRef.current = repo;

        let carregado: EstadoDominio;
        try {
          carregado = await repo.carregarTudo();
        } catch {
          // primeira abertura: ainda não há perfil guardado
          carregado = estadoInicial(novoId, relogio.agora().toISOString());
          await repo.substituirTudo(carregado);
        }

        const podado = podarHistorico(carregado, relogio.agora(), DIAS_DE_HISTORICO);
        if (podado !== carregado) {
          const mantidos = new Set(podado.historico.map((h) => h.id));
          const removidos = carregado.historico.filter((h) => !mantidos.has(h.id)).map((h) => h.id);
          await repo.remover('historico', removidos);
        }

        if (cancelado) return;
        estadoRef.current = podado;
        setEstado(podado);
        setCarregamento({ situacao: 'pronto' });

        // pede ao navegador para não apagar os dados sozinho (risco R2)
        void pedirArmazenamentoPersistente();
      } catch (e) {
        cairEmMemoria(
          e instanceof Error ? e.message : 'Não foi possível abrir seus dados neste navegador.',
        );
      }
    })();

    return () => {
      cancelado = true;
    };
  }, []);

  // ── o relógio ───────────────────────────────────────────────────────
  useEffect(() => relogio.aoTicar(setAgora), []);

  const hoje = useMemo(() => dataDe(agora), [agora]);

  /*
   * O motor de notificações roda a cada tique e a cada virada de dia. É o que
   * faz o aviso aparecer sem a pessoa precisar recarregar — e o `mesclar` do
   * motor garante que rodar mil vezes não cria mil avisos.
   */
  useEffect(() => {
    if (carregamento.situacao === 'carregando') return;
    despachar({ tipo: 'sincronizar-notificacoes' });
  }, [agora, carregamento.situacao, despachar]);

  /*
   * A ENTREGA pelo sistema operacional — o outro lado do motor (ADR-003).
   *
   * O motor já decidiu o que existe e o `deveEntregarAgora` já aplicou
   * silêncio, Modo Foco e adiamento. Aqui só se pergunta: isto pode tocar
   * agora? Se puder, entrega e carimba — para não tocar de novo amanhã.
   */
  useEffect(() => {
    const atual = estadoRef.current;
    if (!atual || carregamento.situacao === 'carregando') return;
    if (medirCapacidade().nivel === 'no-app') return;

    const paraEntregar = atual.notificacoes.filter(
      (n) => deveEntregarAgora(n, { estado: atual, agora }).entregar,
    );
    if (paraEntregar.length === 0) return;

    let cancelado = false;
    void (async () => {
      const entregues: string[] = [];
      for (const n of paraEntregar) {
        const foi = await entregarPeloSistema({
          chave: n.chave,
          titulo: n.titulo,
          mensagem: n.mensagem,
        });
        if (foi) entregues.push(n.id);
      }
      if (!cancelado && entregues.length > 0) {
        despachar({ tipo: 'notificacao-entregue', ids: entregues });
      }
    })();

    return () => {
      cancelado = true;
    };
  }, [agora, carregamento.situacao, despachar, estado?.notificacoes]);

  /*
   * ─── O ALARME DO SISTEMA ─────────────────────────────────────────────
   *
   * O efeito acima entrega pelo service worker, e isso cobre o app aberto e
   * em segundo plano. Este cobre o que aquele não alcança: **o aplicativo
   * fechado**. O alarme é registrado no Android e passa a não depender mais do
   * app existir — nem na memória, nem depois de o aparelho reiniciar.
   *
   * Roda a cada mudança nos lembretes e a cada virada de dia. É idempotente e
   * reconcilia: alarme que não deveria mais existir é cancelado, então adiar
   * uma prova três vezes não deixa três alarmes tocando.
   */
  useEffect(() => {
    const atual = estadoRef.current;
    if (!atual || carregamento.situacao === 'carregando') return;

    let cancelado = false;
    void sincronizarAlarmes(atual, agora).then((resultado) => {
      if (!cancelado) setAgendador(resultado);
    });

    return () => {
      cancelado = true;
    };
  }, [hoje, carregamento.situacao, estado?.tarefas, estado?.eventos, estado?.perfil]);

  // ── troca completa (restaurar backup) ───────────────────────────────
  const substituirEstado = useCallback(async (novo: EstadoDominio) => {
    const repo = repoRef.current;
    if (repo) await repo.substituirTudo(novo);
    estadoRef.current = novo;
    setEstado(novo);
    setAvisos((a) => [...a, { id: novoId(), texto: 'Backup restaurado.', tom: 'ok' as const }]);
  }, []);

  const apagarTudo = useCallback(async () => {
    const repo = repoRef.current;
    const zerado = estadoInicial(novoId, relogio.agora().toISOString());
    if (repo) {
      await repo.apagarTudo();
      await repo.substituirTudo(zerado);
    }
    estadoRef.current = zerado;
    setEstado(zerado);
  }, []);

  // ── avisos e conquistas ─────────────────────────────────────────────
  const dispensarAviso = useCallback((id: string) => {
    setAvisos((atuais) => atuais.filter((a) => a.id !== id));
  }, []);

  const fecharConquista = useCallback(() => {
    setFilaConquistas((atuais) => atuais.slice(1));
  }, []);

  const valor = useMemo<ValorDoContexto | null>(() => {
    if (!estado) return null;
    return {
      estado,
      carregamento,
      agora,
      hoje,
      precisaOnboarding: precisaDeOnboarding(estado),
      despachar,
      substituirEstado,
      apagarTudo,
      avisos,
      dispensarAviso,
      conquistaNaFila: filaConquistas[0] ?? null,
      fecharConquista,
      agendador,
    };
  }, [
    estado,
    carregamento,
    agora,
    hoje,
    despachar,
    substituirEstado,
    apagarTudo,
    avisos,
    dispensarAviso,
    filaConquistas,
    fecharConquista,
    agendador,
  ]);

  if (!valor) return <TelaDeArranque />;
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/** Enquanto o banco abre. Curta o bastante para quase nunca aparecer. */
function TelaDeArranque() {
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        minHeight: '100dvh',
        display: 'grid',
        placeItems: 'center',
        padding: 'var(--e-6)',
        color: 'var(--texto-2)',
      }}
    >
      <p>Abrindo sua central…</p>
    </div>
  );
}
