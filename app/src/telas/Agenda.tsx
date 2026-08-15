/**
 * AGENDA — §10 do PDF e §11 do prompt 04.
 *
 * Fecha dois defeitos da auditoria de uma vez:
 *   D7  qualquer dia que não fosse hoje mostrava um vazio fixo;
 *   D8  nenhum dia da grade do mês era clicável (eram `<span>`).
 *
 * E segue o §28 do PDF de design: no celular a agenda do DIA é a visão
 * principal, com a faixa da semana em cima. O mês inteiro num retângulo de
 * 360px não é calendário, é enfeite.
 */

import { useMemo, useState } from 'react';
import { useApp } from '@estado/AppContext';
import type { Data } from '@nucleo/tipos';
import {
  conflitosDoDia,
  itensDoDia,
  janelasLivres,
  organizarMeuDia,
  avaliarCarga,
  type ItemAgenda,
} from '@nucleo/agenda';
import {
  capitalizar,
  diasEntre,
  formatarDataLonga,
  formatarMesAno,
  gradeDoMes,
  horaDeMinutos,
  inicialDiaSemana,
  inicioDaSemana,
  duracaoEmPalavras,
  somarDias,
  somarMeses,
  partesDaData,
} from '@nucleo/datas';
import { Botao, Cartao, Vazio } from '@ui/componentes/basicos';
import { Folha } from '@ui/componentes/Folha';
import { DetalheDoEvento } from '@ui/componentes/DetalheDoEvento';
import { Icone } from '@ui/icones/Icone';
import './Agenda.css';

