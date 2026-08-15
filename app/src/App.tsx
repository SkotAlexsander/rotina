/**
 * A montagem: casca + tela corrente + as camadas que flutuam por cima.
 *
 * A regra do prompt mestre vale aqui com todas as letras: **tudo o que
 * aparece na interface tem comportamento, ou está marcado como futuro.**
 * As telas que ainda não existem dizem isso na cara, em vez de mostrar uma
 * maquete que não faz nada.
 */

import { useCallback, useEffect, useState } from 'react';
import { useApp } from '@estado/AppContext';
import { useRota, TELAS, type Tela } from '@estado/navegacao';
import { useTema } from '@estado/useTema';
import { naoLidas } from '@nucleo/notificacoes';
import { montarLembrete } from '@nucleo/lembretes';
import { aoTocarNoAviso } from '@servicos/agendadorNativo';
import { novoId } from '@servicos/relogio';
import type { Comando } from '@nucleo/acoes';

import { Casca } from '@ui/Casca';
import { FundoVivo } from '@ui/FundoVivo';
import { Avisos } from '@ui/componentes/Avisos';
import { Folha } from '@ui/componentes/Folha';
import { Botao, Cartao, Vazio } from '@ui/componentes/basicos';
import { FormularioTarefa, type ModoDoFormulario } from '@ui/componentes/FormularioTarefa';
import { Icone } from '@ui/icones/Icone';

import { Hoje } from '@telas/Hoje';
import { Tarefas } from '@telas/Tarefas';
import { Inbox } from '@telas/Inbox';
import { Agenda } from '@telas/Agenda';
import { Perfil } from '@telas/Perfil';
import { Avisos as TelaAvisos } from '@telas/Avisos';
import { Conquistas } from '@telas/Conquistas';
import { Progresso } from '@telas/Progresso';
import { Foco } from '@telas/Foco';
import { Projetos } from '@telas/Projetos';
import { Busca } from '@telas/Busca';
import { Entender } from '@telas/Entender';
import { Datas } from '@telas/Datas';
import { Notas } from '@telas/Notas';
import { Historico } from '@telas/Historico';
import { Onboarding } from '@telas/Onboarding';

