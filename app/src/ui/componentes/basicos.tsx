/**
 * Os componentes básicos. Nenhum deles calcula nada — só mostram e disparam.
 */

import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icone, type NomeIcone } from '@ui/icones/Icone';
import './componentes.css';

// ──────────────────────────────────────────────────────────── botão ────

type Aparencia = 'principal' | 'secundario' | 'discreto' | 'perigo' | 'texto';

export interface PropsBotao extends ButtonHTMLAttributes<HTMLButtonElement> {
  aparencia?: Aparencia;
  icone?: NomeIcone;
  largo?: boolean;
  children?: ReactNode;
}

export function Botao({
  aparencia = 'secundario',
  icone,
  largo,
  children,
  className,
  type = 'button',
  ...resto
}: PropsBotao) {
  const classes = [
    aparencia === 'texto' ? 'botao-texto' : `botao botao-${aparencia}`,
    largo ? 'botao-largo' : '',
    icone && !children ? 'botao-so-icone' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button type={type} className={classes} {...resto}>
      {icone && <Icone nome={icone} tamanho={aparencia === 'texto' ? 16 : 19} />}
      {children}
    </button>
  );
}

// ──────────────────────────────────────────────────────────── cartão ────

export function Cartao({
  titulo,
  acao,
  children,
  semBorda,
}: {
  titulo?: string;
  acao?: ReactNode;
  children: ReactNode;
  semBorda?: boolean;
}) {
  return (
    <section className={semBorda ? 'cartao cartao-sem-borda' : 'cartao'}>
      {(titulo || acao) && (
        <header className="cartao-cabeca">
          {titulo && <h2>{titulo}</h2>}
          {acao}
        </header>
      )}
      {children}
    </section>
  );
}

// ───────────────────────────────────────────────────── estado vazio ────

/**
 * §12 do prompt 02 e §21 do PDF: tela vazia não pode parecer quebrada.
 * O `acao` existe para o estado vazio ENSINAR — "criar primeira tarefa" — em
 * vez de só constatar que não há nada.
 */
export function Vazio({
  icone = 'estrela',
  titulo,
  descricao,
  acao,
}: {
  icone?: NomeIcone;
  titulo: string;
  descricao?: string;
  acao?: ReactNode;
}) {
  return (
    <div className="vazio">
      <Icone nome={icone} tamanho={28} className="vazio-simbolo" />
      <p className="vazio-titulo">{titulo}</p>
      {descricao && <p className="vazio-sub">{descricao}</p>}
      {acao}
    </div>
  );
}

// ────────────────────────────────────────────────────────── esqueleto ────

/** §11 do prompt 02: esqueleto com a forma do conteúdo real, não "Carregando…". */
export function Esqueleto({ altura = 16, largura = '100%' }: { altura?: number; largura?: string }) {
  return <div className="esqueleto" style={{ height: altura, width: largura }} aria-hidden />;
}

// ─────────────────────────────────────────────────────────────── selo ────

export type TomDoSelo = 'urgente' | 'importante' | 'normal' | 'info' | 'sucesso';

export function Selo({ tom, children }: { tom: TomDoSelo; children: ReactNode }) {
  return <span className={`selo selo-${tom}`}>{children}</span>;
}

/**
 * O ponto colorido — sempre acompanhado de texto.
 *
 * O §44 do PDF e o §21 do prompt 02 proíbem depender só de cor. Por isso este
 * componente exige o `texto`: não existe ponto mudo na interface.
 */
export function PontoComTexto({
  tom,
  texto,
}: {
  tom: 'urgente' | 'importante' | 'normal' | 'info';
  texto: string;
}) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--e-2)' }}>
      <span className={`ponto ponto-${tom}`} aria-hidden />
      {texto}
    </span>
  );
}

// ──────────────────────────────────────────────────────── interruptor ────

export function Interruptor({
  titulo,
  descricao,
  ligado,
  aoMudar,
}: {
  titulo: string;
  descricao?: string;
  ligado: boolean;
  aoMudar: (novo: boolean) => void;
}) {
  return (
    <div className="interruptor-linha">
      <span className="interruptor-texto">
        {titulo}
        {descricao && <small>{descricao}</small>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={ligado}
        aria-label={titulo}
        className="interruptor"
        onClick={() => aoMudar(!ligado)}
      />
    </div>
  );
}

// ──────────────────────────────────────────────────────────── escolha ────

export interface Opcao<T extends string> {
  valor: T;
  rotulo: string;
}

/**
 * Escolha única em fileira. Usa `aria-pressed` em botões, e não `radio`,
 * porque o alvo de toque de um `radio` nativo é pequeno demais no celular —
 * o §7 do prompt 02 pede o contrário.
 */
export function FileiraDeEscolhas<T extends string>({
  rotulo,
  opcoes,
  valor,
  aoEscolher,
}: {
  rotulo: string;
  opcoes: Opcao<T>[];
  valor: T | undefined;
  aoEscolher: (novo: T) => void;
}) {
  return (
    <div className="campo">
      <span className="campo-rotulo" id={`rotulo-${rotulo}`}>
        {rotulo}
      </span>
      <div className="fileira-escolhas" role="group" aria-labelledby={`rotulo-${rotulo}`}>
        {opcoes.map((o) => (
          <button
            key={o.valor}
            type="button"
            className="escolha"
            aria-pressed={valor === o.valor}
            onClick={() => aoEscolher(o.valor)}
          >
            {o.rotulo}
          </button>
        ))}
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────── barra de progresso ────

export function BarraDeProgresso({ percentual, rotulo }: { percentual: number; rotulo: string }) {
  const limitado = Math.max(0, Math.min(100, percentual));
  return (
    <div
      className="barra-progresso"
      role="progressbar"
      aria-valuenow={limitado}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={rotulo}
    >
      <div className="barra-progresso-preenchida" style={{ width: `${limitado}%` }} />
    </div>
  );
}