export function Agenda({ aoAdicionar }: { aoAdicionar: () => void }) {
  const { estado, hoje, despachar, agora } = useApp();
  const primeiroDia = estado.perfil.preferencias.primeiroDiaSemana;

  const [diaEscolhido, setDiaEscolhido] = useState<Data>(hoje);
  const [mesVisivel, setMesVisivel] = useState<Data>(hoje);
  const [propostaAberta, setPropostaAberta] = useState(false);
  const [eventoAberto, setEventoAberto] = useState<string | null>(null);

  const itens = useMemo(
    () => itensDoDia(estado.tarefas, estado.eventos, diaEscolhido),
    [estado.tarefas, estado.eventos, diaEscolhido],
  );
  const conflitos = useMemo(() => conflitosDoDia(itens), [itens]);
  const semHorario = useMemo(
    () =>
      estado.tarefas.filter(
        (t) => t.data === diaEscolhido && !t.horario && t.status !== 'arquivada',
      ),
    [estado.tarefas, diaEscolhido],
  );
  const carga = useMemo(
    () => avaliarCarga(estado.tarefas, estado.eventos, diaEscolhido),
    [estado.tarefas, estado.eventos, diaEscolhido],
  );

  /** Quais dias do mês têm alguma coisa — o pontinho da grade. */
  const diasComAlgo = useMemo(() => {
    const conjunto = new Set<Data>();
    for (const t of estado.tarefas) if (t.data && t.status !== 'arquivada') conjunto.add(t.data);
    for (const e of estado.eventos) conjunto.add(e.data);
    return conjunto;
  }, [estado.tarefas, estado.eventos]);

  const semana = useMemo(() => {
    const inicio = inicioDaSemana(diaEscolhido, primeiroDia);
    return Array.from({ length: 7 }, (_, i) => somarDias(inicio, i));
  }, [diaEscolhido, primeiroDia]);

  const grade = useMemo(() => gradeDoMes(mesVisivel, primeiroDia), [mesVisivel, primeiroDia]);
  const mesCorrente = partesDaData(mesVisivel)?.mes;

  const proposta = useMemo(
    () =>
      organizarMeuDia(
        estado.tarefas,
        estado.eventos,
        diaEscolhido,
        undefined,
        diaEscolhido === hoje ? horaDeMinutos(agora.getHours() * 60 + agora.getMinutes()) : undefined,
      ),
    [estado.tarefas, estado.eventos, diaEscolhido, hoje, agora],
  );

  const escolherDia = (d: Data) => {
    setDiaEscolhido(d);
    if (partesDaData(d)?.mes !== mesCorrente) setMesVisivel(d);
  };

  /**
   * Tocar num item faz o que faz sentido para o tipo dele: tarefa alterna
   * entre feita e aberta; compromisso abre o detalhe, porque compromisso não
   * se "conclui" — se edita, se move ou se cancela.
   */
  const tocarNoItem = (id: string, tipo: ItemAgenda['tipo']) => {
    if (tipo === 'evento') {
      setEventoAberto(id);
      return;
    }
    const t = estado.tarefas.find((x) => x.id === id);
    if (!t) return;
    despachar(t.status === 'concluida' ? { tipo: 'reabrir-tarefa', id } : { tipo: 'concluir-tarefa', id });
  };

  const eventoAbertoObj = estado.eventos.find((e) => e.id === eventoAberto) ?? null;

  return (
    <>
      {/* ─────────────────────────────────── faixa da semana ──── */}
      <div className="agenda-semana" role="group" aria-label="Dias da semana">
        {semana.map((d) => {
          const p = partesDaData(d)!;
          return (
            <button
              key={d}
              type="button"
              className="agenda-dia-faixa"
              aria-pressed={d === diaEscolhido}
              aria-label={formatarDataLonga(d)}
              onClick={() => escolherDia(d)}
            >
              <span className="agenda-dia-inicial">{inicialDiaSemana(new Date(p.ano, p.mes - 1, p.dia).getDay())}</span>
              <span className="agenda-dia-numero num">{p.dia}</span>
              {d === hoje && <span className="agenda-dia-hoje" aria-hidden />}
              {diasComAlgo.has(d) && d !== diaEscolhido && (
                <span className="agenda-dia-ponto" aria-hidden />
              )}
            </button>
          );
        })}
      </div>

      {/* ─────────────────────────────────── o dia escolhido ──── */}
      <Cartao
        titulo={rotuloDoDia(diaEscolhido, hoje)}
        acao={
          proposta.encaixes.length > 0 ? (
            <button type="button" className="botao-texto" onClick={() => setPropostaAberta(true)}>
              <Icone nome="ajustes" tamanho={16} />
              Organizar
            </button>
          ) : undefined
        }
      >
        <p className="agenda-data-completa">{capitalizar(formatarDataLonga(diaEscolhido))}</p>

        {conflitos.length > 0 && (
          <div className="agenda-conflito">
            <Icone nome="alerta" tamanho={18} />
            <span>
              {conflitos.length === 1
                ? `"${conflitos[0]!.a.titulo}" e "${conflitos[0]!.b.titulo}" estão no mesmo horário.`
                : `${conflitos.length} atividades se sobrepõem neste dia.`}
            </span>
          </div>
        )}

        {itens.length === 0 && semHorario.length === 0 ? (
          <Vazio
            icone="agenda"
            titulo={diaEscolhido === hoje ? 'Sua agenda está tranquila.' : 'Nada marcado neste dia.'}
            descricao="Toque em Adicionar para colocar alguma coisa aqui."
            acao={
              <Botao aparencia="secundario" icone="mais" onClick={aoAdicionar}>
                Adicionar
              </Botao>
            }
          />
        ) : (
          <ol className="agenda-linha-do-tempo">
            {itens.map((i) => (
              <li key={`${i.tipo}-${i.id}`} className={`agenda-item${i.concluido ? ' agenda-item-feito' : ''}`}>
                <span className="agenda-item-hora num">{horaDeMinutos(i.inicioMin)}</span>
                <span
                  className={`agenda-item-traco agenda-item-traco-${i.tipo}`}
                  aria-hidden
                />
                <button
                  type="button"
                  className="agenda-item-corpo"
                  onClick={() => tocarNoItem(i.id, i.tipo)}
                  aria-label={
                    i.tipo === 'evento'
                      ? `Abrir "${i.titulo}"`
                      : i.concluido
                        ? `Reabrir "${i.titulo}"`
                        : `Concluir "${i.titulo}"`
                  }
                >
                  <span className="agenda-item-titulo">{i.titulo}</span>
                  <span className="agenda-item-meta">
                    {i.tipo === 'evento' ? 'Compromisso' : 'Tarefa'}
                    {i.duracaoMin > 0 && ` · ${duracaoEmPalavras(i.duracaoMin)}`}
                    {i.concluido && ' · concluída'}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}

        {semHorario.length > 0 && (
          <div className="agenda-sem-hora">
            <p className="campo-rotulo">Sem horário ({semHorario.length})</p>
            <ul className="lista">
              {semHorario.map((t) => (
                <li key={t.id} className="agenda-solta">
                  <span className={t.status === 'concluida' ? 'agenda-solta-feita' : ''}>
                    {t.titulo}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="agenda-livre">
          <Icone nome="relogio" tamanho={15} />
          {carga.minutosLivres > 0
            ? `${duracaoEmPalavras(carga.minutosLivres)} livres neste dia.`
            : 'Este dia está tomado.'}
        </p>
      </Cartao>

      {/* ─────────────────────────────────────── o mês ──── */}
      <Cartao>
        <div className="agenda-mes-topo">
          <button
            type="button"
            className="botao-topo"
            onClick={() => setMesVisivel(somarMeses(mesVisivel, -1))}
            aria-label="Mês anterior"
          >
            <Icone nome="anterior" tamanho={18} />
          </button>
          <h2>{capitalizar(formatarMesAno(mesVisivel))}</h2>
          <button
            type="button"
            className="botao-topo"
            onClick={() => setMesVisivel(somarMeses(mesVisivel, 1))}
            aria-label="Próximo mês"
          >
            <Icone nome="proximo" tamanho={18} />
          </button>
        </div>

        <div className="agenda-grade" role="grid" aria-label={formatarMesAno(mesVisivel)}>
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i} className="agenda-grade-inicial" aria-hidden>
              {inicialDiaSemana((i + primeiroDia) % 7)}
            </span>
          ))}

          {/* TODO dia é um botão — era o defeito D8 */}
          {grade.map((d) => {
            const p = partesDaData(d)!;
            const doMes = p.mes === mesCorrente;
            return (
              <button
                key={d}
                type="button"
                role="gridcell"
                className={[
                  'agenda-grade-dia',
                  doMes ? '' : 'agenda-grade-fora',
                  d === hoje ? 'agenda-grade-hoje' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-selected={d === diaEscolhido}
                aria-current={d === hoje ? 'date' : undefined}
                aria-label={`${formatarDataLonga(d)}${diasComAlgo.has(d) ? ', com atividades' : ''}`}
                onClick={() => escolherDia(d)}
              >
                <span className="num">{p.dia}</span>
                {diasComAlgo.has(d) && <span className="agenda-grade-ponto" aria-hidden />}
              </button>
            );
          })}
        </div>

        {mesVisivel !== hoje && (
          <button
            type="button"
            className="botao-texto"
            onClick={() => {
              setMesVisivel(hoje);
              setDiaEscolhido(hoje);
            }}
          >
            Voltar para hoje
          </button>
        )}
      </Cartao>

      {/* ─────────────────────────── o compromisso, para mexer ──── */}
      <Folha
        aberta={eventoAbertoObj !== null}
        aoFechar={() => setEventoAberto(null)}
        titulo="Compromisso"
      >
        {eventoAbertoObj && (
          <DetalheDoEvento
            evento={eventoAbertoObj}
            hoje={hoje}
            aoFechar={() => setEventoAberto(null)}
          />
        )}
      </Folha>

      {/* ───────────────────── organizar meu dia: prévia e confirmação ──── */}
      <Folha
        aberta={propostaAberta}
        aoFechar={() => setPropostaAberta(false)}
        titulo="Organizar este dia"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--e-4)' }}>
          <p className="campo-dica">
            Esta é uma sugestão. Nada muda enquanto você não confirmar.
          </p>

          <ul className="agenda-proposta">
            {proposta.encaixes.map((e) => (
              <li key={e.tarefaId}>
                <span className="agenda-proposta-hora num">{e.horario}</span>
                <span>
                  <strong>{e.titulo}</strong>
                  <small>{e.motivo}</small>
                </span>
              </li>
            ))}
          </ul>

          {proposta.naoCoube.length > 0 && (
            <div className="agenda-nao-coube">
              <p className="campo-rotulo">Não coube</p>
              <ul>
                {proposta.naoCoube.map((n) => (
                  <li key={n.tarefaId}>
                    {n.titulo} — {n.motivo}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div style={{ display: 'flex', gap: 'var(--e-3)', justifyContent: 'flex-end' }}>
            <Botao aparencia="discreto" onClick={() => setPropostaAberta(false)}>
              Agora não
            </Botao>
            <Botao
              aparencia="principal"
              onClick={() => {
                despachar({ tipo: 'aplicar-organizacao', proposta });
                setPropostaAberta(false);
              }}
            >
              Aplicar
            </Botao>
          </div>
        </div>
      </Folha>
    </>
  );
}

function rotuloDoDia(dia: Data, hoje: Data): string {
  const d = diasEntre(hoje, dia);
  if (d === 0) return 'Hoje';
  if (d === 1) return 'Amanhã';
  if (d === -1) return 'Ontem';
  return capitalizar(formatarDataLonga(dia).split(',')[0] ?? 'Dia');
}

/** Reexportado para a bancada poder conferir as janelas sem duplicar a conta. */
export { janelasLivres };
