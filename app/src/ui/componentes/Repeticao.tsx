/**
 * Repetição no formulário — §21 do PDF.
 *
 * O núcleo (`nucleo/recorrencia.ts`) já sabia calcular tudo, e o "Escrever
 * solto" já criava repetição a partir de "toda segunda". O que faltava era
 * poder ligar a repetição numa tarefa escrevendo-a pelo formulário.
 *
 * As opções são as do material, na ordem em que se usa: todo dia, dias da
 * semana escolhidos, toda semana, todo mês. **Sem intervalo personalizado** —
 * "a cada 3 semanas" existe no núcleo, mas pedir isso na tela de criar tarefa
 * é um campo que quase ninguém usa atrapalhando todo mundo. Se aparecer a
 * necessidade, entra depois.
 */

import type { Recorrencia } from '@nucleo/tipos';
import { recorrenciaEmPalavras } from '@nucleo/recorrencia';
import { Icone } from '@ui/icones/Icone';

type Modo = 'nao' | 'diaria' | 'dias_semana' | 'semanal' | 'mensal';

const MODOS: { valor: Modo; rotulo: string }[] = [
  { valor: 'nao', rotulo: 'Não repete' },
  { valor: 'diaria', rotulo: 'Todo dia' },
  { valor: 'dias_semana', rotulo: 'Dias da semana' },
  { valor: 'semanal', rotulo: 'Toda semana' },
  { valor: 'mensal', rotulo: 'Todo mês' },
];

const DIAS = [
  { indice: 1, letra: 'S', nome: 'segunda' },
  { indice: 2, letra: 'T', nome: 'terça' },
  { indice: 3, letra: 'Q', nome: 'quarta' },
  { indice: 4, letra: 'Q', nome: 'quinta' },
  { indice: 5, letra: 'S', nome: 'sexta' },
  { indice: 6, letra: 'S', nome: 'sábado' },
  { indice: 0, letra: 'D', nome: 'domingo' },
];

function modoDe(r: Recorrencia | undefined): Modo {
  if (!r) return 'nao';
  if (r.tipo === 'dias_semana') return 'dias_semana';
  if (r.tipo === 'diaria') return 'diaria';
  if (r.tipo === 'semanal') return 'semanal';
  if (r.tipo === 'mensal') return 'mensal';
  return 'nao';
}

export function SeletorDeRepeticao({
  valor,
  aoMudar,
  temData,
}: {
  valor: Recorrencia | undefined;
  aoMudar: (nova: Recorrencia | undefined) => void;
  temData: boolean;
}) {
  const modo = modoDe(valor);

  /*
   * Sem dia marcado não há de onde a repetição partir — "toda segunda" precisa
   * de uma primeira segunda. Dizer isso é melhor que oferecer opções mortas.
   */
  if (!temData) {
    return (
      <div className="campo">
        <span className="campo-rotulo">Repetir</span>
        <p className="campo-dica">
          <Icone nome="info" tamanho={14} />
          Marque um dia primeiro. A repetição conta a partir dele.
        </p>
      </div>
    );
  }

  const escolherModo = (novo: Modo) => {
    if (novo === 'nao') return aoMudar(undefined);
    if (novo === 'dias_semana') {
      return aoMudar({
        tipo: 'dias_semana',
        intervalo: 1,
        diasSemana: valor?.diasSemana?.length ? valor.diasSemana : [1],
      });
    }
    return aoMudar({ tipo: novo, intervalo: 1 });
  };

  const alternarDia = (indice: number) => {
    if (!valor || valor.tipo !== 'dias_semana') return;
    const atuais = valor.diasSemana ?? [];
    const novos = atuais.includes(indice)
      ? atuais.filter((d) => d !== indice)
      : [...atuais, indice].sort((a, b) => a - b);
    // sem nenhum dia a regra não existe: a última marcação não se desmarca
    if (novos.length === 0) return;
    aoMudar({ ...valor, diasSemana: novos });
  };

  return (
    <div className="campo">
      <span className="campo-rotulo" id="rotulo-repeticao">
        Repetir
      </span>

      <div className="fileira-escolhas" role="group" aria-labelledby="rotulo-repeticao">
        {MODOS.map((m) => (
          <button
            key={m.valor}
            type="button"
            className="escolha"
            aria-pressed={modo === m.valor}
            onClick={() => escolherModo(m.valor)}
          >
            {m.rotulo}
          </button>
        ))}
      </div>

      {modo === 'dias_semana' && (
        <div className="fileira-escolhas" role="group" aria-label="Dias da semana">
          {DIAS.map((d) => (
            <button
              key={d.indice}
              type="button"
              className="escolha repeticao-dia"
              aria-pressed={valor?.diasSemana?.includes(d.indice) ?? false}
              aria-label={d.nome}
              onClick={() => alternarDia(d.indice)}
            >
              {d.letra}
            </button>
          ))}
        </div>
      )}

      {valor && (
        <p className="campo-dica">
          <Icone nome="repetir" tamanho={14} />
          Repete {recorrenciaEmPalavras(valor)}.
        </p>
      )}
    </div>
  );
}
