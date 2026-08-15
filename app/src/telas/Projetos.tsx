/**
 * PROJETOS — §11 do PDF e §16 do prompt 04.
 *
 * O progresso é DERIVADO das tarefas, nunca guardado (§3 do prompt 06). E o
 * projeto sem nenhuma tarefa mostra "sem tarefas ainda", não `NaN%` — que era
 * o defeito D9 da auditoria.
 *
 * Excluir um projeto não apaga as tarefas dele: elas ficam soltas na lista.
 * Apagar trabalho junto com a pasta é a forma mais rápida de perder dado sem
 * querer.
 */

import { useMemo, useState } from 'react';
import { useApp } from '@estado/AppContext';
import type { Projeto as TipoProjeto } from '@nucleo/tipos';
import { progressoDoProjeto, projetosEmRisco } from '@nucleo/estatisticas';
import { dataEmPalavras, formatarDataCompleta } from '@nucleo/datas';
import { validarTitulo, validarTextoOpcional, validarData, LIMITES } from '@nucleo/validacao';
import { ordenarPorPrioridade } from '@nucleo/prioridade';
import { Botao, Cartao, Vazio, BarraDeProgresso } from '@ui/componentes/basicos';
import { ItemTarefa } from '@ui/componentes/ItemTarefa';
import { Folha } from '@ui/componentes/Folha';
import { NotasDoItem } from '@ui/componentes/NotasDoItem';
import { Icone } from '@ui/icones/Icone';
import './Projetos.css';

