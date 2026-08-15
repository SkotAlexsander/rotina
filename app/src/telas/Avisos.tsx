/**
 * AVISOS — a central de notificações do §20.11.
 *
 * O motor decide o que existe; esta tela mostra e deixa agir: marcar lida,
 * adiar, dispensar e abrir o que originou. Agrupada em hoje / ontem /
 * anteriores, como o §20 do PDF pede.
 *
 * Também é aqui que o app **diz a verdade sobre o alcance dos lembretes**
 * (ADR-003): num navegador, aviso com o app fechado pode atrasar. Prometer o
 * contrário seria o pior defeito possível num aplicativo de rotina.
 */

import { useMemo, useState } from 'react';
import { useApp } from '@estado/AppContext';
import type { Tela } from '@estado/navegacao';
import type { NivelNotificacao, Notificacao, TipoNotificacao } from '@nucleo/tipos';
import { adiarNotificacao, agruparPorPeriodo, OPCOES_ADIAR } from '@nucleo/notificacoes';
import { dataDoInstante, dataEmPalavras } from '@nucleo/datas';
import { medirCapacidade, pedirPermissao } from '@servicos/notificador';
import { pedirPermissaoNativa } from '@servicos/agendadorNativo';
import { Botao, Cartao, Vazio } from '@ui/componentes/basicos';
import { Icone, type NomeIcone } from '@ui/icones/Icone';
import './Avisos.css';

const SIMBOLO: Record<TipoNotificacao, NomeIcone> = {
  lembrete: 'sino',
  compromisso: 'agenda',
  prazo: 'relogio',
  atraso: 'alerta',
  acumulo: 'ajustes',
  conflito: 'alerta',
  planejamento: 'inicio',
  revisao: 'estatisticas',
  conquista: 'conquistas',
  aniversario: 'estrela',
  resumo: 'nota',
};

const TOM: Record<NivelNotificacao, string> = {
  critica: 'aviso-nivel-critica',
  alta: 'aviso-nivel-alta',
  media: 'aviso-nivel-media',
  baixa: 'aviso-nivel-baixa',
};

