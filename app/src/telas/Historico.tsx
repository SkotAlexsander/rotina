/**
 * HISTÓRICO — §37 do PDF e §26 do prompt 04.
 *
 * "O histórico deve ajudar a entender a evolução." Não é auditoria, e a
 * distinção muda a tela inteira: não interessa registrar cada toque, e sim
 * poder responder *"o que eu fiz na semana passada mesmo?"* — a pergunta que
 * aparece na véspera de uma reunião de orientação ou num dia em que parece que
 * nada andou.
 *
 * Por isso a tela agrupa por DIA e conta em português, em vez de listar
 * eventos com carimbo de tempo.
 */

import { useMemo, useState } from 'react';
import { useApp } from '@estado/AppContext';
import type { RegistroHistorico } from '@nucleo/tipos';
import {
  capitalizar,
  dataDoInstante,
  dataEmPalavras,
  deInstante,
  formatarDataLonga,
  paraHora,
} from '@nucleo/datas';
import { Cartao, Vazio } from '@ui/componentes/basicos';
import { Icone, type NomeIcone } from '@ui/icones/Icone';
import './Historico.css';

const VERBO: Record<RegistroHistorico['acao'], string> = {
  criou: 'criou',
  concluiu: 'concluiu',
  reabriu: 'reabriu',
  adiou: 'adiou',
  reagendou: 'reagendou',
  excluiu: 'excluiu',
  arquivou: 'arquivou',
  desbloqueou_conquista: 'desbloqueou',
  sessao_foco: 'focou por',
};

const SIMBOLO: Record<RegistroHistorico['acao'], NomeIcone> = {
  criou: 'mais',
  concluiu: 'check',
  reabriu: 'repetir',
  adiou: 'adiar',
  reagendou: 'agenda',
  excluiu: 'lixeira',
  arquivou: 'inbox',
  desbloqueou_conquista: 'conquistas',
  sessao_foco: 'foco',
};

type Filtro = 'tudo' | 'concluidas' | 'foco' | 'conquistas';

const FILTROS: { valor: Filtro; rotulo: string }[] = [
  { valor: 'tudo', rotulo: 'Tudo' },
  { valor: 'concluidas', rotulo: 'Concluídas' },
  { valor: 'foco', rotulo: 'Foco' },
  { valor: 'conquistas', rotulo: 'Conquistas' },
];

export function Historico() {
  const { estado, hoje } = useApp();
  const [filtro, setFiltro] = useState<Filtro>('tudo');

  const porDia = useMemo(() => {
    const relevantes = estado.historico.filter((h) => {
      if (filtro === 'concluidas') return h.acao === 'concluiu';
      if (filtro === 'foco') return h.acao === 'sessao_foco';
      if (filtro === 'conquistas') return h.acao === 'desbloqueou_conquista';
      /*
       * Em "tudo", o item da caixa de entrada fica de fora: ele é ruído.
       * Cada anotação processada geraria duas linhas — "criou tarefa" e
       * "excluiu item" — para uma ação só que a pessoa percebeu como uma.
       */
      return h.entidadeTipo !== 'item_inbox';
    });

    const mapa = new Map<string, RegistroHistorico[]>();
    for (const h of relevantes) {
      const dia = dataDoInstante(h.em);
      const lista = mapa.get(dia);
      if (lista) lista.push(h);
      else mapa.set(dia, [h]);
    }

    return [...mapa.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([dia, itens]) => ({
        dia,
        itens: [...itens].sort((a, b) => b.em.localeCompare(a.em)),
      }));
  }, [estado.historico, filtro]);

  const total = porDia.reduce((s, d) => s + d.itens.length, 0);

  return (
    <>
      <div className="tarefas-filtros" role="group" aria-label="Filtrar o histórico">
        {FILTROS.map((f) => (
          <button
            key={f.valor}
            type="button"
            className="tarefas-filtro"
            aria-pressed={filtro === f.valor}
            onClick={() => setFiltro(f.valor)}
          >
            {f.rotulo}
          </button>
        ))}
      </div>

      {total === 0 ? (
        <Cartao>
          <Vazio
            icone="relogio"
            titulo={filtro === 'tudo' ? 'Nada registrado ainda.' : 'Nada com esse filtro.'}
            descricao="Conforme você usar o aplicativo, o que aconteceu fica guardado aqui."
          />
        </Cartao>
      ) : (
        porDia.map(({ dia, itens }) => (
          <Cartao key={dia} titulo={capitalizar(rotuloDoDia(dia, hoje))}>
            <p className="historico-data">{capitalizar(formatarDataLonga(dia))}</p>
            <ul className="historico-lista">
              {itens.map((h) => (
                <li key={h.id} className="historico-linha">
                  <span className={`historico-marca historico-${h.acao}`} aria-hidden>
                    <Icone nome={SIMBOLO[h.acao]} tamanho={15} />
                  </span>
                  <span className="historico-texto">
                    <strong>{VERBO[h.acao]}</strong> {h.resumo ?? nomeDoTipo(h.entidadeTipo)}
                  </span>
                  <span className="historico-hora num">{paraHora(deInstante(h.em))}</span>
                </li>
              ))}
            </ul>
          </Cartao>
        ))
      )}

      <p className="campo-dica">
        <Icone nome="info" tamanho={14} />
        O histórico guarda os últimos 400 dias. O que passa disso é apagado sozinho, para
        o aplicativo não ficar pesado.
      </p>
    </>
  );
}

function rotuloDoDia(dia: string, hoje: string): string {
  const palavras = dataEmPalavras(dia, hoje);
  return palavras;
}

function nomeDoTipo(tipo: RegistroHistorico['entidadeTipo']): string {
  return (
    {
      tarefa: 'uma tarefa',
      evento: 'um compromisso',
      projeto: 'um projeto',
      data_importante: 'uma data',
      conquista: 'uma conquista',
      sessao_foco: 'uma sessão',
      item_inbox: 'uma anotação',
    }[tipo] ?? 'algo'
  );
}