export function Projetos() {
  const { estado, hoje } = useApp();
  const [criando, setCriando] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);

  const emRisco = useMemo(() => new Map(projetosEmRisco(estado, hoje).map((r) => [r.projeto.id, r])), [estado, hoje]);
  const ativos = estado.projetos.filter((p) => p.status !== 'arquivado');
  const projetoAberto = estado.projetos.find((p) => p.id === aberto) ?? null;

  return (
    <>
      {ativos.length === 0 ? (
        <Cartao>
          <Vazio
            icone="projetos"
            titulo="Nenhum projeto ainda."
            descricao="Projeto é para o que tem várias etapas — um trabalho da faculdade, o TCC, uma matéria inteira."
            acao={
              <Botao aparencia="secundario" icone="mais" onClick={() => setCriando(true)}>
                Criar projeto
              </Botao>
            }
          />
        </Cartao>
      ) : (
        <>
          <Botao aparencia="secundario" icone="mais" onClick={() => setCriando(true)}>
            Novo projeto
          </Botao>

          <ul className="projetos-grade">
            {ativos.map((p) => {
              const prog = progressoDoProjeto(estado, p.id);
              const risco = emRisco.get(p.id);
              return (
                <li key={p.id}>
                  <button type="button" className="projeto-cartao" onClick={() => setAberto(p.id)}>
                    <span className="projeto-topo">
                      <strong>{p.nome}</strong>
                      {/* D9: sem tarefa devolve null, e a tela diz isso em palavras */}
                      <span className="projeto-pct num">
                        {prog.percentual === null ? '—' : `${prog.percentual}%`}
                      </span>
                    </span>

                    {p.descricao && <span className="projeto-descricao">{p.descricao}</span>}

                    <BarraDeProgresso
                      percentual={prog.percentual ?? 0}
                      rotulo={`Progresso de ${p.nome}`}
                    />

                    <span className="projeto-meta">
                      {prog.total === 0
                        ? 'sem tarefas ainda'
                        : `${prog.concluidas} de ${prog.total} ${prog.total === 1 ? 'tarefa' : 'tarefas'}`}
                      {p.prazo && ` · vence ${dataEmPalavras(p.prazo, hoje)}`}
                    </span>

                    {risco && (
                      <span className="projeto-risco">
                        <Icone nome="alerta" tamanho={15} />
                        {risco.aviso}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <Folha aberta={criando} aoFechar={() => setCriando(false)} titulo="Novo projeto">
        <FormularioDeProjeto aoFechar={() => setCriando(false)} />
      </Folha>

      <Folha
        aberta={projetoAberto !== null}
        aoFechar={() => setAberto(null)}
        titulo={projetoAberto?.nome ?? 'Projeto'}
      >
        {projetoAberto && (
          <DetalheDoProjeto projeto={projetoAberto} aoFechar={() => setAberto(null)} />
        )}
      </Folha>

      {ativos.length > 0 && (
        <p className="campo-dica">
          Para ligar uma tarefa a um projeto, abra o projeto e use “Trazer tarefa”.
        </p>
      )}
    </>
  );
}

function FormularioDeProjeto({ aoFechar }: { aoFechar: () => void }) {
  const { despachar } = useApp();
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [prazo, setPrazo] = useState('');
  const [erros, setErros] = useState<string[]>([]);

  return (
    <form
      noValidate
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--e-4)' }}
      onSubmit={(e) => {
        e.preventDefault();
        const problemas: string[] = [];
        const n = validarTitulo(nome);
        if (!n.ok) problemas.push(n.erro);
        const d = validarTextoOpcional(descricao, LIMITES.descricao, 'A descrição');
        if (!d.ok) problemas.push(d.erro);
        const p = validarData(prazo);
        if (!p.ok) problemas.push(p.erro);
        if (problemas.length > 0) {
          setErros(problemas);
          return;
        }
        despachar({
          tipo: 'criar-projeto',
          projeto: {
            nome: n.ok ? n.valor : nome,
            ...(d.ok && d.valor !== undefined ? { descricao: d.valor } : {}),
            ...(p.ok && p.valor !== undefined ? { prazo: p.valor } : {}),
          },
        });
        aoFechar();
      }}
    >
      <div className="campo">
        <label className="campo-rotulo" htmlFor="projeto-nome">
          Nome do projeto
        </label>
        <input
          id="projeto-nome"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          placeholder="TCC"
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
        />
      </div>

      <div className="campo">
        <label className="campo-rotulo" htmlFor="projeto-descricao">
          Do que se trata (opcional)
        </label>
        <textarea
          id="projeto-descricao"
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
        />
      </div>

      <div className="campo">
        <label className="campo-rotulo" htmlFor="projeto-prazo">
          Prazo (opcional)
        </label>
        <input
          id="projeto-prazo"
          type="date"
          value={prazo}
          onChange={(e) => setPrazo(e.target.value)}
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
        <Botao aparencia="discreto" onClick={aoFechar}>
          Cancelar
        </Botao>
        <Botao aparencia="principal" type="submit">
          Criar projeto
        </Botao>
      </div>
    </form>
  );
}

function DetalheDoProjeto({ projeto, aoFechar }: { projeto: TipoProjeto; aoFechar: () => void }) {
  const { estado, hoje, despachar } = useApp();
  const [confirmando, setConfirmando] = useState(false);
  const [trazendo, setTrazendo] = useState(false);

  const prog = progressoDoProjeto(estado, projeto.id);
  const doProjeto = ordenarPorPrioridade(
    estado.tarefas.filter((t) => t.projetoId === projeto.id && t.status !== 'arquivada'),
    hoje,
  );
  const soltas = estado.tarefas.filter(
    (t) => !t.projetoId && t.status !== 'concluida' && t.status !== 'arquivada',
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--e-4)' }}>
      {projeto.descricao && <p style={{ color: 'var(--texto-2)' }}>{projeto.descricao}</p>}
      {projeto.prazo && (
        <p className="campo-dica">Prazo: {formatarDataCompleta(projeto.prazo)}</p>
      )}

      <BarraDeProgresso percentual={prog.percentual ?? 0} rotulo="Progresso" />
      <p className="campo-dica">
        {prog.total === 0
          ? 'Nenhuma tarefa neste projeto ainda.'
          : `${prog.concluidas} de ${prog.total} concluídas.`}
      </p>

      {doProjeto.length > 0 && (
        <div className="lista">
          {doProjeto.map((t) => (
            <ItemTarefa
              key={t.id}
              tarefa={t}
              hoje={hoje}
              aoAlternar={(id) => {
                const alvo = estado.tarefas.find((x) => x.id === id);
                if (!alvo) return;
                despachar(
                  alvo.status === 'concluida'
                    ? { tipo: 'reabrir-tarefa', id }
                    : { tipo: 'concluir-tarefa', id },
                );
              }}
            />
          ))}
        </div>
      )}

      <NotasDoItem projetoId={projeto.id} />

      {trazendo ? (
        soltas.length === 0 ? (
          <p className="campo-dica">Não há tarefa solta para trazer.</p>
        ) : (
          <div className="projeto-trazer">
            <p className="campo-rotulo">Trazer para este projeto</p>
            {soltas.slice(0, 12).map((t) => (
              <button
                key={t.id}
                type="button"
                className="escolha foco-opcao"
                onClick={() => {
                  despachar({
                    tipo: 'editar-tarefa',
                    id: t.id,
                    mudancas: { projetoId: projeto.id },
                  });
                  setTrazendo(false);
                }}
              >
                {t.titulo}
              </button>
            ))}
          </div>
        )
      ) : (
        <Botao aparencia="secundario" icone="mais" onClick={() => setTrazendo(true)}>
          Trazer tarefa
        </Botao>
      )}

      {projeto.status !== 'concluido' && prog.total > 0 && prog.percentual === 100 && (
        <Botao
          aparencia="principal"
          icone="check"
          onClick={() => {
            despachar({ tipo: 'editar-projeto', id: projeto.id, mudancas: { status: 'concluido' } });
            aoFechar();
          }}
        >
          Marcar projeto como concluído
        </Botao>
      )}

      <div className="detalhe-perigo">
        {confirmando ? (
          <div className="detalhe-confirmar">
            <p>
              <Icone nome="info" tamanho={16} /> As tarefas do projeto NÃO são apagadas — elas
              ficam soltas na sua lista.
            </p>
            <div style={{ display: 'flex', gap: 'var(--e-2)' }}>
              <Botao aparencia="discreto" onClick={() => setConfirmando(false)}>
                Cancelar
              </Botao>
              <Botao
                aparencia="perigo"
                onClick={() => {
                  despachar({ tipo: 'excluir-projeto', id: projeto.id });
                  aoFechar();
                }}
              >
                Excluir projeto
              </Botao>
            </div>
          </div>
        ) : (
          <Botao aparencia="perigo" icone="lixeira" onClick={() => setConfirmando(true)}>
            Excluir projeto
          </Botao>
        )}
      </div>
    </div>
  );
}