export function Avisos({ aoNavegar }: { aoNavegar: (t: Tela) => void }) {
  const { estado, agora, hoje, despachar } = useApp();
  const [adiando, setAdiando] = useState<string | null>(null);

  const grupos = useMemo(
    () => agruparPorPeriodo(estado.notificacoes, agora),
    [estado.notificacoes, agora],
  );
  const total = grupos.hoje.length + grupos.ontem.length + grupos.anteriores.length;
  const naoLidos = [...grupos.hoje, ...grupos.ontem, ...grupos.anteriores].filter(
    (n) => !n.lidaEm,
  ).length;

  if (total === 0) {
    return (
      <>
        <Cartao>
          <Vazio
            icone="sino"
            titulo="Nenhum aviso por aqui."
            descricao="Quando algo precisar da sua atenção, aparece nesta tela."
          />
        </Cartao>
        <AlcanceDosLembretes />
      </>
    );
  }

  return (
    <>
      {naoLidos > 0 && (
        <div className="avisos-topo">
          <span>
            {naoLidos === 1 ? '1 aviso não lido' : `${naoLidos} avisos não lidos`}
          </span>
          <button
            type="button"
            className="botao-texto"
            onClick={() => despachar({ tipo: 'notificacoes-todas-lidas' })}
          >
            Marcar todos como lidos
          </button>
        </div>
      )}

      {(
        [
          ['Hoje', grupos.hoje],
          ['Ontem', grupos.ontem],
          ['Antes disso', grupos.anteriores],
        ] as const
      )
        .filter(([, lista]) => lista.length > 0)
        .map(([titulo, lista]) => (
          <Cartao key={titulo} titulo={titulo}>
            <ul className="lista">
              {lista.map((n) => (
                <li key={n.id} className={`aviso-linha ${n.lidaEm ? 'aviso-lido' : ''}`}>
                  <span className={`aviso-simbolo ${TOM[n.nivel]}`} aria-hidden>
                    <Icone nome={SIMBOLO[n.tipo]} tamanho={18} />
                  </span>

                  <button
                    type="button"
                    className="aviso-corpo"
                    onClick={() => {
                      despachar({ tipo: 'notificacao-lida', id: n.id });
                      if (n.alvoTipo === 'tarefa') aoNavegar('tarefas');
                      else if (n.alvoTipo === 'evento') aoNavegar('agenda');
                    }}
                  >
                    <span className="aviso-linha-titulo">{n.titulo}</span>
                    <span className="aviso-linha-mensagem">{n.mensagem}</span>
                    <span className="aviso-linha-quando">
                      {dataEmPalavras(dataDoInstante(n.agendadaPara), hoje)}
                      {n.adiadaPara && ' · adiado'}
                    </span>
                  </button>

                  <div className="aviso-acoes">
                    <button
                      type="button"
                      className="botao-topo"
                      onClick={() => setAdiando(adiando === n.id ? null : n.id)}
                      aria-label={`Adiar "${n.titulo}"`}
                      aria-expanded={adiando === n.id}
                    >
                      <Icone nome="adiar" tamanho={17} />
                    </button>
                    <button
                      type="button"
                      className="botao-topo"
                      onClick={() => despachar({ tipo: 'notificacao-dispensada', id: n.id })}
                      aria-label={`Dispensar "${n.titulo}"`}
                    >
                      <Icone nome="x" tamanho={17} />
                    </button>
                  </div>

                  {adiando === n.id && (
                    <div className="aviso-adiar">
                      {OPCOES_ADIAR.map((o) => (
                        <button
                          key={o.rotulo}
                          type="button"
                          className="escolha"
                          onClick={() => {
                            const adiada: Notificacao = adiarNotificacao(n, o.minutos, agora);
                            despachar({
                              tipo: 'notificacao-adiada',
                              id: n.id,
                              ate: adiada.adiadaPara!,
                            });
                            setAdiando(null);
                          }}
                        >
                          {o.rotulo}
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </Cartao>
        ))}

      <AlcanceDosLembretes />
    </>
  );
}

/**
 * O aviso honesto do ADR-003.
 *
 * Mede o que ESTE aparelho consegue, em vez de prometer no genérico. Se um dia
 * o app virar APK, este texto muda sozinho — porque ele lê a capacidade, não
 * uma constante.
 */
function AlcanceDosLembretes() {
  /*
   * A capacidade é MEDIDA, não deduzida — e re-medida depois de pedir a
   * permissão, senão a tela continuaria dizendo "falta permitir" com a
   * permissão já concedida.
   */
  const [capacidade, setCapacidade] = useState(() => medirCapacidade());
  const { agendador } = useApp();
  const emSegundoPlano = capacidade.nivel === 'segundo-plano';

  /*
   * A terceira linha é a única que mudou de resposta ao virar aplicativo
   * instalado — e ela lê o agendador em vez de afirmar por conta própria.
   *
   * A auditoria de entrega mostrou por que isto precisa ser medido: durante um
   * tempo o texto dizia que "a versão instalada resolve", e empacotar o app
   * sozinho NÃO resolvia. Dentro do aplicativo instalado o app também roda numa
   * WebView, que morre junto com ele. O que resolve é o alarme registrado no
   * sistema — e ou ele está registrado, ou não está.
   */
  const comAppFechado = agendador?.registrados
    ? ('ok' as const)
    : agendador?.disponivel
      ? ('parcial' as const)
      : ('nao' as const);

  return (
    <Cartao titulo="Até onde os lembretes chegam">
      <ul className="alcance">
        <li className="alcance-ok">
          <Icone nome="check" tamanho={16} />
          <span>
            <strong>Com o aplicativo aberto</strong> — o aviso aparece aqui, na hora certa.
          </span>
        </li>
        <li className={emSegundoPlano ? 'alcance-ok' : 'alcance-parcial'}>
          <Icone nome={emSegundoPlano ? 'check' : 'info'} tamanho={16} />
          <span>
            <strong>Em segundo plano</strong> —{' '}
            {emSegundoPlano ? 'ligado.' : capacidade.explicacao}
          </span>
        </li>
        <li className={`alcance-${comAppFechado}`}>
          <Icone
            nome={comAppFechado === 'ok' ? 'check' : comAppFechado === 'parcial' ? 'info' : 'alerta'}
            tamanho={16}
          />
          <span>
            <strong>Com o aplicativo fechado</strong> —{' '}
            {agendador
              ? agendador.explicacao
              : 'o navegador não garante. Só o aplicativo instalado no celular resolve isso.'}
          </span>
        </li>
      </ul>

      {agendador?.adiados ? (
        <p className="campo-dica">
          {agendador.adiados} {agendador.adiados === 1 ? 'lembrete mais distante fica' : 'lembretes mais distantes ficam'}{' '}
          fora da fila do aparelho por enquanto —{' '}
          {agendador.adiados === 1 ? 'ele entra' : 'eles entram'} sozinho
          {agendador.adiados === 1 ? '' : 's'} conforme a data se aproxima.
        </p>
      ) : null}

      {/*
        O pedido de permissão mora AQUI, e não no arranque.
        A primeira montagem no Android pedia a permissão por cima da tela de
        apresentação — antes de a pessoa ter visto o que o aplicativo faz. É a
        forma mais confiável de ouvir "não", e "não" no Android 13+ não se
        pergunta de novo: só se desfaz nas configurações do aparelho.
        Nesta tela ela já está lendo sobre lembretes; o pedido faz sentido.
      */}
      {agendador?.permissao === 'nao-pedida' && (
        <Botao
          aparencia="principal"
          icone="sino"
          onClick={() => {
            void pedirPermissaoNativa();
          }}
        >
          Deixar os lembretes tocarem no celular
        </Botao>
      )}

      {agendador?.permissao === 'negada' && (
        <p className="campo-dica">
          Para religar: configurações do celular → Aplicativos → Central Pessoal → Notificações.
        </p>
      )}

      {!agendador?.disponivel &&
        capacidade.suportaServiceWorker &&
        capacidade.permissao === 'default' && (
          <Botao
            aparencia="secundario"
            icone="sino"
            onClick={() => {
              void pedirPermissao().then(() => setCapacidade(medirCapacidade()));
            }}
          >
            Permitir notificações
          </Botao>
        )}
    </Cartao>
  );
}
