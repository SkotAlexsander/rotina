/**
 * DATAS IMPORTANTES — §30 do PDF mestre.
 *
 * Aniversário de gente querida, prova marcada, prazo da faculdade, consulta
 * anual. O que separa isto de um compromisso: **não tem hora e não ocupa a
 * agenda** — só precisa ser lembrado com antecedência.
 *
 * O motor de notificações já sabia avisar sobre elas (§20 do prompt 04). O que
 * faltava era a porta para cadastrar.
 */

import { useMemo, useState } from 'react';
import { useApp } from '@estado/AppContext';
import type { DataImportante } from '@nucleo/tipos';
import {
  diasAteAniversario,
  diasEntre,
  formatarDataCompleta,
  formatarDataCurta,
} from '@nucleo/datas';
import { validarData, validarTitulo } from '@nucleo/validacao';
import { Botao, Cartao, Vazio, Interruptor } from '@ui/componentes/basicos';
import { Folha } from '@ui/componentes/Folha';
import { Icone } from '@ui/icones/Icone';
import './Datas.css';

const TIPOS: { valor: DataImportante['tipo']; rotulo: string }[] = [
  { valor: 'aniversario', rotulo: 'Aniversário' },
  { valor: 'academica', rotulo: 'Faculdade' },
  { valor: 'pessoal', rotulo: 'Pessoal' },
  { valor: 'outra', rotulo: 'Outra' },
];

const ANTECEDENCIAS = [
  { dias: 0, rotulo: 'No dia' },
  { dias: 1, rotulo: '1 dia antes' },
  { dias: 3, rotulo: '3 dias antes' },
  { dias: 7, rotulo: '7 dias antes' },
];

export function Datas() {
  const { estado, hoje, despachar } = useApp();
  const [criando, setCriando] = useState(false);

  /**
   * Ordenadas pelo que chega primeiro, e não pela data no calendário.
   *
   * Uma data anual de 3 de janeiro é a MAIS distante em agosto, e a mais
   * próxima em dezembro. Ordenar pelo texto da data poria janeiro sempre no
   * topo — inútil.
   */
  const ordenadas = useMemo(() => {
    return estado.datasImportantes
      .map((d) => {
        const faltam = d.anual ? diasAteAniversario(d.data, hoje) : diasEntre(hoje, d.data);
        return { d, faltam: faltam ?? Number.MAX_SAFE_INTEGER };
      })
      .sort((a, b) => {
        // o que já passou e não repete vai para o fim
        const passouA = a.faltam < 0;
        const passouB = b.faltam < 0;
        if (passouA !== passouB) return passouA ? 1 : -1;
        return a.faltam - b.faltam;
      });
  }, [estado.datasImportantes, hoje]);

  return (
    <>
      <Botao aparencia="secundario" icone="mais" onClick={() => setCriando(true)}>
        Guardar uma data
      </Botao>

      {ordenadas.length === 0 ? (
        <Cartao>
          <Vazio
            icone="estrela"
            titulo="Nenhuma data guardada."
            descricao="Aniversário de quem você não quer esquecer, prova marcada, prazo da faculdade. O aplicativo avisa antes."
            acao={
              <Botao aparencia="secundario" icone="mais" onClick={() => setCriando(true)}>
                Guardar a primeira
              </Botao>
            }
          />
        </Cartao>
      ) : (
        <Cartao>
          <ul className="lista">
            {ordenadas.map(({ d, faltam }) => (
              <li key={d.id} className="data-linha">
                <span className={`data-contagem ${faltam === 0 ? 'data-hoje' : ''}`}>
                  {faltam === 0 ? (
                    <strong>hoje</strong>
                  ) : faltam < 0 ? (
                    <small>passou</small>
                  ) : (
                    <>
                      <strong className="num">{faltam}</strong>
                      <small>{faltam === 1 ? 'dia' : 'dias'}</small>
                    </>
                  )}
                </span>

                <span className="data-texto">
                  <strong>{d.titulo}</strong>
                  <small>
                    {d.anual ? formatarDataCurta(d.data) : formatarDataCompleta(d.data)}
                    {d.anual && ' · todo ano'}
                    {!d.notificar && ' · sem aviso'}
                  </small>
                </span>

                <button
                  type="button"
                  className="botao-topo"
                  onClick={() => despachar({ tipo: 'excluir-data-importante', id: d.id })}
                  aria-label={`Remover "${d.titulo}"`}
                >
                  <Icone nome="x" tamanho={17} />
                </button>
              </li>
            ))}
          </ul>
        </Cartao>
      )}

      <Folha aberta={criando} aoFechar={() => setCriando(false)} titulo="Guardar uma data">
        <FormularioDeData aoFechar={() => setCriando(false)} />
      </Folha>
    </>
  );
}

