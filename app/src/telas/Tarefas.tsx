/**
 * TAREFAS — a lista completa, com o que o §7 do prompt 07 exige poder fazer:
 * criar, concluir, reabrir, reagendar, arquivar e excluir.
 *
 * Os filtros são os do §16 do prompt 02, e um a mais que o material não pede
 * mas o uso cobra: **Sem data**. Sem ele, tudo o que foi capturado sem prazo
 * some da vista e vira dívida invisível.
 */

import { useMemo, useState } from 'react';
import { useApp } from '@estado/AppContext';
import type { Data, Tarefa } from '@nucleo/tipos';
import { ordenarPorPrioridade, calcularPrioridade } from '@nucleo/prioridade';
import { tarefasAtrasadas } from '@nucleo/agenda';
import { dataEmPalavras, duracaoEmPalavras, formatarDataCompleta, somarDias } from '@nucleo/datas';
import { recorrenciaEmPalavras } from '@nucleo/recorrencia';
import { montarLembrete } from '@nucleo/lembretes';
import { novoId } from '@servicos/relogio';
import { Botao, Cartao, Vazio, Selo } from '@ui/componentes/basicos';
import { ItemTarefa } from '@ui/componentes/ItemTarefa';
import { Folha } from '@ui/componentes/Folha';
import { SeletorDeLembretes, LembretesSalvos } from '@ui/componentes/Lembretes';
import { NotasDoItem } from '@ui/componentes/NotasDoItem';
import { Dependencias } from '@ui/componentes/Dependencias';
import '@ui/componentes/Categorias.css';
import { Icone } from '@ui/icones/Icone';
import './Tarefas.css';

type Filtro = 'abertas' | 'hoje' | 'atrasadas' | 'sem-data' | 'concluidas';

const FILTROS: { valor: Filtro; rotulo: string }[] = [
  { valor: 'abertas', rotulo: 'Abertas' },
  { valor: 'hoje', rotulo: 'Hoje' },
  { valor: 'atrasadas', rotulo: 'Atrasadas' },
  { valor: 'sem-data', rotulo: 'Sem data' },
  { valor: 'concluidas', rotulo: 'Concluídas' },
];

