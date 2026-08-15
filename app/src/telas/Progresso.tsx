/**
 * PROGRESSO — §24 e §27 do prompt 04, §38 do PDF.
 *
 * As duas regras que governam esta tela:
 *   "Evitar métricas sem propósito. Cada métrica deve responder uma pergunta útil."
 *   "Não transformar produtividade em pressão."
 *
 * Daí sai a decisão que mais muda o resultado: **média só sobre dia com
 * registro**. Contar como zero o dia em que ela não abriu o app transforma
 * semana de prova em "queda de desempenho" — e a métrica passa a mentir
 * exatamente quando a pessoa está mais sobrecarregada.
 *
 * O gráfico é SVG escrito à mão. O §46 do PDF pede não adicionar biblioteca
 * sem necessidade, e sete barras não justificam 200 KB.
 */

import { useMemo } from 'react';
import { useApp } from '@estado/AppContext';
import {
  distribuicaoDePrioridade,
  observacoesDaSemana,
  porCategoria,
  resumoDaSemana,
  resumoDoMes,
} from '@nucleo/estatisticas';
import { duracaoEmPalavras, formatarDataCurta, inicialDiaSemana, diaDaSemana } from '@nucleo/datas';
import { Cartao, Vazio, PontoComTexto } from '@ui/componentes/basicos';
import './Progresso.css';

export function Progresso() {
  const { estado, hoje } = useApp();
  const primeiroDia = estado.perfil.preferencias.primeiroDiaSemana;

  const semana = useMemo(() => resumoDaSemana(estado, hoje, primeiroDia), [estado, hoje, primeiroDia]);
  const mes = useMemo(() => resumoDoMes(estado, hoje), [estado, hoje]);
  const observacoes = useMemo(
    () => observacoesDaSemana(estado, hoje, primeiroDia),
    [estado, hoje, primeiroDia],
  );
  const categorias = useMemo(
    () => porCategoria(estado, semana.de, semana.ate),
    [estado, semana.de, semana.ate],
  );
  const prioridades = useMemo(() => distribuicaoDePrioridade(estado, hoje), [estado, hoje]);

  const nadaAindaRegistrado = semana.diasComRegistro === 0 && mes.concluidas === 0;
  if (nadaAindaRegistrado) {
    return (
      <Cartao>
        <Vazio
          icone="estatisticas"
          titulo="Ainda não há o que mostrar."
          descricao="Conforme você usar o aplicativo, esta tela passa a contar como a sua semana foi."
        />
      </Cartao>
    );
  }

  const maiorDoGrafico = Math.max(1, ...semana.porDia.map((d) => d.concluidas));

  return (
    <>
      <Cartao titulo="Sua semana">
        <ul className="progresso-observacoes">
          {observacoes.map((o) => (
            <li key={o.texto} className={`progresso-obs progresso-obs-${o.tom}`}>
              {o.texto}
            </li>
          ))}
        </ul>

        <div className="progresso-grafico" role="img" aria-label={descreverGrafico(semana.porDia)}>
          {semana.porDia.map((d) => (
            <div key={d.data} className="progresso-coluna">
              <div className="progresso-barra-caixa">
                <div
                  className={[
                    'progresso-barra',
                    d.concluidas > 0 ? 'progresso-barra-com-tarefa' : '',
                    d.data === hoje ? 'progresso-barra-hoje' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={{ height: `${(d.concluidas / maiorDoGrafico) * 100}%` }}
                />
              </div>
              <span className="progresso-dia">{inicialDiaSemana(diaDaSemana(d.data))}</span>
              <span className="progresso-numero num">{d.concluidas || ''}</span>
            </div>
          ))}
        </div>

        <dl className="progresso-numeros">
          <Numero rotulo="Concluídas" valor={semana.concluidas} />
          <Numero
            rotulo="Por dia ativo"
            valor={semana.mediaPorDiaAtivo ?? '—'}
            dica={`em ${semana.diasComRegistro} ${semana.diasComRegistro === 1 ? 'dia' : 'dias'} com registro`}
          />
          <Numero rotulo="Compromissos" valor={semana.compromissos} />
          {semana.minutosEmFoco > 0 && (
            <Numero rotulo="Em foco" valor={duracaoEmPalavras(semana.minutosEmFoco)} />
          )}
        </dl>

        <p className="campo-dica">
          A média usa só os dias em que houve algum registro. Dia sem nada não conta como
          zero — ausência de dado não é ausência de trabalho.
        </p>
      </Cartao>

      <Cartao titulo="O que está em aberto">
        <ul className="progresso-prioridades">
          <li>
            <PontoComTexto tom="urgente" texto="Urgente" />
            <span className="num">{prioridades.urgente}</span>
          </li>
          <li>
            <PontoComTexto tom="importante" texto="Importante" />
            <span className="num">{prioridades.importante}</span>
          </li>
          <li>
            <PontoComTexto tom="normal" texto="Normal" />
            <span className="num">{prioridades.normal}</span>
          </li>
        </ul>
      </Cartao>

      {categorias.length > 0 && (
        <Cartao titulo="Onde seu tempo foi esta semana">
          <ul className="progresso-categorias">
            {categorias.map((c) => (
              <li key={c.categoriaId ?? 'sem'}>
                <span>{c.nome}</span>
                <span className="progresso-categoria-barra" aria-hidden>
                  <span
                    style={{
                      width: `${(c.quantidade / (categorias[0]?.quantidade || 1)) * 100}%`,
                    }}
                  />
                </span>
                <span className="num">{c.quantidade}</span>
              </li>
            ))}
          </ul>
        </Cartao>
      )}

      <Cartao titulo="Este mês">
        <dl className="progresso-numeros">
          <Numero rotulo="Concluídas" valor={mes.concluidas} />
          <Numero rotulo="Criadas" valor={mes.criadas} />
          <Numero rotulo="Adiadas" valor={mes.adiadas} dica="sem drama" />
          <Numero rotulo="Projetos tocados" valor={mes.projetosMovimentados} />
        </dl>
      </Cartao>
    </>
  );
}

function Numero({
  rotulo,
  valor,
  dica,
}: {
  rotulo: string;
  valor: number | string;
  dica?: string;
}) {
  return (
    <div className="progresso-numero-caixa">
      <dt>{rotulo}</dt>
      <dd className="num">{valor}</dd>
      {dica && <small>{dica}</small>}
    </div>
  );
}

/** O gráfico é imagem para leitor de tela; o texto tem que contar a mesma coisa. */
function descreverGrafico(porDia: { data: string; concluidas: number }[]): string {
  const partes = porDia.map(
    (d) => `${formatarDataCurta(d.data)}: ${d.concluidas === 1 ? '1 tarefa' : `${d.concluidas} tarefas`}`,
  );
  return `Tarefas concluídas por dia. ${partes.join('. ')}.`;
}
