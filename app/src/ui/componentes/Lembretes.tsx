/**
 * O seletor de lembretes — §18 do PDF, §19 do prompt 04.
 *
 * "Múltiplos lembretes quando necessário" (§19): a prova pode pedir um aviso
 * um dia antes E meia hora antes. Por isso a escolha é múltipla, e não uma
 * lista suspensa de um valor só.
 *
 * O que a tela mostra e que costuma faltar: **a hora exata em que vai tocar**.
 * "30 min antes" não diz nada sozinho; "30 min antes — toca às 18:30" diz.
 */

import type { Data, Hora, Lembrete } from '@nucleo/tipos';
import { ANTECEDENCIAS, calcularDisparo } from '@nucleo/lembretes';
import { dataEmPalavras, dataDoInstante, paraHora, deInstante } from '@nucleo/datas';
import { Icone } from '@ui/icones/Icone';
import './Lembretes.css';

export function SeletorDeLembretes({
  data,
  horario,
  escolhidos,
  aoMudar,
  hoje,
}: {
  data: Data | undefined;
  horario: Hora | undefined;
  /** as antecedências marcadas, em minutos */
  escolhidos: number[];
  aoMudar: (minutos: number[]) => void;
  hoje: Data;
}) {
  /*
   * Sem dia não há lembrete possível — e dizer isso é melhor que mostrar
   * opções que não vão fazer nada.
   */
  if (!data) {
    return (
      <div className="campo">
        <span className="campo-rotulo">Lembrete</span>
        <p className="campo-dica">
          <Icone nome="info" tamanho={14} />
          Escolha um dia primeiro. Sem data, o aviso não tem quando tocar.
        </p>
      </div>
    );
  }

  const alternar = (minutos: number) => {
    aoMudar(
      escolhidos.includes(minutos)
        ? escolhidos.filter((m) => m !== minutos)
        : [...escolhidos, minutos].sort((a, b) => a - b),
    );
  };

  return (
    <div className="campo">
      <span className="campo-rotulo" id="rotulo-lembretes">
        Lembrete {escolhidos.length > 1 && `(${escolhidos.length})`}
      </span>

      <div className="fileira-escolhas" role="group" aria-labelledby="rotulo-lembretes">
        {ANTECEDENCIAS.map((a) => (
          <button
            key={a.minutos}
            type="button"
            className="escolha"
            aria-pressed={escolhidos.includes(a.minutos)}
            onClick={() => alternar(a.minutos)}
          >
            {a.rotulo}
          </button>
        ))}
      </div>

      {/* a hora de cada aviso, por extenso — é o que torna a escolha concreta */}
      {escolhidos.length > 0 && (
        <ul className="lembretes-previa">
          {escolhidos.map((m) => {
            const quando = calcularDisparo(data, horario, m);
            if (!quando) return null;
            const dia = dataDoInstante(quando);
            return (
              <li key={m}>
                <Icone nome="sino" tamanho={14} />
                toca {dataEmPalavras(dia, hoje)} às {paraHora(deInstante(quando))}
              </li>
            );
          })}
        </ul>
      )}

      {!horario && escolhidos.length > 0 && (
        <p className="campo-dica">
          Sem horário marcado, a conta é feita a partir das 9h.
        </p>
      )}
    </div>
  );
}

/** Lista de lembretes já salvos, para o detalhe da tarefa. */
export function LembretesSalvos({
  lembretes,
  hoje,
  aoRemover,
}: {
  lembretes: Lembrete[];
  hoje: Data;
  aoRemover?: (id: string) => void;
}) {
  const ativos = lembretes.filter((l) => l.status === 'agendado' && l.disparaEm);
  if (ativos.length === 0) return null;

  return (
    <ul className="lembretes-salvos">
      {ativos.map((l) => {
        const dia = dataDoInstante(l.disparaEm!);
        return (
          <li key={l.id}>
            <Icone nome="sino" tamanho={15} />
            <span>
              {dataEmPalavras(dia, hoje)} às {paraHora(deInstante(l.disparaEm!))}
              {l.sugeridoPeloSistema && <small> · sugerido</small>}
            </span>
            {aoRemover && (
              <button
                type="button"
                className="botao-topo"
                onClick={() => aoRemover(l.id)}
                aria-label="Remover este lembrete"
              >
                <Icone nome="x" tamanho={15} />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
