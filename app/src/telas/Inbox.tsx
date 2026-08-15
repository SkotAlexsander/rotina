/**
 * CAIXA DE ENTRADA — §6 e §18 do material.
 *
 * "Registre qualquer coisa. Organize depois." O campo é a primeira coisa da
 * tela e já vem com o foco: a promessa é que anotar custe uma frase, não um
 * formulário. Categorizar, marcar dia e definir prioridade vêm depois, quando
 * a pessoa quiser — e não no momento em que ela está tentando não esquecer.
 */

import { useState } from 'react';
import { useApp } from '@estado/AppContext';
import type { ItemInbox } from '@nucleo/tipos';
import { dataDoInstante, dataEmPalavras, somarDias } from '@nucleo/datas';
import { normalizarTexto, LIMITES } from '@nucleo/validacao';
import { Botao, Cartao, Vazio } from '@ui/componentes/basicos';
import { Folha } from '@ui/componentes/Folha';
import { Icone } from '@ui/icones/Icone';
import './Inbox.css';

export function Inbox() {
  const { estado, hoje, despachar } = useApp();
  const [texto, setTexto] = useState('');
  const [organizando, setOrganizando] = useState<ItemInbox | null>(null);

  const anotar = () => {
    const limpo = normalizarTexto(texto).slice(0, LIMITES.itemInbox);
    if (!limpo) return;
    despachar({ tipo: 'adicionar-inbox', texto: limpo });
    setTexto('');
  };

  // os mais recentes primeiro: o que acabou de entrar é o que ainda está na cabeça
  const itens = [...estado.inbox].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));

  return (
    <>
      <Cartao>
        <form
          noValidate
          className="inbox-captura"
          onSubmit={(e) => {
            e.preventDefault();
            anotar();
          }}
        >
          <label className="apenas-leitor" htmlFor="inbox-campo">
            O que você não quer esquecer
          </label>
          <input
            id="inbox-campo"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="O que você não quer esquecer?"
            autoComplete="off"
            maxLength={LIMITES.itemInbox}
          />
          <Botao aparencia="principal" type="submit" disabled={!normalizarTexto(texto)}>
            Anotar
          </Botao>
        </form>
        <p className="campo-dica">
          Escreva solto. Dia, prioridade e o resto ficam para depois.
        </p>
      </Cartao>

      <Cartao
        titulo={itens.length > 0 ? `Para organizar (${itens.length})` : undefined}
      >
        {itens.length === 0 ? (
          <Vazio
            icone="inbox"
            titulo="Está tudo organizado por aqui."
            descricao="Você não deixou nada para trás."
          />
        ) : (
          <ul className="lista">
            {itens.map((item) => (
              <li key={item.id} className="inbox-item">
                <button
                  type="button"
                  className="inbox-item-texto"
                  onClick={() => setOrganizando(item)}
                >
                  <span>{item.texto}</span>
                  <small>anotado {dataEmPalavras(dataDoInstante(item.criadoEm), hoje)}</small>
                </button>
                <button
                  type="button"
                  className="botao-topo"
                  onClick={() => despachar({ tipo: 'remover-inbox', id: item.id })}
                  aria-label={`Descartar "${item.texto}"`}
                >
                  <Icone nome="x" tamanho={17} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Cartao>

      <Folha
        aberta={organizando !== null}
        aoFechar={() => setOrganizando(null)}
        titulo="Virar tarefa"
      >
        {organizando && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--e-4)' }}>
            <p className="inbox-organizando">{organizando.texto}</p>
            <p className="campo-rotulo">Para quando</p>
            <div className="fileira-escolhas">
              <button
                type="button"
                className="escolha"
                onClick={() => {
                  despachar({ tipo: 'inbox-para-tarefa', id: organizando.id, tarefa: { data: hoje } });
                  setOrganizando(null);
                }}
              >
                Hoje
              </button>
              <button
                type="button"
                className="escolha"
                onClick={() => {
                  despachar({
                    tipo: 'inbox-para-tarefa',
                    id: organizando.id,
                    tarefa: { data: somarDias(hoje, 1) },
                  });
                  setOrganizando(null);
                }}
              >
                Amanhã
              </button>
              <button
                type="button"
                className="escolha"
                onClick={() => {
                  despachar({ tipo: 'inbox-para-tarefa', id: organizando.id, tarefa: {} });
                  setOrganizando(null);
                }}
              >
                Ainda não sei
              </button>
            </div>
            <p className="campo-dica">
              Depois de virar tarefa, dá para ajustar tudo na lista de Tarefas.
            </p>
          </div>
        )}
      </Folha>
    </>
  );
}