export function Tarefas({ aoAdicionar }: { aoAdicionar: () => void }) {
  const { estado, hoje, despachar } = useApp();
  const [filtro, setFiltro] = useState<Filtro>('abertas');
  const [aberta, setAberta] = useState<string | null>(null);
  const [categoriaFiltrada, setCategoriaFiltrada] = useState<string | null>(null);

  /** Só as categorias que alguma tarefa aberta realmente usa. */
  const categoriasEmUso = useMemo(() => {
    const contagem = new Map<string, number>();
    for (const t of estado.tarefas) {
      if (t.status === 'arquivada' || t.status === 'concluida') continue;
      if (!t.categoriaId) continue;
      contagem.set(t.categoriaId, (contagem.get(t.categoriaId) ?? 0) + 1);
    }
    return estado.categorias
      .filter((c) => contagem.has(c.id))
      .map((c) => ({ ...c, quantas: contagem.get(c.id)! }));
  }, [estado.tarefas, estado.categorias]);

  const contagens = useMemo(() => {
    const ativas = estado.tarefas.filter((t) => t.status !== 'arquivada');
    return {
      abertas: ativas.filter((t) => t.status !== 'concluida').length,
      hoje: ativas.filter((t) => t.data === hoje && t.status !== 'concluida').length,
      atrasadas: tarefasAtrasadas(estado.tarefas, hoje).length,
      'sem-data': ativas.filter((t) => !t.data && t.status !== 'concluida').length,
      concluidas: ativas.filter((t) => t.status === 'concluida').length,
    } satisfies Record<Filtro, number>;
  }, [estado.tarefas, hoje]);

  const lista = useMemo(() => {
    const ativas = estado.tarefas.filter((t) => t.status !== 'arquivada');
    const filtradas =
      filtro === 'abertas'
        ? ativas.filter((t) => t.status !== 'concluida')
        : filtro === 'hoje'
          ? ativas.filter((t) => t.data === hoje && t.status !== 'concluida')
          : filtro === 'atrasadas'
            ? tarefasAtrasadas(estado.tarefas, hoje)
            : filtro === 'sem-data'
              ? ativas.filter((t) => !t.data && t.status !== 'concluida')
              : ativas.filter((t) => t.status === 'concluida');

    const porArea = categoriaFiltrada
      ? filtradas.filter((t) => t.categoriaId === categoriaFiltrada)
      : filtradas;

    if (filtro === 'concluidas') {
      // as mais recentes primeiro: é assim que se procura o que acabou de sair
      return [...porArea].sort((a, b) => (b.concluidaEm ?? '').localeCompare(a.concluidaEm ?? ''));
    }
    return ordenarPorPrioridade(porArea, hoje);
  }, [estado.tarefas, filtro, hoje, categoriaFiltrada]);

  const alternar = (id: string) => {
    const t = estado.tarefas.find((x) => x.id === id);
    if (!t) return;
    despachar(t.status === 'concluida' ? { tipo: 'reabrir-tarefa', id } : { tipo: 'concluir-tarefa', id });
  };

  const tarefaAberta = estado.tarefas.find((t) => t.id === aberta) ?? null;

  return (
    <>
      {/* a faixa rola de lado no celular; o filtro ativo é sempre alcançável */}
      <div className="tarefas-filtros" role="group" aria-label="Filtrar tarefas">
        {FILTROS.map((f) => (
          <button
            key={f.valor}
            type="button"
            className="tarefas-filtro"
            aria-pressed={filtro === f.valor}
            onClick={() => setFiltro(f.valor)}
          >
            {f.rotulo}
            {contagens[f.valor] > 0 && (
              <span className="tarefas-filtro-conta num">{contagens[f.valor]}</span>
            )}
          </button>
        ))}
      </div>

      {/*
        A segunda faixa só aparece quando há categoria em uso.
        Um filtro que não filtra nada é ruído — e o §37 do prompt 04 manda
        deixar na frente só o que ajuda a decidir agora.
      */}
      {categoriasEmUso.length > 0 && (
        <div className="tarefas-filtros" role="group" aria-label="Filtrar por categoria">
          <button
            type="button"
            className="tarefas-filtro"
            aria-pressed={categoriaFiltrada === null}
            onClick={() => setCategoriaFiltrada(null)}
          >
            Todas as áreas
          </button>
          {categoriasEmUso.map((c) => (
            <button
              key={c.id}
              type="button"
              className="tarefas-filtro"
              aria-pressed={categoriaFiltrada === c.id}
              onClick={() => setCategoriaFiltrada(categoriaFiltrada === c.id ? null : c.id)}
            >
              {c.nome}
              <span className="tarefas-filtro-conta num">{c.quantas}</span>
            </button>
          ))}
        </div>
      )}

      <Cartao>
        {lista.length === 0 ? (
          <Vazio
            icone="tarefas"
            titulo={vazioTitulo(filtro)}
            descricao={vazioDescricao(filtro)}
            acao={
              filtro === 'abertas' ? (
                <Botao aparencia="secundario" icone="mais" onClick={aoAdicionar}>
                  Criar tarefa
                </Botao>
              ) : undefined
            }
          />
        ) : (
          <div className="lista">
            {lista.map((t) => (
              <ItemTarefa
                key={t.id}
                tarefa={t}
                hoje={hoje}
                aoAlternar={alternar}
                aoAbrir={setAberta}
                mostrarProjeto={nomeDoProjeto(estado.projetos, t.projetoId)}
              />
            ))}
          </div>
        )}
      </Cartao>

      <Folha aberta={tarefaAberta !== null} aoFechar={() => setAberta(null)} titulo="Tarefa">
        {tarefaAberta && (
          <DetalheDaTarefa
            tarefa={tarefaAberta}
            hoje={hoje}
            projeto={nomeDoProjeto(estado.projetos, tarefaAberta.projetoId)}
            aoFechar={() => setAberta(null)}
          />
        )}
      </Folha>
    </>
  );
}

function nomeDoProjeto(
  projetos: { id: string; nome: string }[],
  id: string | undefined,
): string | undefined {
  if (!id) return undefined;
  return projetos.find((p) => p.id === id)?.nome;
}

const vazioTitulo = (f: Filtro) =>
  ({
    abertas: 'Nada em aberto.',
    hoje: 'Nada para hoje.',
    atrasadas: 'Nada atrasado.',
    'sem-data': 'Nada solto por aqui.',
    concluidas: 'Ainda não há nada concluído.',
  })[f];

