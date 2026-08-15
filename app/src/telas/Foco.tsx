/**
 * MODO FOCO — §24 do PDF, §23 do prompt 04, §19 do prompt 02.
 *
 * O §19 pede: "evitar que o cronômetro fique inconsistente ao trocar de tela".
 * O protótipo usava `setInterval` decrementando um contador — e navegador
 * estrangula temporizador de aba escondida (no celular, chega a congelar).
 * Depois de dez minutos em outra aba, o contador estaria dez minutos atrasado.
 *
 * Aqui o cronômetro **não conta**: ele lê. O que fica guardado é o INSTANTE em
 * que a sessão começou; o que aparece na tela é a diferença até agora. Trocar
 * de aba, bloquear o celular ou o navegador dormir não muda nada — a conta é
 * refeita do zero a cada quadro.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '@estado/AppContext';
import { ordenarPorPrioridade } from '@nucleo/prioridade';
import { duracaoEmPalavras } from '@nucleo/datas';
import { despertarAudio, tocar, ROTULO_DO_SOM } from '@servicos/som';
import { Botao, Cartao, Vazio } from '@ui/componentes/basicos';
import { Icone } from '@ui/icones/Icone';
import './Foco.css';

const DURACOES = [15, 25, 45, 50] as const;

export function Foco({ aoAdicionar }: { aoAdicionar: () => void }) {
  const { estado, hoje, despachar } = useApp();

  const emAndamento = useMemo(
    () => estado.sessoesFoco.find((s) => !s.concluida && !s.fim),
    [estado.sessoesFoco],
  );

  const [minutosEscolhidos, setMinutosEscolhidos] = useState<number>(
    estado.perfil.preferencias.minutosFoco,
  );
  const [tarefaEscolhida, setTarefaEscolhida] = useState<string | undefined>();
  const [segundosPassados, setSegundosPassados] = useState(0);

  const candidatas = useMemo(
    () =>
      ordenarPorPrioridade(
        estado.tarefas.filter(
          (t) => (t.status === 'pendente' || t.status === 'em_andamento') && t.data === hoje,
        ),
        hoje,
      ).slice(0, 6),
    [estado.tarefas, hoje],
  );

  /*
   * O laço de leitura. `requestAnimationFrame` em vez de `setInterval`: além de
   * não acumular erro, ele para sozinho quando a aba some — e ao voltar
   * recalcula do instante de início, sem buraco.
   */
  const quadroRef = useRef<number | null>(null);
  useEffect(() => {
    if (!emAndamento) {
      setSegundosPassados(0);
      return;
    }
    const inicio = new Date(emAndamento.inicio).getTime();

    const ler = () => {
      setSegundosPassados(Math.max(0, Math.floor((Date.now() - inicio) / 1000)));
      quadroRef.current = requestAnimationFrame(ler);
    };
    ler();

    // ao voltar para a aba, recalcula na hora em vez de esperar o próximo quadro
    const aoVoltar = () => {
      if (document.visibilityState === 'visible') {
        setSegundosPassados(Math.max(0, Math.floor((Date.now() - inicio) / 1000)));
      }
    };
    document.addEventListener('visibilitychange', aoVoltar);

    return () => {
      if (quadroRef.current !== null) cancelAnimationFrame(quadroRef.current);
      document.removeEventListener('visibilitychange', aoVoltar);
    };
  }, [emAndamento]);

  const totalSegundos = (emAndamento?.duracaoMin ?? minutosEscolhidos) * 60;
  const restante = Math.max(0, totalSegundos - segundosPassados);
  const acabou = emAndamento !== undefined && restante === 0;

  /*
   * O alarme toca UMA vez, quando o tempo fecha.
   *
   * A trava é por id de sessão, e não por um booleano: o laço de leitura roda
   * a cada quadro, e sem ela o som dispararia sessenta vezes por segundo
   * enquanto a tela estivesse aberta.
   */
  const jaAvisou = useRef<string | null>(null);
  useEffect(() => {
    if (!emAndamento || !acabou) return;
    if (jaAvisou.current === emAndamento.id) return;
    jaAvisou.current = emAndamento.id;
    tocar(estado.perfil.preferencias.somDoAlarme);
  }, [acabou, emAndamento, estado.perfil.preferencias.somDoAlarme]);

  const concluir = useCallback(() => {
    if (!emAndamento) return;
    despachar({ tipo: 'concluir-foco', sessaoId: emAndamento.id });
  }, [emAndamento, despachar]);

  const tarefaDaSessao = emAndamento?.tarefaId
    ? estado.tarefas.find((t) => t.id === emAndamento.tarefaId)
    : undefined;

  // ── sessão rodando ───────────────────────────────────────────────
  if (emAndamento) {
    const percorrido = totalSegundos > 0 ? Math.min(1, segundosPassados / totalSegundos) : 0;
    return (
      <Cartao>
        <div className="foco-rodando">
          {tarefaDaSessao ? (
            <p className="foco-tarefa">{tarefaDaSessao.titulo}</p>
          ) : (
            <p className="foco-tarefa foco-tarefa-livre">Sessão livre</p>
          )}

          <Anel percorrido={percorrido} acabou={acabou}>
            <span className="foco-tempo num">{formatarRelogio(restante)}</span>
            <span className="foco-tempo-rotulo">
              {acabou ? 'tempo cumprido' : `de ${emAndamento.duracaoMin} min`}
            </span>
          </Anel>

          {acabou && (
            <p className="foco-acabou">
              <Icone nome="check" tamanho={18} />
              Deu o tempo. Pode encerrar quando quiser.
            </p>
          )}

          <div className="foco-acoes">
            <Botao aparencia="principal" icone="check" onClick={concluir}>
              Encerrar e registrar
            </Botao>
            <Botao
              aparencia="discreto"
              onClick={() => despachar({ tipo: 'cancelar-foco', sessaoId: emAndamento.id })}
            >
              Desistir desta
            </Botao>
          </div>

          <p className="campo-dica">
            Pode fechar o aplicativo: o tempo é contado pelo relógio, não por esta tela.
          </p>
        </div>
      </Cartao>
    );
  }

  // ── escolher e começar ───────────────────────────────────────────
  return (
    <>
      <Cartao titulo="Quanto tempo">
        <div className="fileira-escolhas" role="group" aria-label="Duração da sessão">
          {DURACOES.map((m) => (
            <button
              key={m}
              type="button"
              className="escolha"
              aria-pressed={minutosEscolhidos === m}
              onClick={() => setMinutosEscolhidos(m)}
            >
              {m} min
            </button>
          ))}
        </div>
      </Cartao>

      <Cartao titulo="Em quê">
        {candidatas.length === 0 ? (
          <Vazio
            icone="foco"
            titulo="Nada marcado para hoje."
            descricao="Você pode focar sem escolher uma tarefa, ou criar uma antes."
            acao={
              <Botao aparencia="secundario" icone="mais" onClick={aoAdicionar}>
                Criar tarefa
              </Botao>
            }
          />
        ) : (
          <div className="foco-tarefas">
            <button
              type="button"
              className="escolha foco-opcao"
              aria-pressed={tarefaEscolhida === undefined}
              onClick={() => setTarefaEscolhida(undefined)}
            >
              Sem tarefa específica
            </button>
            {candidatas.map((t) => (
              <button
                key={t.id}
                type="button"
                className="escolha foco-opcao"
                aria-pressed={tarefaEscolhida === t.id}
                onClick={() => setTarefaEscolhida(t.id)}
              >
                {t.titulo}
              </button>
            ))}
          </div>
        )}
      </Cartao>

      <Botao
        aparencia="principal"
        icone="foco"
        largo
        onClick={() => {
          /*
           * Prepara o áudio AQUI, no toque que inicia a sessão.
           *
           * Todo navegador só libera som depois de uma interação da pessoa. Se
           * o contexto de áudio nascesse na hora do alarme, ele já estaria
           * bloqueado — e o cronômetro terminaria em silêncio, que é
           * exatamente a hora em que o som importa.
           */
          despertarAudio();
          despachar({
            tipo: 'iniciar-foco',
            minutos: minutosEscolhidos,
            ...(tarefaEscolhida ? { tarefaId: tarefaEscolhida } : {}),
          });
        }}
      >
        Começar {minutosEscolhidos} minutos
      </Botao>

      <p className="campo-dica" style={{ textAlign: 'center' }}>
        Ao terminar, toca <strong>{ROTULO_DO_SOM[estado.perfil.preferencias.somDoAlarme]}</strong>.
        Dá para trocar no Perfil.
      </p>

      <HistoricoDeFoco />
    </>
  );
}

