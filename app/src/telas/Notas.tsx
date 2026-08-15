/**
 * NOTAS — §34 do PDF e §35 do prompt 04.
 *
 * "Notas podem existir de forma independente ou vinculadas a tarefa, projeto
 * ou evento." As duas coisas importam, e por motivos diferentes:
 *
 *   solta      o resumo de um capítulo, o telefone da secretaria, a ideia que
 *              apareceu no ônibus. Não é tarefa: não se conclui.
 *   vinculada  o que ela precisa ter na mão QUANDO for fazer aquilo — e por
 *              isso aparece dentro da tarefa, não numa gaveta separada.
 *
 * A diferença entre nota e item da caixa de entrada: o da caixa é para
 * PROCESSAR (vira tarefa e some); a nota é para GUARDAR (fica).
 */

import { useMemo, useState } from 'react';
import { useApp } from '@estado/AppContext';
import type { Nota } from '@nucleo/tipos';
import { dataDoInstante, dataEmPalavras } from '@nucleo/datas';
import { normalizarTextoLongo, LIMITES } from '@nucleo/validacao';
import { buscar } from '@nucleo/busca';
import { Botao, Cartao, Vazio } from '@ui/componentes/basicos';
import { Folha } from '@ui/componentes/Folha';
import { Icone } from '@ui/icones/Icone';
import './Notas.css';

