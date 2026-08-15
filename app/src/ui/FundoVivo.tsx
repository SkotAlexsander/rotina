/**
 * O fundo com movimento — só no tema escuro.
 *
 * No tema claro ele não entra, e não é economia: luz difusa sobre fundo claro
 * não lê como atmosfera, lê como mancha de impressão. O escuro é onde o
 * gradiente tem para onde brilhar.
 *
 * Desligável nas Configurações. Ver `FundoVivo.css` para o porquê de cada
 * decisão de movimento.
 */

import { useEffect, useState } from 'react';
import './FundoVivo.css';

export function FundoVivo({ ligado }: { ligado: boolean }) {
  const [noEscuro, setNoEscuro] = useState(false);

  /*
   * O tema efetivo mora num atributo do `<html>`, escrito pelo `useTema`.
   * Ler por observador, em vez de recalcular aqui, evita duas fontes de
   * verdade — e pega a troca automática quando a preferência é "do sistema".
   */
  useEffect(() => {
    const ler = () => setNoEscuro(document.documentElement.dataset['tema'] === 'escuro');
    ler();
    const observador = new MutationObserver(ler);
    observador.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-tema'],
    });
    return () => observador.disconnect();
  }, []);

  if (!ligado || !noEscuro) return null;

  return (
    <div className="fundo-vivo" aria-hidden>
      <span className="fundo-vivo-mancha fundo-vivo-a" />
      <span className="fundo-vivo-mancha fundo-vivo-b" />
      <span className="fundo-vivo-mancha fundo-vivo-c" />
    </div>
  );
}
