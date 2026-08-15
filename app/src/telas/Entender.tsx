/**
 * ESCREVER SOLTO — o assistente do §31 e §32 do PDF mestre.
 *
 * O nome da tela não é "Assistente com IA", e isso é decisão registrada
 * ([ADR-005]): o que roda aqui é um interpretador de padrões de português, no
 * aparelho, sem mandar nada para lugar nenhum. Chamar de inteligência
 * artificial o que é uma tabela de expressões regulares seria vender o que não
 * é — e a tela seria a primeira a mentir.
 *
 * Três regras, todas vindas do defeito D3 da auditoria (o protótipo respondia
 * "Entendi. Encontrei 3 atividades" para qualquer entrada, inclusive lixo):
 *
 *   1. mostrar o que foi entendido, campo por campo;
 *   2. mostrar o que NÃO foi, com todas as letras;
 *   3. não gravar nada sem confirmação.
 */

import { useMemo, useState } from 'react';
import { useApp } from '@estado/AppContext';
import { interpretar, type Rascunho } from '@nucleo/interpretar';
import { recorrenciaEmPalavras } from '@nucleo/recorrencia';
import { dataEmPalavras, duracaoEmPalavras, formatarDataCompleta } from '@nucleo/datas';
import { Botao, Cartao, Vazio } from '@ui/componentes/basicos';
import { Icone } from '@ui/icones/Icone';
import './Entender.css';

const EXEMPLOS = [
  'Amanhã estudar Fisiologia às 19h',
  'Toda segunda tenho aula às 8',
  'Me lembre de entregar o trabalho quinta',
  'Academia toda segunda, quarta e sexta às 7h',
];

