/**
 * CONQUISTAS — §18 e §19 do PDF de design.
 *
 * Emoji é permitido AQUI, e só aqui (mais aniversário e comemoração): é o que
 * o §10 do 03_DESIGN_COHERENCIA libera. Na estrutura do app, ícone é SVG.
 *
 * O que esta tela NÃO tem, de propósito: nível, XP e placar. O §17 do PDF diz
 * "não transformar a aplicação em um jogo" e o §44 pede gamificação sem
 * pressão — ver §6.3 da auditoria.
 */

import { useMemo } from 'react';
import { useApp } from '@estado/AppContext';
import { paraTela, maiorSequencia } from '@nucleo/conquistas';
import { dataDoInstante, formatarDataCompleta } from '@nucleo/datas';
import { Cartao, BarraDeProgresso } from '@ui/componentes/basicos';
import './Conquistas.css';

export function Conquistas() {
  const { estado } = useApp();

  const lista = useMemo(() => paraTela(estado), [estado]);
  const feitas = lista.filter((c) => c.desbloqueada);
  const faltando = lista.filter((c) => !c.desbloqueada);
  const sequencia = useMemo(() => maiorSequencia(estado), [estado]);

  return (
    <>
      <Cartao>
        <div className="conquistas-resumo">
          <div>
            <strong className="num">{feitas.length}</strong>
            <span>de {lista.length} desbloqueadas</span>
          </div>
          {sequencia >= 2 && (
            <div>
              <strong className="num">{sequencia}</strong>
              <span>{sequencia === 1 ? 'dia seguido' : 'dias seguidos'}</span>
            </div>
          )}
        </div>
        <BarraDeProgresso
          percentual={(feitas.length / lista.length) * 100}
          rotulo="Conquistas desbloqueadas"
        />
      </Cartao>

      {feitas.length > 0 && (
        <Cartao titulo="Já são suas">
          <ul className="conquistas-grade">
            {feitas.map((c) => (
              <li key={c.id} className="conquista">
                <span className="conquista-simbolo" aria-hidden>
                  {c.icone}
                </span>
                <span className="conquista-texto">
                  <strong>{c.nome}</strong>
                  <small>{c.descricao}</small>
                  {c.desbloqueadaEm && (
                    <small className="conquista-data">
                      {formatarDataCompleta(dataDoInstante(c.desbloqueadaEm))}
                    </small>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </Cartao>
      )}

      <Cartao titulo={feitas.length > 0 ? 'Ainda por vir' : 'O que dá para conquistar'}>
        <ul className="conquistas-grade">
          {faltando.map((c) => (
            <li key={c.id} className="conquista conquista-fechada">
              {/*
                A conquista fechada mostra o nome e a descrição — esconder
                transforma em caça ao tesouro, e o §17 do PDF pede o contrário:
                motivar, não fisgar.
              */}
              <span className="conquista-simbolo" aria-hidden>
                {c.icone}
              </span>
              <span className="conquista-texto">
                <strong>{c.nome}</strong>
                <small>{c.descricao}</small>
              </span>
            </li>
          ))}
        </ul>
      </Cartao>
    </>
  );
}
