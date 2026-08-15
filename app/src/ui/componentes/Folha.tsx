/**
 * Folha — a camada que sobe de baixo no celular e vira caixa centrada no
 * computador (§36 do PDF de design).
 *
 * O que ela resolve, e que costuma ficar de fora:
 *   - o "voltar" do Android fecha a folha em vez de sair do aplicativo;
 *   - o foco entra na folha e não escapa dela enquanto está aberta;
 *   - ao fechar, o foco volta para onde estava;
 *   - Esc fecha;
 *   - a página atrás não rola junto.
 */

import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { useVoltarFecha } from '@estado/navegacao';
import { Icone } from '@ui/icones/Icone';
import './componentes.css';

const FOCAVEIS =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Folha({
  aberta,
  aoFechar,
  titulo,
  children,
}: {
  aberta: boolean;
  aoFechar: () => void;
  titulo: string;
  children: ReactNode;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const focoAnterior = useRef<HTMLElement | null>(null);

  const fechar = useCallback(() => aoFechar(), [aoFechar]);
  useVoltarFecha(aberta, fechar);

  useEffect(() => {
    if (!aberta) return;

    focoAnterior.current = document.activeElement as HTMLElement | null;

    // a página atrás não rola enquanto a folha está aberta
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // o foco entra na folha
    const primeiro = caixa.current?.querySelector<HTMLElement>(FOCAVEIS);
    (primeiro ?? caixa.current)?.focus();

    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        fechar();
        return;
      }
      if (e.key !== 'Tab' || !caixa.current) return;

      // laço de foco: o Tab circula dentro da folha
      const focaveis = [...caixa.current.querySelectorAll<HTMLElement>(FOCAVEIS)];
      if (focaveis.length === 0) return;
      const primeiroEl = focaveis[0]!;
      const ultimo = focaveis[focaveis.length - 1]!;

      if (e.shiftKey && document.activeElement === primeiroEl) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primeiroEl.focus();
      }
    };

    document.addEventListener('keydown', aoTeclar);
    return () => {
      document.removeEventListener('keydown', aoTeclar);
      document.body.style.overflow = overflowAnterior;
      focoAnterior.current?.focus();
    };
  }, [aberta, fechar]);

  if (!aberta) return null;

  return (
    <>
      <div className="veu" onClick={fechar} aria-hidden />
      <div
        className="folha"
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        ref={caixa}
        tabIndex={-1}
      >
        <div className="folha-alca" aria-hidden />
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--e-3)',
          }}
        >
          <h2>{titulo}</h2>
          <button
            type="button"
            className="botao-topo"
            onClick={fechar}
            aria-label="Fechar"
          >
            <Icone nome="x" tamanho={18} />
          </button>
        </header>
        {children}
      </div>
    </>
  );
}
