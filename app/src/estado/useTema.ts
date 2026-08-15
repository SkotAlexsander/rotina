/**
 * O tema.
 *
 * A escolha vive em dois lugares de propósito:
 *
 *   perfil.preferencias.tema  a verdade, no banco, junto do resto do perfil
 *   localStorage 'cpi.tema'   uma cópia, lida pelo script do `index.html`
 *                             ANTES da primeira pintura
 *
 * Sem a segunda, quem usa o tema escuro leva um lampejo branco em toda
 * abertura: o IndexedDB é assíncrono e só responde depois de a página já ter
 * pintado. É a única duplicação de dado aceita no projeto, e ela existe por
 * um motivo que nenhuma arquitetura resolve.
 */

import { useEffect } from 'react';
import type { Preferencias } from '@nucleo/tipos';

export type EscolhaDeTema = Preferencias['tema'];
export const CHAVE_TEMA = 'cpi.tema';

function temaEfetivo(escolha: EscolhaDeTema): 'claro' | 'escuro' {
  if (escolha === 'claro' || escolha === 'escuro') return escolha;
  const preferenciaDoSistema =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  return preferenciaDoSistema ? 'escuro' : 'claro';
}

export function useTema(escolha: EscolhaDeTema): void {
  useEffect(() => {
    const aplicar = () => {
      const efetivo = temaEfetivo(escolha);
      document.documentElement.setAttribute('data-tema', efetivo);

      // a barra do sistema no celular acompanha o fundo do app
      const cor = getComputedStyle(document.documentElement)
        .getPropertyValue('--fundo')
        .trim();
      for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
        meta.setAttribute('content', cor);
        meta.removeAttribute('media');
      }
    };

    aplicar();

    try {
      localStorage.setItem(CHAVE_TEMA, escolha);
    } catch {
      // modo anônimo pode recusar. O tema ainda funciona; só volta a piscar.
    }

    if (escolha !== 'sistema') return;
    const consulta = window.matchMedia('(prefers-color-scheme: dark)');
    consulta.addEventListener('change', aplicar);
    return () => consulta.removeEventListener('change', aplicar);
  }, [escolha]);
}