export function App() {
  const {
    estado,
    hoje,
    agora,
    carregamento,
    despachar,
    avisos,
    dispensarAviso,
    conquistaNaFila,
    fecharConquista,
    precisaOnboarding,
  } = useApp();

  const { tela, ir } = useRota();
  useTema(estado.perfil.preferencias.tema);

  const [folhaAdicionar, setFolhaAdicionar] = useState(false);
  const [formulario, setFormulario] = useState<ModoDoFormulario | null>(null);

  const naoLidos = naoLidas(estado.notificacoes, agora).length;

  const abrirAdicionar = useCallback(() => setFolhaAdicionar(true), []);
  const desfazer = useCallback((c: Comando) => despachar(c), [despachar]);

  /*
   * Tocar no aviso do sistema abre o app na tela do item.
   *
   * O caminho do service worker já fazia isso (`notificationclick`), mas o
   * alarme do Android é outro caminho e traz o destino no `extra`. Sem este
   * ouvinte, o aviso abriria sempre em "Hoje" e ela teria de procurar o que o
   * aparelho acabou de avisar.
   */
  useEffect(
    () =>
      aoTocarNoAviso((destino) => {
        if ((TELAS as readonly string[]).includes(destino)) ir(destino as Tela);
      }),
    [ir],
  );

  // primeira abertura: apresentação curta, com "pular" sempre à vista
  if (precisaOnboarding) return <Onboarding />;

  return (
    <>
      <FundoVivo ligado={estado.perfil.preferencias.fundoVivo} />
      <Casca
        tela={tela}
        aoNavegar={ir}
        aoAdicionar={abrirAdicionar}
        avisosNaoLidos={naoLidos}
        foto={estado.perfil.avatar}
      >
        {carregamento.situacao === 'sem-memoria' && (
          <Cartao>
            <div style={{ display: 'flex', gap: 'var(--e-3)', alignItems: 'flex-start' }}>
              <Icone nome="alerta" tamanho={20} rotulo="Atenção" />
              <div>
                <p style={{ fontWeight: 'var(--p-semi)' }}>
                  Este navegador não está guardando seus dados.
                </p>
                <p style={{ color: 'var(--texto-2)', fontSize: 'var(--t-peq)' }}>
                  Você pode usar o aplicativo normalmente, mas nada será lembrado ao fechar.
                  Costuma acontecer em janela anônima. {carregamento.mensagem}
                </p>
              </div>
            </div>
          </Cartao>
        )}

        <TelaCorrente tela={tela} aoNavegar={ir} aoAdicionar={abrirAdicionar} />
      </Casca>

      {/* ─────────────────────────────────── adicionar rápido (§38 do PDF) ── */}
      <Folha aberta={folhaAdicionar} aoFechar={() => setFolhaAdicionar(false)} titulo="Adicionar">
        <div className="folha-opcoes">
          <button
            type="button"
            className="folha-opcao"
            onClick={() => {
              setFolhaAdicionar(false);
              setFormulario('tarefa');
            }}
          >
            <Icone nome="tarefas" tamanho={20} className="folha-opcao-simbolo" />
            Nova tarefa
          </button>
          <button
            type="button"
            className="folha-opcao"
            onClick={() => {
              setFolhaAdicionar(false);
              setFormulario('compromisso');
            }}
          >
            <Icone nome="agenda" tamanho={20} className="folha-opcao-simbolo" />
            Novo compromisso
          </button>
          <button
            type="button"
            className="folha-opcao"
            onClick={() => {
              setFolhaAdicionar(false);
              ir('inbox');
            }}
          >
            <Icone nome="inbox" tamanho={20} className="folha-opcao-simbolo" />
            Anotar para depois
          </button>
          <button
            type="button"
            className="folha-opcao"
            onClick={() => {
              setFolhaAdicionar(false);
              ir('entender');
            }}
          >
            <Icone nome="nota" tamanho={20} className="folha-opcao-simbolo" />
            Escrever solto
          </button>
        </div>
      </Folha>

      {/* ────────────────────────────────────────────── formulário ──── */}
      <Folha
        aberta={formulario !== null}
        aoFechar={() => setFormulario(null)}
        titulo={formulario === 'compromisso' ? 'Novo compromisso' : 'Nova tarefa'}
      >
        {formulario && (
          <FormularioTarefa
            modo={formulario}
            hoje={hoje}
            tarefas={estado.tarefas}
            eventos={estado.eventos}
            categorias={estado.categorias}
            aoCancelar={() => setFormulario(null)}
            aoSalvar={(dados, extras) => {
              const lembretes = extras.lembretes.map((minutos) =>
                montarLembrete(novoId(), dados.data, dados.horario, minutos),
              );

              if (formulario === 'compromisso') {
                despachar({
                  tipo: 'criar-evento',
                  evento: {
                    titulo: dados.titulo,
                    data: dados.data!,
                    horaInicio: dados.horario!,
                    duracaoMin: dados.duracaoMin ?? 60,
                    lembretes,
                    ...(dados.descricao ? { descricao: dados.descricao } : {}),
                  },
                });
              } else {
                despachar({
                  tipo: 'criar-tarefa',
                  tarefa: {
                    titulo: dados.titulo,
                    tags: dados.tags,
                    lembretes,
                    ...(dados.descricao ? { descricao: dados.descricao } : {}),
                    ...(dados.data ? { data: dados.data } : {}),
                    ...(dados.horario ? { horario: dados.horario } : {}),
                    ...(dados.duracaoMin ? { duracaoMin: dados.duracaoMin } : {}),
                    ...(dados.importancia ? { importancia: dados.importancia } : {}),
                    ...(dados.gravidade ? { gravidade: dados.gravidade } : {}),
                    ...(extras.categoriaId ? { categoriaId: extras.categoriaId } : {}),
                    ...(extras.recorrencia ? { recorrencia: extras.recorrencia } : {}),
                  },
                });
              }
              setFormulario(null);
            }}
          />
        )}
      </Folha>

      {/* ─────────────────────────────────────── conquista desbloqueada ── */}
      <Folha
        aberta={conquistaNaFila !== null}
        aoFechar={fecharConquista}
        titulo="Nova conquista"
      >
        {conquistaNaFila && (
          <div style={{ textAlign: 'center', display: 'grid', gap: 'var(--e-3)', padding: 'var(--e-4) 0' }}>
            {/* emoji é permitido aqui: §10 do 03 libera em conquista */}
            <span style={{ fontSize: '44px', lineHeight: 1 }}>{conquistaNaFila.icone}</span>
            <h3 style={{ fontSize: 'var(--t-h2)' }}>{conquistaNaFila.nome}</h3>
            <p style={{ color: 'var(--texto-2)' }}>{conquistaNaFila.descricao}</p>
            <Botao aparencia="principal" onClick={fecharConquista}>
              Legal
            </Botao>
          </div>
        )}
      </Folha>

      <Avisos avisos={avisos} aoDispensar={dispensarAviso} aoDesfazer={desfazer} />
    </>
  );
}

function TelaCorrente({
  tela,
  aoNavegar,
  aoAdicionar,
}: {
  tela: Tela;
  aoNavegar: (t: Tela) => void;
  aoAdicionar: () => void;
}) {
  switch (tela) {
    case 'hoje':
      return <Hoje aoNavegar={aoNavegar} aoAdicionar={aoAdicionar} />;
    case 'tarefas':
      return <Tarefas aoAdicionar={aoAdicionar} />;
    case 'inbox':
      return <Inbox />;
    case 'agenda':
      return <Agenda aoAdicionar={aoAdicionar} />;
    case 'perfil':
    case 'configuracoes':
      return <Perfil aoNavegar={aoNavegar} />;
    case 'notificacoes':
      return <TelaAvisos aoNavegar={aoNavegar} />;
    case 'conquistas':
      return <Conquistas />;
    case 'estatisticas':
      return <Progresso />;
    case 'foco':
      return <Foco aoAdicionar={aoAdicionar} />;
    case 'projetos':
      return <Projetos />;
    case 'busca':
      return <Busca aoNavegar={aoNavegar} />;
    case 'entender':
      return <Entender />;
    case 'datas':
      return <Datas />;
    case 'notas':
      return <Notas />;
    case 'historico':
      return <Historico />;
    default:
      return <AindaNaoConstruida tela={tela} />;
  }
}

/**
 * O honesto: dizer que ainda não existe.
 *
 * A alternativa seria mostrar uma maquete bonita que não faz nada — que é
 * exatamente o que o protótipo original fazia, e o que a auditoria apontou.
 */
function AindaNaoConstruida({ tela }: { tela: Tela }) {
  return (
    <Cartao>
      <Vazio
        icone="relogio"
        titulo="Esta tela ainda não foi construída."
        descricao={`"${tela}" está no plano de execução e entra numa próxima etapa. O que já funciona está em Hoje.`}
      />
    </Cartao>
  );
}
