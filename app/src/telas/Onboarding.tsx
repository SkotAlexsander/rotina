/**
 * ONBOARDING — §50 do PDF mestre.
 *
 * Quatro telas curtas e o perfil. Duas regras que o material impõe e que a
 * implementação respeita:
 *
 *   "Permitir: [Pular por enquanto]"
 *   "Não obrigar o usuário a fornecer data de nascimento."
 *
 * A terceira regra é do bom senso, e é a mais importante: **o onboarding não
 * pode ser uma parede.** Quem baixou um app de organização quer organizar
 * alguma coisa, não ler sobre o app. Por isso pular está visível desde a
 * primeira tela, e o único campo que importa é o nome.
 */

import { useState } from 'react';
import { useApp } from '@estado/AppContext';
import { validarNome, validarDataNascimento, validarTextoOpcional, LIMITES } from '@nucleo/validacao';
import { Botao } from '@ui/componentes/basicos';
import { Icone, type NomeIcone } from '@ui/icones/Icone';
import './Onboarding.css';

interface Passo {
  icone: NomeIcone;
  titulo: string;
  texto: string;
}

const PASSOS: Passo[] = [
  {
    icone: 'inicio',
    titulo: 'Organize sua rotina.',
    texto: 'Tudo o que você precisa fazer, lembrar e acompanhar num lugar só.',
  },
  {
    icone: 'tarefas',
    titulo: 'Defina o que importa.',
    texto:
      'Você diz o quanto uma coisa importa e o que acontece se ela não for feita. O aplicativo sugere a ordem — e você decide.',
  },
  {
    icone: 'sino',
    titulo: 'Seja lembrada na hora certa.',
    texto:
      'Avisos que ajudam, não que atrapalham. Com horário de silêncio e nada de alerta repetido.',
  },
  {
    icone: 'perfil',
    titulo: 'Seus dados são seus.',
    texto:
      'Tudo fica neste aparelho. Não há conta, não há servidor, e nada é enviado para lugar nenhum.',
  },
];

export function Onboarding() {
  const { hoje, despachar } = useApp();
  const [passo, setPasso] = useState(0);
  const [nome, setNome] = useState('');
  const [profissao, setProfissao] = useState('');
  const [nascimento, setNascimento] = useState('');
  const [erros, setErros] = useState<string[]>([]);

  const noPerfil = passo >= PASSOS.length;

  /** Pular ainda precisa de um nome — o app trata a pessoa pelo nome o tempo todo. */
  const concluir = (comDados: boolean) => {
    if (!comDados) {
      despachar({ tipo: 'atualizar-perfil', mudancas: { nome: 'você' } });
      return;
    }

    const problemas: string[] = [];
    const n = validarNome(nome);
    if (!n.ok) problemas.push(n.erro);
    const p = validarTextoOpcional(profissao, LIMITES.profissao, 'A profissão');
    if (!p.ok) problemas.push(p.erro);
    const d = validarDataNascimento(nascimento, hoje);
    if (!d.ok) problemas.push(d.erro);

    if (problemas.length > 0) {
      setErros(problemas);
      return;
    }

    despachar({
      tipo: 'atualizar-perfil',
      mudancas: {
        nome: n.ok ? n.valor : 'você',
        ...(p.ok && p.valor !== undefined ? { profissao: p.valor } : {}),
        ...(d.ok && d.valor !== undefined ? { dataNascimento: d.valor } : {}),
      },
    });
  };

  return (
    <main className="onb">
      <div className="onb-caixa">
        {!noPerfil ? (
          <>
            <span className="onb-simbolo">
              <Icone nome={PASSOS[passo]!.icone} tamanho={30} />
            </span>
            <h1>{PASSOS[passo]!.titulo}</h1>
            <p>{PASSOS[passo]!.texto}</p>
          </>
        ) : (
          <>
            <span className="onb-simbolo">
              <Icone nome="perfil" tamanho={30} />
            </span>
            <h1>Vamos personalizar.</h1>
            <p>Só o nome é necessário. O resto você preenche quando quiser.</p>

            <form
              noValidate
              className="onb-form"
              onSubmit={(e) => {
                e.preventDefault();
                concluir(true);
              }}
            >
              <div className="campo">
                <label className="campo-rotulo" htmlFor="onb-nome">
                  Como você quer ser chamada
                </label>
                <input
                  id="onb-nome"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Marina"
                  maxLength={LIMITES.nome}
                  autoComplete="given-name"
                  // eslint-disable-next-line jsx-a11y/no-autofocus
                  autoFocus
                />
              </div>

              <div className="campo">
                <label className="campo-rotulo" htmlFor="onb-profissao">
                  O que você faz (opcional)
                </label>
                <input
                  id="onb-profissao"
                  value={profissao}
                  onChange={(e) => setProfissao(e.target.value)}
                  placeholder="Estudante de medicina"
                  maxLength={LIMITES.profissao}
                />
              </div>

              <div className="campo">
                <label className="campo-rotulo" htmlFor="onb-nascimento">
                  Data de nascimento (opcional)
                </label>
                <input
                  id="onb-nascimento"
                  type="date"
                  value={nascimento}
                  max={hoje}
                  onChange={(e) => setNascimento(e.target.value)}
                />
                <p className="campo-dica">Serve só para o aplicativo lembrar do seu dia.</p>
              </div>

              {erros.length > 0 && (
                <ul className="campo-erro" style={{ display: 'grid', gap: 'var(--e-1)' }}>
                  {erros.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              )}

              <Botao aparencia="principal" type="submit" largo>
                Começar
              </Botao>
            </form>
          </>
        )}

        <div className="onb-pontos" aria-hidden>
          {PASSOS.map((p, i) => (
            <span key={p.titulo} className={i === passo ? 'onb-ponto onb-ponto-atual' : 'onb-ponto'} />
          ))}
          <span className={noPerfil ? 'onb-ponto onb-ponto-atual' : 'onb-ponto'} />
        </div>

        {!noPerfil && (
          <div className="onb-acoes">
            {passo > 0 && (
              <Botao aparencia="discreto" onClick={() => setPasso((p) => p - 1)}>
                Voltar
              </Botao>
            )}
            <Botao aparencia="principal" onClick={() => setPasso((p) => p + 1)}>
              {passo === PASSOS.length - 1 ? 'Personalizar' : 'Continuar'}
            </Botao>
          </div>
        )}

        {/* pular está visível o tempo todo — §50 do PDF */}
        <button type="button" className="botao-texto onb-pular" onClick={() => concluir(false)}>
          Pular por enquanto
        </button>
      </div>
    </main>
  );
}
