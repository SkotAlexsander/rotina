/**
 * A linha de tarefa — o componente mais usado do aplicativo inteiro.
 *
 * Aqui mora a correção do achado mais grave da auditoria: no protótipo, o
 * controle de concluir tinha **21×21px**. O mínimo é 44×44 (WCAG 2.5.5), e o
 * §7 do prompt 02 pede área de toque adequada justamente para "checkbox" e
 * "tarefas". O círculo desenhado continua com 22px — é o alvo INVISÍVEL que
 * cresce, com padding, para 44.
 *
 * E o §13 do PDF de design pede que dê para entender o que é, quando é, a
 * prioridade e o estado **sem abrir a tarefa**.
 */

import type { Data, Tarefa } from '@nucleo/tipos';
import { calcularPrioridade } from '@nucleo/prioridade';
import { dataEmPalavras, duracaoEmPalavras } from '@nucleo/datas';
import { Icone } from '@ui/icones/Icone';
import './ItemTarefa.css';

const ROTULO_PRIORIDADE = {
  urgente: 'Urgente',
  importante: 'Importante',
  normal: 'Normal',
} as const;

export function ItemTarefa({
  tarefa,
  hoje,
  aoAlternar,
  aoAbrir,
  mostrarProjeto,
}: {
  tarefa: Tarefa;
  hoje: Data;
  aoAlternar: (id: string) => void;
  aoAbrir?: (id: string) => void;
  mostrarProjeto?: string;
}) {
  const concluida = tarefa.status === 'concluida';
  const p = calcularPrioridade(tarefa, hoje);
  const atrasada = !concluida && tarefa.data !== undefined && tarefa.data < hoje;

  const partes: string[] = [];
  if (concluida) {
    partes.push('Concluída');
  } else {
    if (tarefa.data) partes.push(capitalizar(dataEmPalavras(tarefa.data, hoje)));
    if (tarefa.horario) partes.push(tarefa.horario);
    if (tarefa.duracaoMin) partes.push(duracaoEmPalavras(tarefa.duracaoMin));
    if (mostrarProjeto) partes.push(mostrarProjeto);
  }

  return (
    <div className={`item-tarefa${concluida ? ' item-tarefa-feita' : ''}`}>
      <button
        type="button"
        className="item-tarefa-marcar"
        onClick={() => aoAlternar(tarefa.id)}
        aria-pressed={concluida}
        aria-label={
          concluida ? `Reabrir "${tarefa.titulo}"` : `Concluir "${tarefa.titulo}"`
        }
      >
        <span className="item-tarefa-circulo" aria-hidden>
          {concluida && <Icone nome="check" tamanho={13} />}
        </span>
      </button>

      <button
        type="button"
        className="item-tarefa-corpo"
        onClick={() => aoAbrir?.(tarefa.id)}
        disabled={!aoAbrir}
      >
        <span className="item-tarefa-titulo">{tarefa.titulo}</span>
        <span className="item-tarefa-meta">
          {/*
           * A cor nunca conta sozinha (§21 do prompt 02): o ponto vem sempre
           * ao lado da palavra que diz a mesma coisa.
           */}
          {!concluida && p.nivel !== 'normal' && (
            <span className="item-tarefa-prioridade">
              <span className={`ponto ponto-${p.nivel}`} aria-hidden />
              {ROTULO_PRIORIDADE[p.nivel]}
            </span>
          )}
          {atrasada && <span className="item-tarefa-atrasada">Passou do prazo</span>}
          {partes.length > 0 && <span>{partes.join(' · ')}</span>}
        </span>
      </button>
    </div>
  );
}

function capitalizar(texto: string): string {
  return texto ? texto.charAt(0).toUpperCase() + texto.slice(1) : texto;
}
