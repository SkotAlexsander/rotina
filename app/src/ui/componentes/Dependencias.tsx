/**
 * Dependências entre tarefas — §12 do PDF e §17 do prompt 04.
 *
 *   Pesquisar → Escrever conteúdo → Criar apresentação → Apresentar
 *
 * O núcleo já sabia a parte difícil: quando uma tarefa é concluída, quem
 * dependia dela é avisada ("já pode começar"). O que faltava era como
 * DECLARAR que uma espera pela outra.
 *
 * Duas travas que evitam que a lista vire um nó:
 *
 *  1. **uma tarefa não pode depender de si mesma** — óbvio, e fácil de deixar
 *     passar numa lista que inclui a própria tarefa;
 *  2. **nem de quem já depende dela** — senão nasce um ciclo, as duas ficam
 *     eternamente "esperando a outra", e nenhuma nunca aparece como pronta
 *     para começar.
 */

import { useMemo, useState } from 'react';
import { useApp } from '@estado/AppContext';
import type { Tarefa } from '@nucleo/tipos';
import { Icone } from '@ui/icones/Icone';
import './Dependencias.css';

/** Alguém no encadeamento de `candidata` já depende de `alvo`? */
function criaCiclo(tarefas: Tarefa[], alvoId: string, candidataId: string): boolean {
  const porId = new Map(tarefas.map((t) => [t.id, t]));
  const visitados = new Set<string>();
  const fila = [candidataId];

  while (fila.length > 0) {
    const atual = fila.pop()!;
    if (atual === alvoId) return true;
    if (visitados.has(atual)) continue;
    visitados.add(atual);
    const t = porId.get(atual);
    if (t) fila.push(...t.dependeDe);
  }
  return false;
}

export function Dependencias({ tarefa }: { tarefa: Tarefa }) {
  const { estado, despachar } = useApp();
  const [escolhendo, setEscolhendo] = useState(false);

  const anteriores = useMemo(
    () => tarefa.dependeDe.map((id) => estado.tarefas.find((t) => t.id === id)).filter(Boolean) as Tarefa[],
    [tarefa.dependeDe, estado.tarefas],
  );

  const candidatas = useMemo(
    () =>
      estado.tarefas
        .filter((t) => t.id !== tarefa.id)
        /*
         * Concluída e arquivada ficam de fora: declarar que algo "espera" uma
         * tarefa que já foi feita não muda nada — nasce destravada. Ficavam na
         * lista só porque o filtro olhava um estado de cada vez; escolher uma
         * delas dava a impressão de que a declaração não tinha funcionado.
         */
        .filter((t) => t.status !== 'arquivada' && t.status !== 'concluida')
        .filter((t) => !tarefa.dependeDe.includes(t.id))
        .filter((t) => !criaCiclo(estado.tarefas, tarefa.id, t.id))
        .slice(0, 20),
    [estado.tarefas, tarefa.id, tarefa.dependeDe],
  );

  const pendentes = anteriores.filter((t) => t.status !== 'concluida');
  const travada = pendentes.length > 0;

  const mudar = (novos: string[]) =>
    despachar({ tipo: 'editar-tarefa', id: tarefa.id, mudancas: { dependeDe: novos } });

  return (
    <div className="detalhe-lembretes">
      <p className="campo-rotulo">Depende de {anteriores.length > 0 && `(${anteriores.length})`}</p>

      {travada && (
        <p className="dep-travada">
          <Icone nome="info" tamanho={15} />
          {pendentes.length === 1
            ? `Esta tarefa espera "${pendentes[0]!.titulo}".`
            : `Esta tarefa espera ${pendentes.length} outras.`}
        </p>
      )}

      {anteriores.length > 0 && (
        <ul className="dep-lista">
          {anteriores.map((t) => (
            <li key={t.id} className={t.status === 'concluida' ? 'dep-feita' : ''}>
              <Icone nome={t.status === 'concluida' ? 'check' : 'relogio'} tamanho={15} />
              <span>{t.titulo}</span>
              <button
                type="button"
                className="botao-topo"
                onClick={() => mudar(tarefa.dependeDe.filter((id) => id !== t.id))}
                aria-label={`Tirar a dependência de "${t.titulo}"`}
              >
                <Icone nome="x" tamanho={15} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {escolhendo ? (
        candidatas.length === 0 ? (
          <p className="campo-dica">Não há outra tarefa que possa vir antes desta.</p>
        ) : (
          <div className="dep-escolher">
            {candidatas.map((t) => (
              <button
                key={t.id}
                type="button"
                className="escolha dep-opcao"
                onClick={() => {
                  mudar([...tarefa.dependeDe, t.id]);
                  setEscolhendo(false);
                }}
              >
                {t.titulo}
              </button>
            ))}
            <button type="button" className="botao-texto" onClick={() => setEscolhendo(false)}>
              Cancelar
            </button>
          </div>
        )
      ) : (
        <button type="button" className="botao-texto" onClick={() => setEscolhendo(true)}>
          <Icone nome="mais" tamanho={15} />
          {anteriores.length === 0 ? 'Isto depende de outra tarefa' : 'Depende de mais uma'}
        </button>
      )}
    </div>
  );
}
