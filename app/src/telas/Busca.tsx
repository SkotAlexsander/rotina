/**
 * BUSCA — §35 do PDF e §34 do prompt 04.
 *
 * A tela é fina de propósito: quem procura já sabe o que quer, e cada campo a
 * mais é um passo entre a pessoa e o resultado. Filtro por tipo aparece só
 * depois que há resultado de mais de um tipo — antes disso não filtra nada.
 */

import { useMemo, useState } from 'react';
import { useApp } from '@estado/AppContext';
import type { Tela } from '@estado/navegacao';
import {
  agruparPorTipo,
  buscar,
  MINIMO_DE_CARACTERES,
  ROTULO_DO_TIPO,
  type TipoDeAchado,
} from '@nucleo/busca';
import { dataEmPalavras } from '@nucleo/datas';
import { Cartao, Vazio } from '@ui/componentes/basicos';
import { Icone, type NomeIcone } from '@ui/icones/Icone';
import './Busca.css';

const SIMBOLO: Record<TipoDeAchado, NomeIcone> = {
  tarefa: 'tarefas',
  evento: 'agenda',
  projeto: 'projetos',
  nota: 'nota',
  inbox: 'inbox',
};

const DESTINO: Record<TipoDeAchado, Tela> = {
  tarefa: 'tarefas',
  evento: 'agenda',
  projeto: 'projetos',
  nota: 'tarefas',
  inbox: 'inbox',
};

export function Busca({ aoNavegar }: { aoNavegar: (t: Tela) => void }) {
  const { estado, hoje } = useApp();
  const [termo, setTermo] = useState('');
  const [tipoFiltrado, setTipoFiltrado] = useState<TipoDeAchado | null>(null);

  const achados = useMemo(() => buscar(estado, termo, hoje), [estado, termo, hoje]);
  const grupos = useMemo(() => agruparPorTipo(achados), [achados]);
  const visiveis = tipoFiltrado ? grupos.filter((g) => g.tipo === tipoFiltrado) : grupos;

  const curtoDemais = termo.trim().length > 0 && termo.trim().length < MINIMO_DE_CARACTERES;

  return (
    <>
      <Cartao>
        <div className="busca-campo">
          <Icone nome="busca" tamanho={19} />
          <label className="apenas-leitor" htmlFor="busca-termo">
            Procurar
          </label>
          <input
            id="busca-termo"
            type="search"
            value={termo}
            onChange={(e) => {
              setTermo(e.target.value);
              setTipoFiltrado(null);
            }}
            placeholder="Procurar em tudo"
            autoComplete="off"
            // eslint-disable-next-line jsx-a11y/no-autofocus
            autoFocus
          />
          {termo && (
            <button
              type="button"
              className="botao-topo"
              onClick={() => setTermo('')}
              aria-label="Limpar busca"
            >
              <Icone nome="x" tamanho={17} />
            </button>
          )}
        </div>
        <p className="campo-dica">
          Procura em tarefas, compromissos, projetos, notas e caixa de entrada. Acento não
          faz diferença.
        </p>
      </Cartao>

      {/* o filtro por tipo só existe quando há mais de um tipo para filtrar */}
      {grupos.length > 1 && (
        <div className="busca-tipos" role="group" aria-label="Filtrar por tipo">
          <button
            type="button"
            className="tarefas-filtro"
            aria-pressed={tipoFiltrado === null}
            onClick={() => setTipoFiltrado(null)}
          >
            Tudo
            <span className="tarefas-filtro-conta num">{achados.length}</span>
          </button>
          {grupos.map((g) => (
            <button
              key={g.tipo}
              type="button"
              className="tarefas-filtro"
              aria-pressed={tipoFiltrado === g.tipo}
              onClick={() => setTipoFiltrado(g.tipo)}
            >
              {ROTULO_DO_TIPO[g.tipo]}
              <span className="tarefas-filtro-conta num">{g.itens.length}</span>
            </button>
          ))}
        </div>
      )}

      {termo.trim() === '' && (
        <Cartao>
          <Vazio
            icone="busca"
            titulo="O que você está procurando?"
            descricao="Escreva qualquer palavra que apareça no que você anotou."
          />
        </Cartao>
      )}

      {curtoDemais && (
        <Cartao>
          <Vazio
            icone="busca"
            titulo="Escreva um pouco mais."
            descricao="Com uma letra só, quase tudo aparece — e isso não ajuda."
          />
        </Cartao>
      )}

      {termo.trim().length >= MINIMO_DE_CARACTERES && achados.length === 0 && (
        <Cartao>
          <Vazio
            icone="busca"
            titulo={`Nada encontrado para "${termo.trim()}".`}
            descricao="Tente outra palavra, ou parte dela."
          />
        </Cartao>
      )}

      {visiveis.map((g) => (
        <Cartao key={g.tipo} titulo={ROTULO_DO_TIPO[g.tipo]}>
          <ul className="lista">
            {g.itens.map((a) => (
              <li key={`${a.tipo}-${a.id}`}>
                <button
                  type="button"
                  className="busca-achado"
                  onClick={() => aoNavegar(DESTINO[a.tipo])}
                >
                  <Icone nome={SIMBOLO[a.tipo]} tamanho={18} className="busca-achado-simbolo" />
                  <span className="busca-achado-texto">
                    <span className={a.concluido ? 'busca-achado-feito' : ''}>{a.titulo}</span>
                    {(a.detalhe || a.data) && (
                      <small>
                        {a.data && dataEmPalavras(a.data, hoje)}
                        {a.data && a.detalhe && ' · '}
                        {a.detalhe}
                      </small>
                    )}
                  </span>
                  <Icone nome="proximo" tamanho={16} className="busca-achado-seta" />
                </button>
              </li>
            ))}
          </ul>
        </Cartao>
      ))}
    </>
  );
}