function FormularioDeData({ aoFechar }: { aoFechar: () => void }) {
  const { hoje, despachar } = useApp();
  const [titulo, setTitulo] = useState('');
  const [data, setData] = useState('');
  const [tipo, setTipo] = useState<DataImportante['tipo']>('aniversario');
  const [anual, setAnual] = useState(true);
  const [notificar, setNotificar] = useState(true);
  const [avisos, setAvisos] = useState<number[]>([0, 1, 7]);
  const [erros, setErros] = useState<string[]>([]);

  const alternarAviso = (dias: number) =>
    setAvisos((atual) =>
      atual.includes(dias) ? atual.filter((d) => d !== dias) : [...atual, dias].sort((a, b) => a - b),
    );

  return (
    <form
      noValidate
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--e-4)' }}
      onSubmit={(e) => {
        e.preventDefault();
        const problemas: string[] = [];
        const t = validarTitulo(titulo);
        if (!t.ok) problemas.push(t.erro);
        const d = validarData(data);
        if (!d.ok) problemas.push(d.erro);
        else if (d.valor === undefined) problemas.push('Escolha a data.');
        if (notificar && avisos.length === 0) {
          problemas.push('Escolha pelo menos um aviso, ou desligue o aviso.');
        }
        if (problemas.length > 0) {
          setErros(problemas);
          return;
        }

        despachar({
          tipo: 'criar-data-importante',
          data: {
            titulo: t.ok ? t.valor : titulo,
            data: (d.ok ? d.valor : data) as string,
            tipo,
            anual,
            notificar,
            avisarDiasAntes: avisos,
          },
        });
        aoFechar();
      }}
    >
      <div className="campo">
        <label className="campo-rotulo" htmlFor="data-titulo">
          O que é
        </label>
        <input
          id="data-titulo"
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          placeholder="Aniversário da mãe"
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
        />
      </div>

      <div className="campo">
        <label className="campo-rotulo" htmlFor="data-quando">
          Quando
        </label>
        <input id="data-quando" type="date" value={data} onChange={(e) => setData(e.target.value)} />
        {anual && (
          <p className="campo-dica">
            Só o dia e o mês importam — o ano serve para o aplicativo saber desde quando.
          </p>
        )}
      </div>

      <div className="campo">
        <span className="campo-rotulo" id="rotulo-tipo-data">
          Tipo
        </span>
        <div className="fileira-escolhas" role="group" aria-labelledby="rotulo-tipo-data">
          {TIPOS.map((o) => (
            <button
              key={o.valor}
              type="button"
              className="escolha"
              aria-pressed={tipo === o.valor}
              onClick={() => {
                setTipo(o.valor);
                // aniversário repete todo ano; prova, não
                setAnual(o.valor === 'aniversario');
              }}
            >
              {o.rotulo}
            </button>
          ))}
        </div>
      </div>

      <Interruptor
        titulo="Repete todo ano"
        ligado={anual}
        aoMudar={setAnual}
        {...(anual ? {} : { descricao: 'Acontece uma vez só' })}
      />

      <Interruptor titulo="Me avisar" ligado={notificar} aoMudar={setNotificar} />

      {notificar && (
        <div className="campo">
          <span className="campo-rotulo" id="rotulo-avisos">
            Avisar
          </span>
          <div className="fileira-escolhas" role="group" aria-labelledby="rotulo-avisos">
            {ANTECEDENCIAS.map((a) => (
              <button
                key={a.dias}
                type="button"
                className="escolha"
                aria-pressed={avisos.includes(a.dias)}
                onClick={() => alternarAviso(a.dias)}
              >
                {a.rotulo}
              </button>
            ))}
          </div>
        </div>
      )}

      {data && anual && (
        <p className="campo-dica">
          <Icone nome="info" tamanho={14} />
          {(() => {
            const faltam = diasAteAniversario(data, hoje);
            if (faltam === null) return 'Data inválida.';
            if (faltam === 0) return 'É hoje.';
            if (faltam === 1) return 'É amanhã.';
            return `Faltam ${faltam} dias para a próxima vez.`;
          })()}
        </p>
      )}

      {erros.length > 0 && (
        <ul className="campo-erro" style={{ display: 'grid', gap: 'var(--e-1)' }}>
          {erros.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}

      <div style={{ display: 'flex', gap: 'var(--e-3)', justifyContent: 'flex-end' }}>
        <Botao aparencia="discreto" onClick={aoFechar}>
          Cancelar
        </Botao>
        <Botao aparencia="principal" type="submit">
          Guardar
        </Botao>
      </div>
    </form>
  );
}
