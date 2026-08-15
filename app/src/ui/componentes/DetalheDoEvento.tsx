/**
 * O detalhe de um compromisso — editar, mexer no lembrete e excluir.
 *
 * Existe porque faltava, e a falta era um defeito e não uma funcionalidade a
 * menos: dava para criar um compromisso e **nunca mais corrigi-lo**. Errou a
 * hora da aula, ela ficava errada para sempre, avisando na hora errada.
 *
 * O §7 do prompt 07 lista o que tem que dar para fazer com um evento — criar,
 * mover, editar, excluir e visualizar. Só o criar existia.
 */

import { useState } from 'react';
import type { Data, Evento } from '@nucleo/tipos';
import { conflitosDe, itensDoDia } from '@nucleo/agenda';
import { formatarDataCompleta, duracaoEmPalavras, somarMinutos } from '@nucleo/datas';
import { montarLembrete } from '@nucleo/lembretes';
import { validarEvento } from '@nucleo/validacao';
import { useApp } from '@estado/AppContext';
import { novoId } from '@servicos/relogio';
import { Botao } from './basicos';
import { SeletorDeLembretes, LembretesSalvos } from './Lembretes';
import { Icone } from '@ui/icones/Icone';
import './componentes.css';

export function DetalheDoEvento({
  evento,
  hoje,
  aoFechar,
}: {
  evento: Evento;
  hoje: Data;
  aoFechar: () => void;
}) {
  const { despachar } = useApp();
  const [editando, setEditando] = useState(false);
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false);

  const fim = somarMinutos(evento.horaInicio, evento.duracaoMin);

  if (editando) {
    return (
      <FormularioDeEvento
        evento={evento}
        hoje={hoje}
        aoCancelar={() => setEditando(false)}
        aoSalvar={() => {
          setEditando(false);
          aoFechar();
        }}
      />
    );
  }

  return (
    <div className="detalhe">
      <h3 className="detalhe-titulo">{evento.titulo}</h3>
      {evento.descricao && <p className="detalhe-descricao">{evento.descricao}</p>}

      <dl className="detalhe-campos">
        <div className="detalhe-campo">
          <dt>Quando</dt>
          <dd>
            {formatarDataCompleta(evento.data)}
            <span className="detalhe-motivo">
              {evento.horaInicio} às {fim.hora}
              {fim.diasAdiante > 0 && ' do dia seguinte'} · {duracaoEmPalavras(evento.duracaoMin)}
            </span>
          </dd>
        </div>
        {evento.local && (
          <div className="detalhe-campo">
            <dt>Onde</dt>
            <dd>{evento.local}</dd>
          </div>
        )}
      </dl>

      <div>
        <p className="campo-rotulo">Lembretes</p>
        {evento.lembretes.some((l) => l.status === 'agendado') ? (
          <LembretesSalvos
            lembretes={evento.lembretes}
            hoje={hoje}
            aoRemover={(id) =>
              despachar({
                tipo: 'editar-evento',
                id: evento.id,
                mudancas: {
                  lembretes: evento.lembretes.map((l) =>
                    l.id === id ? { ...l, status: 'cancelado' as const } : l,
                  ),
                },
              })
            }
          />
        ) : (
          <p className="campo-dica">Nenhum. Use “Editar” para colocar um.</p>
        )}
      </div>

      <div className="detalhe-acoes">
        <Botao aparencia="principal" icone="lapis" onClick={() => setEditando(true)}>
          Editar
        </Botao>
      </div>

      <div className="detalhe-perigo">
        {confirmandoExclusao ? (
          <div className="detalhe-confirmar">
            <p>
              <Icone nome="alerta" tamanho={16} /> Excluir apaga o compromisso e os lembretes
              dele. Não tem volta.
            </p>
            <div style={{ display: 'flex', gap: 'var(--e-2)' }}>
              <Botao aparencia="discreto" onClick={() => setConfirmandoExclusao(false)}>
                Cancelar
              </Botao>
              <Botao
                aparencia="perigo"
                onClick={() => {
                  despachar({ tipo: 'excluir-evento', id: evento.id });
                  aoFechar();
                }}
              >
                Excluir mesmo assim
              </Botao>
            </div>
          </div>
        ) : (
          <Botao aparencia="perigo" icone="lixeira" onClick={() => setConfirmandoExclusao(true)}>
            Excluir compromisso
          </Botao>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────── o formulário ────

function FormularioDeEvento({
  evento,
  hoje,
  aoSalvar,
  aoCancelar,
}: {
  evento: Evento;
  hoje: Data;
  aoSalvar: () => void;
  aoCancelar: () => void;
}) {
  const { estado, despachar } = useApp();

  const [titulo, setTitulo] = useState(evento.titulo);
  const [data, setData] = useState<string>(evento.data);
  const [horario, setHorario] = useState(evento.horaInicio);
  const [duracao, setDuracao] = useState(String(evento.duracaoMin));
  const [local, setLocal] = useState(evento.local ?? '');
  const [descricao, setDescricao] = useState(evento.descricao ?? '');
  const [novosLembretes, setNovosLembretes] = useState<number[]>([]);
  const [erros, setErros] = useState<string[]>([]);
  const [conflitoAceito, setConflitoAceito] = useState(false);

  /* o próprio compromisso não conta como conflito consigo mesmo */
  const conflitos =
    data && horario
      ? conflitosDe(
          {
            data: data as Data,
            horario,
            duracaoMin: Number(duracao) || 60,
            ignorarId: evento.id,
          },
          itensDoDia(estado.tarefas, estado.eventos, data as Data),
        )
      : [];

  const salvar = () => {
    const r = validarEvento({ titulo, data, horario, duracaoMin: duracao, descricao });
    if (!r.ok) {
      setErros(r.erros ?? [r.erro]);
      return;
    }
    if (conflitos.length > 0 && !conflitoAceito) return;

    const acrescentados = novosLembretes.map((m) =>
      montarLembrete(novoId(), r.valor.data, r.valor.horario, m),
    );

    despachar({
      tipo: 'editar-evento',
      id: evento.id,
      mudancas: {
        titulo: r.valor.titulo,
        data: r.valor.data!,
        horaInicio: r.valor.horario!,
        duracaoMin: r.valor.duracaoMin ?? 60,
        local: local.trim() || undefined,
        descricao: r.valor.descricao,
        ...(acrescentados.length > 0
          ? { lembretes: [...evento.lembretes, ...acrescentados] }
          : {}),
      },
    });
    aoSalvar();
  };

  return (
    <form
      // ver a nota em FormularioTarefa: a validação é a nossa, em português
      noValidate
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--e-4)' }}
      onSubmit={(e) => {
        e.preventDefault();
        salvar();
      }}
    >
      <div className="campo">
        <label className="campo-rotulo" htmlFor="evento-titulo">
          O que é
        </label>
        <input id="evento-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
      </div>

      <div className="campo">
        <label className="campo-rotulo" htmlFor="evento-data">
          Dia
        </label>
        <input
          id="evento-data"
          type="date"
          value={data}
          onChange={(e) => {
            setData(e.target.value);
            setConflitoAceito(false);
          }}
        />
      </div>

      <div style={{ display: 'flex', gap: 'var(--e-3)' }}>
        <div className="campo" style={{ flex: 1 }}>
          <label className="campo-rotulo" htmlFor="evento-hora">
            Começa
          </label>
          <input
            id="evento-hora"
            type="time"
            value={horario}
            onChange={(e) => {
              setHorario(e.target.value);
              setConflitoAceito(false);
            }}
          />
        </div>
        <div className="campo" style={{ flex: 1 }}>
          <label className="campo-rotulo" htmlFor="evento-duracao">
            Duração (min)
          </label>
          <input
            id="evento-duracao"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            value={duracao}
            onChange={(e) => {
              setDuracao(e.target.value);
              setConflitoAceito(false);
            }}
          />
        </div>
      </div>

      <div className="campo">
        <label className="campo-rotulo" htmlFor="evento-local">
          Onde (opcional)
        </label>
        <input
          id="evento-local"
          value={local}
          onChange={(e) => setLocal(e.target.value)}
          placeholder="Bloco A — Sala 201"
        />
      </div>

      {conflitos.length > 0 && (
        <div className="aviso aviso-atencao" style={{ position: 'static' }}>
          <Icone nome="alerta" tamanho={18} className="aviso-marca" />
          <span className="aviso-texto">
            Você já tem <strong>{conflitos[0]!.titulo}</strong> nesse horário.
            {conflitoAceito && ' Vai ficar junto mesmo assim.'}
          </span>
          {!conflitoAceito && (
            <button type="button" className="botao-texto" onClick={() => setConflitoAceito(true)}>
              Manter assim
            </button>
          )}
        </div>
      )}

      <SeletorDeLembretes
        data={data as Data}
        horario={horario || undefined}
        escolhidos={novosLembretes}
        aoMudar={setNovosLembretes}
        hoje={hoje}
      />

      <div className="campo">
        <label className="campo-rotulo" htmlFor="evento-descricao">
          Detalhes
        </label>
        <textarea
          id="evento-descricao"
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
        />
      </div>

      {erros.length > 0 && (
        <ul className="campo-erro" style={{ display: 'grid', gap: 'var(--e-1)' }}>
          {erros.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}

      <div style={{ display: 'flex', gap: 'var(--e-3)', justifyContent: 'flex-end' }}>
        <Botao aparencia="discreto" onClick={aoCancelar}>
          Cancelar
        </Botao>
        <Botao
          aparencia="principal"
          type="submit"
          disabled={conflitos.length > 0 && !conflitoAceito}
        >
          Salvar
        </Botao>
      </div>
    </form>
  );
}