export function Entender() {
  const { hoje, despachar } = useApp();
  const [texto, setTexto] = useState('');
  const [conferindo, setConferindo] = useState<Rascunho[] | null>(null);
  const [descartados, setDescartados] = useState<Set<number>>(new Set());

  const previa = useMemo(() => interpretar(texto, hoje), [texto, hoje]);

  const aceitar = () => {
    if (!conferindo) return;
    conferindo.forEach((r, i) => {
      if (descartados.has(i)) return;
      if (r.tipo === 'compromisso' && r.data && r.horario) {
        despachar({
          tipo: 'criar-evento',
          evento: {
            titulo: r.titulo,
            data: r.data,
            horaInicio: r.horario,
            duracaoMin: r.duracaoMin ?? 60,
            ...(r.recorrencia ? { recorrencia: r.recorrencia } : {}),
          },
        });
      } else {
        despachar({
          tipo: 'criar-tarefa',
          tarefa: {
            titulo: r.titulo,
            ...(r.data ? { data: r.data } : {}),
            ...(r.horario ? { horario: r.horario } : {}),
            ...(r.duracaoMin ? { duracaoMin: r.duracaoMin } : {}),
            ...(r.recorrencia ? { recorrencia: r.recorrencia } : {}),
          },
        });
      }
    });
    setConferindo(null);
    setDescartados(new Set());
    setTexto('');
  };

  // ── a etapa de conferência: nada foi gravado ainda ────────────────
  if (conferindo) {
    const quantos = conferindo.length - descartados.size;
    return (
      <>
        <Cartao>
          <p className="entender-aviso">
            <Icone nome="info" tamanho={17} />
            Nada foi criado ainda. Confira e confirme.
          </p>
        </Cartao>

        {conferindo.map((r, i) => (
          <Cartao key={`${r.titulo}-${i}`}>
            <div className={descartados.has(i) ? 'entender-item entender-descartado' : 'entender-item'}>
              <div className="entender-cabeca">
                <h3>{r.titulo}</h3>
                <span className="selo selo-info">
                  {r.tipo === 'compromisso' ? 'Compromisso' : 'Tarefa'}
                </span>
              </div>

              <dl className="entender-campos">
                <Linha rotulo="Dia">
                  {r.data ? (
                    <>
                      {formatarDataCompleta(r.data)}{' '}
                      <span className="entender-relativo">({dataEmPalavras(r.data, hoje)})</span>
                    </>
                  ) : (
                    <span className="entender-vazio">não identifiquei</span>
                  )}
                </Linha>
                <Linha rotulo="Horário">
                  {r.horario ?? <span className="entender-vazio">não identifiquei</span>}
                </Linha>
                {r.duracaoMin && <Linha rotulo="Duração">{duracaoEmPalavras(r.duracaoMin)}</Linha>}
                {r.recorrencia && (
                  <Linha rotulo="Repete">{recorrenciaEmPalavras(r.recorrencia)}</Linha>
                )}
              </dl>

              {r.naoEntendido.length > 0 && (
                <p className="entender-faltou">
                  <Icone nome="alerta" tamanho={15} />
                  {r.naoEntendido.join(' · ')}. Você completa depois, na tarefa.
                </p>
              )}

              <button
                type="button"
                className="botao-texto"
                onClick={() =>
                  setDescartados((atual) => {
                    const novo = new Set(atual);
                    if (novo.has(i)) novo.delete(i);
                    else novo.add(i);
                    return novo;
                  })
                }
              >
                {descartados.has(i) ? 'Trazer de volta' : 'Não criar esta'}
              </button>
            </div>
          </Cartao>
        ))}

        <div className="entender-acoes">
          <Botao
            aparencia="discreto"
            onClick={() => {
              setConferindo(null);
              setDescartados(new Set());
            }}
          >
            Voltar e reescrever
          </Botao>
          <Botao aparencia="principal" icone="check" onClick={aceitar} disabled={quantos === 0}>
            {quantos === 1 ? 'Criar 1 item' : `Criar ${quantos} itens`}
          </Botao>
        </div>
      </>
    );
  }

  // ── escrever ──────────────────────────────────────────────────────
  return (
    <>
      <Cartao>
        <div className="campo">
          <label className="campo-rotulo" htmlFor="entender-texto">
            Escreva do jeito que você pensa
          </label>
          {/*
            Marca-d'água curta de propósito.
            A primeira versão trazia a frase de exemplo inteira aqui — e num
            retrato da tela ela lia como texto JÁ ESCRITO, com o botão logo
            abaixo dizendo "escreva alguma coisa". Os exemplos completos vivem
            no cartão de baixo, onde dá para tocar e usar.
          */}
          <textarea
            id="entender-texto"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            rows={4}
            placeholder="Estudar amanhã às 19h…"
            // eslint-disable-next-line jsx-a11y/no-autofocus
            autoFocus
          />
        </div>

        <p className="campo-dica">
          Isto lê padrões de data, horário, duração e repetição — <strong>no seu
          aparelho</strong>. Nada é enviado para nenhum servidor, e nada é criado sem você
          confirmar.
        </p>

        <Botao
          aparencia="principal"
          icone="check"
          disabled={previa.length === 0}
          onClick={() => setConferindo(previa)}
        >
          {previa.length === 0
            ? 'Escreva alguma coisa'
            : previa.length === 1
              ? 'Ver o que entendi'
              : `Ver as ${previa.length} atividades`}
        </Botao>
      </Cartao>

      {texto.trim() === '' ? (
        <Cartao titulo="Dá para escrever assim">
          <ul className="entender-exemplos">
            {EXEMPLOS.map((e) => (
              <li key={e}>
                <button type="button" className="entender-exemplo" onClick={() => setTexto(e)}>
                  <Icone nome="nota" tamanho={16} />
                  {e}
                </button>
              </li>
            ))}
          </ul>
        </Cartao>
      ) : previa.length === 0 ? (
        <Cartao>
          <Vazio
            icone="info"
            titulo="Ainda não dá para criar nada disso."
            descricao="Escreva pelo menos o que precisa ser feito. Dia e horário são opcionais."
          />
        </Cartao>
      ) : (
        <Cartao titulo="Prévia">
          <ul className="entender-previa">
            {previa.map((r, i) => (
              <li key={`${r.titulo}-${i}`}>
                <strong>{r.titulo}</strong>
                <small>
                  {r.entendido.length > 0
                    ? r.entendido.join(' · ')
                    : 'só o título — o resto você completa'}
                </small>
              </li>
            ))}
          </ul>
        </Cartao>
      )}
    </>
  );
}

function Linha({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="entender-linha">
      <dt>{rotulo}</dt>
      <dd>{children}</dd>
    </div>
  );
}
