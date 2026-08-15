/**
 * HOJE — a tela que responde "o que importa agora?" (§5 do prompt 04).
 *
 * O §37 do mesmo documento é o freio: "nem toda funcionalidade precisa
 * aparecer na Home". E o §38 diz o que ganha destaque quando duas coisas
 * competem — a que ajuda a decidir. Por isso "prova amanhã" vem antes de
 * "3 tarefas concluídas este mês".
 *
 * Nenhum número desta tela é constante. Todos saem do estado.
 */

import { useMemo, useState } from 'react';
import { useApp } from '@estado/AppContext';
import type { Tela } from '@estado/navegacao';
import {
  mensagemDoDia,
  progressoDoDia,
  projetosEmRisco,
} from '@nucleo/estatisticas';
import {
  atividadesQueCabemEm,
  avaliarCarga,
  itensDoDia,
  tarefasAtrasadas,
} from '@nucleo/agenda';
import { ordenarPorPrioridade } from '@nucleo/prioridade';
import { capitalizar, duracaoEmPalavras, formatarDataLonga, horaDeMinutos } from '@nucleo/datas';
import { Botao, Cartao, Vazio, BarraDeProgresso } from '@ui/componentes/basicos';
import { ItemTarefa } from '@ui/componentes/ItemTarefa';
import { Icone } from '@ui/icones/Icone';
import './Hoje.css';

export function Hoje({ aoNavegar, aoAdicionar }: { aoNavegar: (t: Tela) => void; aoAdicionar: () => void }) {
  const { estado, hoje, agora, despachar } = useApp();

  const progresso = useMemo(() => progressoDoDia(estado, hoje), [estado, hoje]);
  const carga = useMemo(
    () => avaliarCarga(estado.tarefas, estado.eventos, hoje),
    [estado.tarefas, estado.eventos, hoje],
  );
  const atrasadas = useMemo(() => tarefasAtrasadas(estado.tarefas, hoje), [estado.tarefas, hoje]);
  const emRisco = useMemo(() => projetosEmRisco(estado, hoje), [estado, hoje]);

  const doDia = useMemo(
    () =>
      ordenarPorPrioridade(
        estado.tarefas.filter((t) => t.data === hoje && t.status !== 'arquivada'),
        hoje,
      ),
    [estado.tarefas, hoje],
  );
  const abertas = doDia.filter((t) => t.status !== 'concluida');

  /** O que vem a seguir na agenda — §5: "próximo compromisso". */
  const proximo = useMemo(() => {
    const agoraMin = agora.getHours() * 60 + agora.getMinutes();
    return itensDoDia(estado.tarefas, estado.eventos, hoje)
      .filter((i) => !i.concluido && i.fimMin > agoraMin)
      .sort((a, b) => a.inicioMin - b.inicioMin)[0];
  }, [estado.tarefas, estado.eventos, hoje, agora]);

  const saudacao = useMemo(() => {
    const h = agora.getHours();
    const nome = estado.perfil.preferencias.usarNome
      ? (estado.perfil.nomeExibicao || estado.perfil.nome).split(' ')[0]
      : '';
    const parte = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    return nome ? `${parte}, ${nome}.` : `${parte}.`;
  }, [agora, estado.perfil]);

  const alternar = (id: string) => {
    const t = estado.tarefas.find((x) => x.id === id);
    if (!t) return;
    despachar(
      t.status === 'concluida'
        ? { tipo: 'reabrir-tarefa', id }
        : { tipo: 'concluir-tarefa', id },
    );
  };

  return (
    <>
      {/* ───────────────────────────────────────── cabeçalho do dia ──── */}
      <header className="hoje-abertura">
        <p className="hoje-data">{capitalizar(formatarDataLonga(hoje))}</p>
        <h2 className="hoje-saudacao">{saudacao}</h2>
        <p className="hoje-mensagem">{mensagemDoDia(progresso)}</p>
      </header>

      {/* ───────────────────────────────────────── progresso do dia ──── */}
      {progresso.total > 0 && (
        <Cartao>
          <div className="hoje-progresso">
            <div className="hoje-progresso-numero">
              <strong className="num">{progresso.percentual}%</strong>
              <span>
                {progresso.concluidas} de {progresso.total} {progresso.total === 1 ? 'tarefa' : 'tarefas'}
              </span>
            </div>
            <BarraDeProgresso percentual={progresso.percentual ?? 0} rotulo="Progresso do dia" />
          </div>
        </Cartao>
      )}

      {/* ─────────────────────────── o que precisa de decisão primeiro ──── */}
      {atrasadas.length > 0 && (
        <Cartao>
          <div className="hoje-alerta">
            <Icone nome="alerta" tamanho={20} className="hoje-alerta-marca" />
            <div>
              <p className="hoje-alerta-titulo">
                {atrasadas.length === 1
                  ? '1 tarefa passou do prazo'
                  : `${atrasadas.length} tarefas passaram do prazo`}
              </p>
              <p className="hoje-alerta-sub">Quer manter para hoje ou reagendar?</p>
            </div>
            <Botao aparencia="secundario" onClick={() => aoNavegar('tarefas')}>
              Ver
            </Botao>
          </div>
        </Cartao>
      )}

      {carga.sobrecarregado && carga.aviso && (
        <Cartao>
          <div className="hoje-alerta">
            <Icone nome="info" tamanho={20} className="hoje-alerta-marca hoje-alerta-info" />
            <div>
              <p className="hoje-alerta-titulo">{carga.aviso}</p>
              <p className="hoje-alerta-sub">Posso ajudar a distribuir no dia.</p>
            </div>
            <Botao aparencia="secundario" onClick={() => aoNavegar('agenda')}>
              Organizar
            </Botao>
          </div>
        </Cartao>
      )}

      {emRisco.map(({ projeto, aviso }) => (
        <Cartao key={projeto.id}>
          <div className="hoje-alerta">
            <Icone nome="projetos" tamanho={20} className="hoje-alerta-marca hoje-alerta-info" />
            <div>
              <p className="hoje-alerta-titulo">{projeto.nome}</p>
              <p className="hoje-alerta-sub">{aviso}</p>
            </div>
            <Botao aparencia="secundario" onClick={() => aoNavegar('projetos')}>
              Abrir
            </Botao>
          </div>
        </Cartao>
      ))}

      {/* ──────────────────────────────────────────── o que vem agora ──── */}
      {proximo && (
        <Cartao titulo="Agora">
          <div className="hoje-proximo">
            <span className="hoje-proximo-hora num">{horaDeMinutos(proximo.inicioMin)}</span>
            <span className="hoje-proximo-titulo">{proximo.titulo}</span>
          </div>
        </Cartao>
      )}

      {/* ─────────────────────────────── "quanto tempo eu tenho?" (§15) ──── */}
      <QuantoTempoTenho />

      {/* ────────────────────────────────────────────── as prioridades ──── */}
      <Cartao
        titulo="Suas tarefas de hoje"
        acao={
          doDia.length > 0 ? (
            <button type="button" className="botao-texto" onClick={() => aoNavegar('tarefas')}>
              Ver todas
            </button>
          ) : undefined
        }
      >
        {doDia.length === 0 ? (
          <Vazio
            icone="tarefas"
            titulo="Seu dia está livre."
            descricao="Nada marcado para hoje. Se quiser começar alguma coisa, é só tocar em Adicionar."
            acao={
              <Botao aparencia="secundario" icone="mais" onClick={aoAdicionar}>
                Criar primeira tarefa
              </Botao>
            }
          />
        ) : (
          <div className="lista">
            {abertas.map((t) => (
              <ItemTarefa key={t.id} tarefa={t} hoje={hoje} aoAlternar={alternar} />
            ))}
            {abertas.length === 0 && (
              <p className="hoje-tudo-feito">
                <Icone nome="check" tamanho={18} />
                Tudo o que era de hoje já saiu.
              </p>
            )}
          </div>
        )}
      </Cartao>

      {/* ───────────────────────────────────── o que já foi concluído ──── */}
      {/* (o bloco de concluídas segue abaixo) */}
      {doDia.some((t) => t.status === 'concluida') && (
        <details className="hoje-concluidas">
          <summary>
            Concluídas hoje ({doDia.filter((t) => t.status === 'concluida').length})
          </summary>
          <div className="lista">
            {doDia
              .filter((t) => t.status === 'concluida')
              .map((t) => (
                <ItemTarefa key={t.id} tarefa={t} hoje={hoje} aoAlternar={alternar} />
              ))}
          </div>
        </details>
      )}
    </>
  );
}