function HistoricoDeFoco() {
  const { estado } = useApp();
  const concluidas = estado.sessoesFoco.filter((s) => s.concluida);
  if (concluidas.length === 0) return null;

  const total = concluidas.reduce((s, x) => s + x.duracaoMin, 0);
  return (
    <Cartao>
      <p className="campo-dica">
        {concluidas.length === 1 ? '1 sessão concluída' : `${concluidas.length} sessões concluídas`}
        {' · '}
        {duracaoEmPalavras(total)} no total.
      </p>
    </Cartao>
  );
}

/** O anel de progresso, em SVG — sem biblioteca, como pede o §46 do PDF. */
function Anel({
  percorrido,
  acabou,
  children,
}: {
  percorrido: number;
  acabou: boolean;
  children: React.ReactNode;
}) {
  const raio = 86;
  const circunferencia = 2 * Math.PI * raio;
  return (
    <div className="foco-anel">
      <svg viewBox="0 0 200 200" aria-hidden>
        <circle cx="100" cy="100" r={raio} className="foco-anel-trilho" />
        <circle
          cx="100"
          cy="100"
          r={raio}
          className={acabou ? 'foco-anel-marca foco-anel-cheio' : 'foco-anel-marca'}
          strokeDasharray={circunferencia}
          strokeDashoffset={circunferencia * (1 - percorrido)}
        />
      </svg>
      <div className="foco-anel-centro">{children}</div>
    </div>
  );
}

function formatarRelogio(segundos: number): string {
  const m = Math.floor(segundos / 60);
  const s = segundos % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
