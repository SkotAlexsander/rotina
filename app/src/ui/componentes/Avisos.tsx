/**
 * A pilha de avisos — o feedback do §42 do prompt 04.
 *
 * Regras que vêm do material e que a implementação respeita:
 *   - some sozinho (§45 do PDF: animação curta, sem interromper o fluxo);
 *   - quem tem "desfazer" fica mais tempo na tela — não adianta oferecer
 *     desfazer e sumir antes de a pessoa ler;
 *   - `aria-live="polite"` avisa o leitor de tela sem atropelar o que ele
 *     estava lendo;
 *   - passar o mouse ou focar segura o aviso, para dar tempo de clicar.
 */

import { useEffect, useRef, useState } from 'react';
import type { AvisoNaTela } from '@estado/AppContext';
import type { Comando } from '@nucleo/acoes';
import { Icone, type NomeIcone } from '@ui/icones/Icone';
import './componentes.css';

const DURACAO_MS = { curta: 3200, comDesfazer: 6000 } as const;

const SIMBOLO: Record<AvisoNaTela['tom'], NomeIcone> = {
  ok: 'check',
  info: 'info',
  atencao: 'alerta',
};

export function Avisos({
  avisos,
  aoDispensar,
  aoDesfazer,
}: {
  avisos: AvisoNaTela[];
  aoDispensar: (id: string) => void;
  aoDesfazer: (comando: Comando) => void;
}) {
  if (avisos.length === 0) return null;
  return (
    <div className="pilha-avisos" role="status" aria-live="polite">
      {/* só os três últimos: uma pilha alta cobre a tela inteira no celular */}
      {avisos.slice(-3).map((a) => (
        <UmAviso key={a.id} aviso={a} aoDispensar={aoDispensar} aoDesfazer={aoDesfazer} />
      ))}
    </div>
  );
}

function UmAviso({
  aviso,
  aoDispensar,
  aoDesfazer,
}: {
  aviso: AvisoNaTela;
  aoDispensar: (id: string) => void;
  aoDesfazer: (comando: Comando) => void;
}) {
  const [pausado, setPausado] = useState(false);
  const idRef = useRef(aviso.id);
  idRef.current = aviso.id;

  useEffect(() => {
    if (pausado) return;
    const duracao = aviso.desfazer ? DURACAO_MS.comDesfazer : DURACAO_MS.curta;
    const t = setTimeout(() => aoDispensar(idRef.current), duracao);
    return () => clearTimeout(t);
  }, [pausado, aviso.desfazer, aoDispensar]);

  return (
    <div
      className={`aviso aviso-${aviso.tom}`}
      onMouseEnter={() => setPausado(true)}
      onMouseLeave={() => setPausado(false)}
      onFocus={() => setPausado(true)}
      onBlur={() => setPausado(false)}
    >
      <Icone nome={SIMBOLO[aviso.tom]} tamanho={18} className="aviso-marca" />
      <span className="aviso-texto">{aviso.texto}</span>

      {aviso.desfazer && (
        <button
          type="button"
          className="botao-texto"
          onClick={() => {
            aoDesfazer(aviso.desfazer!);
            aoDispensar(aviso.id);
          }}
        >
          Desfazer
        </button>
      )}

      {/* 44px de alvo, ícone de 15: o que se toca é maior do que o que se vê */}
      <button
        type="button"
        className="botao-topo"
        onClick={() => aoDispensar(aviso.id)}
        aria-label="Dispensar aviso"
      >
        <Icone nome="x" tamanho={15} />
      </button>
    </div>
  );
}