/**
 * "Quanto tempo eu tenho?" — §15 do prompt 04.
 *
 * A pessoa diz quanto tempo sobrou; o app mostra o que cabe. É a resposta para
 * o intervalo entre duas aulas, para os vinte minutos do ônibus, para a hora
 * que abriu porque um plantão foi cancelado.
 *
 * Aparece só quando há o que oferecer. Um seletor de tempo com resposta vazia
 * embaixo é pior que nenhum seletor.
 */
function QuantoTempoTenho() {
  const { estado, hoje, despachar } = useApp();
  const [minutos, setMinutos] = useState<number | null>(null);

  const cabem = useMemo(
    () => (minutos === null ? [] : atividadesQueCabemEm(minutos, estado.tarefas, hoje)),
    [minutos, estado.tarefas, hoje],
  );

  const temAlgoAberto = estado.tarefas.some(
    (t) => t.status === 'pendente' || t.status === 'em_andamento',
  );
  if (!temAlgoAberto) return null;

  return (
    <Cartao titulo="Quanto tempo você tem?">
      <div className="fileira-escolhas" role="group" aria-label="Tempo disponível">
        {OPCOES_DE_TEMPO.map((o) => (
          <button
            key={o.minutos}
            type="button"
            className="escolha"
            aria-pressed={minutos === o.minutos}
            onClick={() => setMinutos(minutos === o.minutos ? null : o.minutos)}
          >
            {o.rotulo}
          </button>
        ))}
      </div>

      {minutos !== null &&
        (cabem.length === 0 ? (
          <p className="campo-dica">
            <Icone nome="info" tamanho={15} />
            Nada que você tenha aberto cabe em {duracaoEmPalavras(minutos)}. Talvez seja hora
            de descansar.
          </p>
        ) : (
          <>
            <p className="campo-dica">
              {cabem.length === 1
                ? 'Uma coisa cabe nesse tempo:'
                : `${cabem.length} coisas cabem — a mais importante primeiro:`}
            </p>
            <div className="lista">
              {cabem.slice(0, 5).map((t) => (
                <ItemTarefa
                  key={t.id}
                  tarefa={t}
                  hoje={hoje}
                  aoAlternar={(id) => despachar({ tipo: 'concluir-tarefa', id })}
                />
              ))}
            </div>
          </>
        ))}
    </Cartao>
  );
}

/** As opções do §15, na letra. */
const OPCOES_DE_TEMPO = [
  { minutos: 15, rotulo: '15 min' },
  { minutos: 30, rotulo: '30 min' },
  { minutos: 60, rotulo: '1 hora' },
  { minutos: 120, rotulo: '2 horas' },
  { minutos: 480, rotulo: 'Mais de 2h' },
] as const;
