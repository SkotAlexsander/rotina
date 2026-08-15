/**
 * A moldura: barra lateral no computador, barra inferior no celular.
 *
 * Não é a mesma tela encolhida. São duas composições da mesma informação —
 * §2 do prompt 02, §29 e §30 do PDF de design. E toda funcionalidade
 * alcançável numa é alcançável na outra (§22 do prompt 02): o que não cabe na
 * barra de cinco itens do celular está dentro do Perfil.
 */

import type { ReactNode } from 'react';
import { Icone, type NomeIcone } from '@ui/icones/Icone';
import { TITULOS, type Tela } from '@estado/navegacao';
import './Casca.css';

interface ItemDeNavegacao {
  tela: Tela;
  icone: NomeIcone;
  rotulo: string;
}

/** A barra do celular: cinco alvos, o do meio é o de criar. */
const NO_CELULAR: ItemDeNavegacao[] = [
  { tela: 'hoje', icone: 'inicio', rotulo: 'Hoje' },
  { tela: 'tarefas', icone: 'tarefas', rotulo: 'Tarefas' },
  { tela: 'agenda', icone: 'agenda', rotulo: 'Agenda' },
  { tela: 'perfil', icone: 'perfil', rotulo: 'Perfil' },
];

/** No computador cabe tudo, sem esconder nada atrás de menu. */
const NO_COMPUTADOR: ItemDeNavegacao[] = [
  { tela: 'hoje', icone: 'inicio', rotulo: 'Hoje' },
  { tela: 'tarefas', icone: 'tarefas', rotulo: 'Tarefas' },
  { tela: 'agenda', icone: 'agenda', rotulo: 'Agenda' },
  { tela: 'inbox', icone: 'inbox', rotulo: 'Caixa de entrada' },
  { tela: 'entender', icone: 'lapis', rotulo: 'Escrever solto' },
  { tela: 'notas', icone: 'nota', rotulo: 'Notas' },
  { tela: 'projetos', icone: 'projetos', rotulo: 'Projetos' },
  { tela: 'foco', icone: 'foco', rotulo: 'Modo Foco' },
  { tela: 'datas', icone: 'estrela', rotulo: 'Datas importantes' },
  { tela: 'estatisticas', icone: 'estatisticas', rotulo: 'Progresso' },
  { tela: 'historico', icone: 'relogio', rotulo: 'Histórico' },
  { tela: 'conquistas', icone: 'conquistas', rotulo: 'Conquistas' },
];

export function Casca({
  tela,
  aoNavegar,
  aoAdicionar,
  avisosNaoLidos,
  foto,
  children,
}: {
  tela: Tela;
  aoNavegar: (destino: Tela) => void;
  aoAdicionar: () => void;
  avisosNaoLidos: number;
  /** foto de perfil, quando houver — aparece no lugar do ícone de Perfil */
  foto?: string | undefined;
  children: ReactNode;
}) {
  return (
    <div className="casca">
      <a className="pular-para-conteudo" href="#conteudo">
        Pular para o conteúdo
      </a>

      {/* ─────────────────────────────────────────── computador ──── */}
      <aside className="lateral">
        <div className="marca">
          <span className="marca-simbolo">
            <Icone nome="check" tamanho={19} />
          </span>
          <span className="marca-nome">
            Central
            <span>pessoal</span>
          </span>
        </div>

        <nav className="lateral-nav" aria-label="Navegação principal">
          {NO_COMPUTADOR.map((item) => (
            <button
              key={item.tela}
              type="button"
              className="lateral-item"
              aria-current={tela === item.tela ? 'page' : undefined}
              onClick={() => aoNavegar(item.tela)}
            >
              <Icone nome={item.icone} tamanho={19} />
              {item.rotulo}
            </button>
          ))}
        </nav>

        <div className="lateral-conta">
          <button
            type="button"
            className="lateral-item"
            aria-current={tela === 'perfil' ? 'page' : undefined}
            onClick={() => aoNavegar('perfil')}
          >
            <Icone nome="perfil" tamanho={19} />
            Perfil
          </button>
          <button
            type="button"
            className="lateral-item"
            aria-current={tela === 'configuracoes' ? 'page' : undefined}
            onClick={() => aoNavegar('configuracoes')}
          >
            <Icone nome="config" tamanho={19} />
            Configurações
          </button>
        </div>
      </aside>

      {/* ────────────────────────────────────────── área central ──── */}
      <div className="principal">
        <header className="topo">
          <h1>{TITULOS[tela]}</h1>

          <button
            type="button"
            className="botao-topo"
            onClick={() => aoNavegar('busca')}
            aria-label="Buscar"
          >
            <Icone nome="busca" tamanho={20} />
          </button>

          <button
            type="button"
            className="botao-topo"
            onClick={() => aoNavegar('notificacoes')}
            aria-label={
              avisosNaoLidos > 0
                ? `Avisos, ${avisosNaoLidos} ${avisosNaoLidos === 1 ? 'não lido' : 'não lidos'}`
                : 'Avisos'
            }
          >
            <Icone nome="sino" tamanho={20} />
            {avisosNaoLidos > 0 && <span className="marcador-aviso" aria-hidden />}
          </button>
        </header>

        <main className="conteudo" id="conteudo" tabIndex={-1}>
          <div className="conteudo-limitado">{children}</div>
        </main>
      </div>

      {/* ───────────────────────────────────────────── celular ──── */}
      <nav className="barra-baixo" aria-label="Navegação principal">
        {NO_CELULAR.slice(0, 2).map((item) => (
          <BotaoDaBarra key={item.tela} item={item} atual={tela} aoNavegar={aoNavegar} />
        ))}

        <button
          type="button"
          className="barra-adicionar"
          onClick={aoAdicionar}
          aria-label="Adicionar"
        >
          <Icone nome="mais" tamanho={24} />
        </button>

        {NO_CELULAR.slice(2).map((item) => (
          <BotaoDaBarra
            key={item.tela}
            item={item}
            atual={tela}
            aoNavegar={aoNavegar}
            {...(item.tela === 'perfil' && foto ? { foto } : {})}
          />
        ))}
      </nav>

      <button type="button" className="adicionar-flutuante" onClick={aoAdicionar}>
        <Icone nome="mais" tamanho={20} />
        Adicionar
      </button>
    </div>
  );
}

function BotaoDaBarra({
  item,
  atual,
  aoNavegar,
  foto,
}: {
  item: ItemDeNavegacao;
  atual: Tela;
  aoNavegar: (destino: Tela) => void;
  foto?: string;
}) {
  return (
    <button
      type="button"
      className="barra-item"
      aria-current={atual === item.tela ? 'page' : undefined}
      onClick={() => aoNavegar(item.tela)}
    >
      {foto ? (
        <img src={foto} alt="" className="barra-foto" />
      ) : (
        <Icone nome={item.icone} tamanho={21} />
      )}
      <span>{item.rotulo}</span>
    </button>
  );
}