const vazioDescricao = (f: Filtro) =>
  ({
    abertas: 'Sua lista está limpa.',
    hoje: 'Seu dia está livre.',
    atrasadas: 'Você está em dia com os prazos.',
    'sem-data': 'Tudo o que existe tem um dia marcado.',
    concluidas: 'O que você concluir aparece aqui.',
  })[f];

// ───────────────────────────────────────────────────────────── detalhe ────

/**
 * O detalhe de uma tarefa — §22 do prompt 04 para o adiar, com as opções que
 * ele lista, e o §7 do prompt 07 para o resto das ações.
 *
 * Excluir pede confirmação. Não porque é bonito perguntar, mas porque é a
 * única ação daqui que não tem volta.
 */
function DetalheDaTarefa({
  tarefa,
  hoje,
  projeto,
  aoFechar,
}: {
  tarefa: Tarefa;
  hoje: Data;
  projeto: string | undefined;
  aoFechar: () => void;
}) {
  const { estado, despachar } = useApp();
  const categoria = estado.categorias.find((c) => c.id === tarefa.categoriaId)?.nome;
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false);
  const [novosLembretes, setNovosLembretes] = useState<number[]>([]);
  const p = calcularPrioridade(tarefa, hoje);
  const concluida = tarefa.status === 'concluida';

  const adiar = (para: Data | null) => {
    despachar({ tipo: 'adiar-tarefa', id: tarefa.id, para });
    aoFechar();
  };

  return (
    <div className="detalhe">
      <h3 className="detalhe-titulo">{tarefa.titulo}</h3>

      {tarefa.descricao && <p className="detalhe-descricao">{tarefa.descricao}</p>}

      <dl className="detalhe-campos">
        <Campo rotulo="Prioridade">
          <Selo tom={p.nivel}>{p.nivel === 'normal' ? 'Normal' : p.nivel === 'urgente' ? 'Urgente' : 'Importante'}</Selo>
          <span className="detalhe-motivo">
            {p.definidaPelaPessoa ? 'você definiu' : p.motivo}
          </span>
        </Campo>

        {tarefa.data && (
          <Campo rotulo="Quando">
            {formatarDataCompleta(tarefa.data)}
            {tarefa.horario && ` · ${tarefa.horario}`}
            <span className="detalhe-motivo">{dataEmPalavras(tarefa.data, hoje)}</span>
          </Campo>
        )}

        {tarefa.duracaoMin && <Campo rotulo="Duração">{duracaoEmPalavras(tarefa.duracaoMin)}</Campo>}
        {tarefa.recorrencia && (
          <Campo rotulo="Repete">{recorrenciaEmPalavras(tarefa.recorrencia)}</Campo>
        )}
        {tarefa.importancia && <Campo rotulo="Importância">{ROTULO_IMPORTANCIA[tarefa.importancia]}</Campo>}
        {tarefa.gravidade && <Campo rotulo="Gravidade">{ROTULO_GRAVIDADE[tarefa.gravidade]}</Campo>}
        {categoria && <Campo rotulo="Categoria">{categoria}</Campo>}
        {projeto && <Campo rotulo="Projeto">{projeto}</Campo>}
        {tarefa.tags.length > 0 && (
          <Campo rotulo="Tags">
            {tarefa.tags.map((t) => (
              <span key={t} className="tag">
                #{t}
              </span>
            ))}
          </Campo>
        )}

        {tarefa.adiamentos.length > 0 && (
          <Campo rotulo="Adiada">
            {tarefa.adiamentos.length === 1 ? 'uma vez' : `${tarefa.adiamentos.length} vezes`}
            <span className="detalhe-motivo">sem drama — está registrado, não cobrado</span>
          </Campo>
        )}
      </dl>

      {/* ── lembretes: ver, tirar e acrescentar ─────────────────────── */}
      {!concluida && (
        <div className="detalhe-lembretes">
          <p className="campo-rotulo">Lembretes</p>
          <LembretesSalvos
            lembretes={tarefa.lembretes}
            hoje={hoje}
            aoRemover={(idDoLembrete) =>
              despachar({
                tipo: 'editar-tarefa',
                id: tarefa.id,
                mudancas: {
                  lembretes: tarefa.lembretes.map((l) =>
                    l.id === idDoLembrete ? { ...l, status: 'cancelado' as const } : l,
                  ),
                },
              })
            }
          />
          {tarefa.data ? (
            <SeletorDeLembretes
              data={tarefa.data}
              horario={tarefa.horario}
              escolhidos={novosLembretes}
              aoMudar={(minutos) => {
                setNovosLembretes(minutos);
                /*
                 * Marcar já salva. Num detalhe sem botão "salvar", segurar a
                 * escolha até um clique que não existe é perder o que ela fez.
                 */
                const acrescentar = minutos.filter(
                  (m) => !tarefa.lembretes.some((l) => l.status === 'agendado' && l.minutosAntes === m),
                );
                if (acrescentar.length === 0) return;
                despachar({
                  tipo: 'editar-tarefa',
                  id: tarefa.id,
                  mudancas: {
                    lembretes: [
                      ...tarefa.lembretes,
                      ...acrescentar.map((m) =>
                        montarLembrete(novoId(), tarefa.data, tarefa.horario, m),
                      ),
                    ],
                  },
                });
                setNovosLembretes([]);
              }}
              hoje={hoje}
            />
          ) : (
            <p className="campo-dica">
              <Icone nome="info" tamanho={14} />
              Marque um dia para poder ser lembrada.
            </p>
          )}
        </div>
      )}

      {!concluida && <Dependencias tarefa={tarefa} />}

      <NotasDoItem tarefaId={tarefa.id} />

      {!concluida && (
        <>
          <p className="campo-rotulo">Deixar para</p>
          <div className="fileira-escolhas">
            <button type="button" className="escolha" onClick={() => adiar(somarDias(hoje, 1))}>
              Amanhã
            </button>
            <button type="button" className="escolha" onClick={() => adiar(somarDias(hoje, 7))}>
              Semana que vem
            </button>
            <button type="button" className="escolha" onClick={() => adiar(null)}>
              Sem data
            </button>
          </div>
        </>
      )}

      <div className="detalhe-acoes">
        <Botao
          aparencia="principal"
          icone="check"
          onClick={() => {
            despachar(
              concluida
                ? { tipo: 'reabrir-tarefa', id: tarefa.id }
                : { tipo: 'concluir-tarefa', id: tarefa.id },
            );
            aoFechar();
          }}
        >
          {concluida ? 'Reabrir' : 'Concluir'}
        </Botao>

        <Botao
          aparencia="secundario"
          onClick={() => {
            despachar({ tipo: 'arquivar-tarefa', id: tarefa.id });
            aoFechar();
          }}
        >
          Arquivar
        </Botao>
      </div>

      {/* excluir fica separado, e confirma: é a única ação sem volta */}
      <div className="detalhe-perigo">
        {confirmandoExclusao ? (
          <div className="detalhe-confirmar">
            <p>
              <Icone nome="alerta" tamanho={16} /> Excluir apaga de vez. Se for só para tirar
              da frente, use Arquivar.
            </p>
            <div style={{ display: 'flex', gap: 'var(--e-2)' }}>
              <Botao aparencia="discreto" onClick={() => setConfirmandoExclusao(false)}>
                Cancelar
              </Botao>
              <Botao
                aparencia="perigo"
                onClick={() => {
                  despachar({ tipo: 'excluir-tarefa', id: tarefa.id });
                  aoFechar();
                }}
              >
                Excluir mesmo assim
              </Botao>
            </div>
          </div>
        ) : (
          <Botao aparencia="perigo" icone="lixeira" onClick={() => setConfirmandoExclusao(true)}>
            Excluir
          </Botao>
        )}
      </div>
    </div>
  );
}

const ROTULO_IMPORTANCIA = {
  baixa: 'Baixa',
  media: 'Média',
  alta: 'Alta',
  muito_alta: 'Muito alta',
} as const;

const ROTULO_GRAVIDADE = {
  normal: 'Normal',
  atencao: 'Atenção',
  critica: 'Crítica',
  urgente: 'Urgente',
} as const;

function Campo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="detalhe-campo">
      <dt>{rotulo}</dt>
      <dd>{children}</dd>
    </div>
  );
}