export function Notas() {
  const { estado, hoje, despachar } = useApp();
  const [aberta, setAberta] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);
  const [filtro, setFiltro] = useState('');

  const lista = useMemo(() => {
    const base = [...estado.notas].sort((a, b) =>
      (b.atualizadaEm ?? b.criadaEm).localeCompare(a.atualizadaEm ?? a.criadaEm),
    );
    if (filtro.trim().length < 2) return base;
    const achados = new Set(
      buscar(estado, filtro, hoje)
        .filter((a) => a.tipo === 'nota')
        .map((a) => a.id),
    );
    return base.filter((n) => achados.has(n.id));
  }, [estado, filtro, hoje]);

  const notaAberta = estado.notas.find((n) => n.id === aberta) ?? null;

  /** A que a nota está presa, em palavras. */
  const vinculoDe = (n: Nota): string | null => {
    if (n.tarefaId) return estado.tarefas.find((t) => t.id === n.tarefaId)?.titulo ?? null;
    if (n.projetoId) return estado.projetos.find((p) => p.id === n.projetoId)?.nome ?? null;
    if (n.eventoId) return estado.eventos.find((e) => e.id === n.eventoId)?.titulo ?? null;
    return null;
  };

  return (
    <>
      <Botao aparencia="secundario" icone="mais" onClick={() => setCriando(true)}>
        Nova nota
      </Botao>

      {estado.notas.length > 3 && (
        <Cartao>
          <div className="busca-campo">
            <Icone nome="busca" tamanho={18} />
            <label className="apenas-leitor" htmlFor="notas-filtro">
              Procurar nas notas
            </label>
            <input
              id="notas-filtro"
              type="search"
              value={filtro}
              onChange={(e) => setFiltro(e.target.value)}
              placeholder="Procurar nas notas"
            />
          </div>
        </Cartao>
      )}

      {lista.length === 0 ? (
        <Cartao>
          <Vazio
            icone="nota"
            titulo={filtro.trim() ? 'Nada com esse texto.' : 'Nenhuma nota ainda.'}
            descricao={
              filtro.trim()
                ? 'Tente outra palavra.'
                : 'O resumo de um capítulo, o telefone da secretaria, a ideia que apareceu no ônibus. O que não é tarefa, mas você não quer perder.'
            }
            acao={
              filtro.trim() ? undefined : (
                <Botao aparencia="secundario" icone="mais" onClick={() => setCriando(true)}>
                  Escrever a primeira
                </Botao>
              )
            }
          />
        </Cartao>
      ) : (
        <ul className="notas-grade">
          {lista.map((n) => {
            const vinculo = vinculoDe(n);
            return (
              <li key={n.id}>
                <button type="button" className="nota-cartao" onClick={() => setAberta(n.id)}>
                  <span className="nota-texto">{n.texto}</span>
                  <span className="nota-rodape">
                    {vinculo && (
                      <span className="nota-vinculo">
                        <Icone nome="tarefas" tamanho={12} />
                        {vinculo}
                      </span>
                    )}
                    <span>
                      {dataEmPalavras(dataDoInstante(n.atualizadaEm ?? n.criadaEm), hoje)}
                      {n.atualizadaEm && ' · editada'}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <Folha aberta={criando} aoFechar={() => setCriando(false)} titulo="Nova nota">
        <EditorDeNota aoFechar={() => setCriando(false)} />
      </Folha>

      <Folha aberta={notaAberta !== null} aoFechar={() => setAberta(null)} titulo="Nota">
        {notaAberta && (
          <EditorDeNota
            nota={notaAberta}
            aoFechar={() => setAberta(null)}
            aoExcluir={() => {
              despachar({ tipo: 'excluir-nota', id: notaAberta.id });
              setAberta(null);
            }}
          />
        )}
      </Folha>
    </>
  );
}

// ──────────────────────────────────────────────────────────── o editor ────

export function EditorDeNota({
  nota,
  tarefaId,
  projetoId,
  aoFechar,
  aoExcluir,
}: {
  nota?: Nota;
  /** quando a nota nasce de dentro de uma tarefa ou projeto */
  tarefaId?: string;
  projetoId?: string;
  aoFechar: () => void;
  aoExcluir?: () => void;
}) {
  const { despachar } = useApp();
  const [texto, setTexto] = useState(nota?.texto ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);

  const salvar = () => {
    const limpo = normalizarTextoLongo(texto);
    if (!limpo) {
      setErro('Escreva alguma coisa.');
      return;
    }
    if (limpo.length > LIMITES.nota) {
      setErro('Essa nota ficou longa demais.');
      return;
    }

    if (nota) despachar({ tipo: 'editar-nota', id: nota.id, texto: limpo });
    else
      despachar({
        tipo: 'criar-nota',
        nota: {
          texto: limpo,
          ...(tarefaId ? { tarefaId } : {}),
          ...(projetoId ? { projetoId } : {}),
        },
      });
    aoFechar();
  };

  return (
    <form
      noValidate
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--e-4)' }}
      onSubmit={(e) => {
        e.preventDefault();
        salvar();
      }}
    >
      <div className="campo">
        <label className="apenas-leitor" htmlFor="nota-texto">
          Texto da nota
        </label>
        <textarea
          id="nota-texto"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={10}
          placeholder="Escreva o que quiser guardar."
          maxLength={LIMITES.nota}
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
        />
        {erro && <p className="campo-erro">{erro}</p>}
      </div>

      <div style={{ display: 'flex', gap: 'var(--e-3)', justifyContent: 'flex-end' }}>
        <Botao aparencia="discreto" onClick={aoFechar}>
          Cancelar
        </Botao>
        <Botao aparencia="principal" type="submit">
          Salvar
        </Botao>
      </div>

      {aoExcluir && (
        <div className="detalhe-perigo">
          {confirmando ? (
            <div className="detalhe-confirmar">
              <p>
                <Icone nome="alerta" tamanho={16} /> Excluir apaga a nota de vez.
              </p>
              <div style={{ display: 'flex', gap: 'var(--e-2)' }}>
                <Botao aparencia="discreto" onClick={() => setConfirmando(false)}>
                  Cancelar
                </Botao>
                <Botao aparencia="perigo" onClick={aoExcluir}>
                  Excluir nota
                </Botao>
              </div>
            </div>
          ) : (
            <Botao aparencia="perigo" icone="lixeira" onClick={() => setConfirmando(true)}>
              Excluir nota
            </Botao>
          )}
        </div>
      )}
    </form>
  );
}
