/**
 * Navegação — sem biblioteca de rotas.
 *
 * O ADR-001 deixou o `react-router` em aberto, para entrar só se fizesse falta.
 * Não fez: são 12 telas sem parâmetro de URL aninhado, e o que realmente
 * importa aqui é uma coisa que o roteador não resolveria melhor —
 * **o botão físico de voltar do Android**.
 *
 * Usando `history.pushState` + `popstate`, voltar fecha a folha aberta, depois
 * sai da tela, depois sai do app. É o comportamento que o Android espera, e o
 * que o usuário do Acervo já cobrou neste repositório.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

export const TELAS = [
  'hoje',
  'tarefas',
  'agenda',
  'projetos',
  'inbox',
  'foco',
  'entender',
  'notas',
  'datas',
  'conquistas',
  'estatisticas',
  'historico',
  'notificacoes',
  'busca',
  'perfil',
  'configuracoes',
] as const;

export type Tela = (typeof TELAS)[number];

export const TELA_INICIAL: Tela = 'hoje';

function lerDaUrl(): Tela {
  const bruto = window.location.hash.replace(/^#\/?/, '');
  return (TELAS as readonly string[]).includes(bruto) ? (bruto as Tela) : TELA_INICIAL;
}

export function useRota() {
  const [tela, setTela] = useState<Tela>(() =>
    typeof window === 'undefined' ? TELA_INICIAL : lerDaUrl(),
  );

  useEffect(() => {
    const aoVoltar = () => setTela(lerDaUrl());
    window.addEventListener('popstate', aoVoltar);
    window.addEventListener('hashchange', aoVoltar);
    return () => {
      window.removeEventListener('popstate', aoVoltar);
      window.removeEventListener('hashchange', aoVoltar);
    };
  }, []);

  const ir = useCallback((destino: Tela) => {
    if (destino === lerDaUrl()) return;
    window.location.hash = `#/${destino}`;
    setTela(destino);
  }, []);

  const voltar = useCallback(() => {
    window.history.back();
  }, []);

  return { tela, ir, voltar };
}

/*
 * ─── O CONTROLE DE CAMADAS ────────────────────────────────────────────────
 *
 * Três defeitos distintos moram aqui, todos encontrados na bancada de
 * navegador e nenhum visível em teste de unidade. Vale registrar os três,
 * porque a solução de cada um parece supérflua sem o caso que a motivou.
 *
 * 1. FOLHA QUE FECHAVA A FOLHA SEGUINTE.
 *    Ao trocar de uma folha para outra ("Adicionar" → "Nova tarefa"), a
 *    limpeza da primeira chamava `history.back()`, e o `popstate` chegava
 *    DEPOIS de a segunda já ter registrado o ouvinte dela — que se fechava
 *    sozinha no instante em que abria. Daí a ficha de "este voltar fui eu
 *    que causei".
 *
 * 2. A FICHA ERA CONSUMIDA POR OUVINTE, E NÃO POR EVENTO.
 *    Com DUAS camadas abertas (o detalhe da tarefa e, por cima dele, a folha
 *    de escrever nota), o mesmo `popstate` chega aos dois ouvintes. O primeiro
 *    consumia a ficha; o segundo, sem ficha, entendia "voltar de verdade" e
 *    fechava. Resultado: abrir a nota fechava o detalhe e não abria nada.
 *    Um evento tem UM veredito — por isso o veredito agora é memorizado no
 *    próprio evento.
 *
 * 3. VOLTAR FECHAVA TODAS AS CAMADAS DE UMA VEZ.
 *    Um "voltar" legítimo com duas camadas abertas era ouvido pelas duas.
 *    O botão do Android descasca uma camada por vez — por isso só a camada
 *    do topo reage.
 */
const voltasProvocadasPeloApp = new Set<number>();
let sequencia = 0;

/** Pilha de camadas abertas, na ordem em que abriram. A última é a do topo. */
const camadasAbertas: number[] = [];

/**
 * Marca que o próximo `popstate` foi provocado por nós.
 *
 * A ficha se apaga sozinha em meio segundo. Sem esse prazo, um `back()` cuja
 * navegação nunca chega (porque a rota mudou no meio) deixaria a ficha pendurada
 * — e ela engoliria um "voltar" legítimo mais adiante.
 */
function marcarVoltaNossa(): void {
  const ficha = ++sequencia;
  voltasProvocadasPeloApp.add(ficha);
  setTimeout(() => voltasProvocadasPeloApp.delete(ficha), 500);
}

/*
 * O veredito fica preso ao evento, não ao ouvinte: quem julgar primeiro
 * decide, e todos os outros ouvintes do MESMO evento leem a mesma resposta.
 * `WeakMap` porque o evento é descartado logo depois — nada a limpar.
 */
const veredito = new WeakMap<Event, boolean>();

function ehVoltaNossa(evento: Event): boolean {
  const jaJulgado = veredito.get(evento);
  if (jaJulgado !== undefined) return jaJulgado;

  const primeira = voltasProvocadasPeloApp.values().next();
  const nossa = !primeira.done;
  if (nossa) voltasProvocadasPeloApp.delete(primeira.value);

  veredito.set(evento, nossa);
  return nossa;
}

/**
 * Fecha camada sobreposta (folha, modal) com o "voltar" do sistema.
 *
 * Empilha uma entrada no histórico ao abrir e a consome ao fechar. Sem isto,
 * no Android o gesto de voltar com um modal aberto SAI DO APLICATIVO — que é
 * o defeito clássico de PWA e o motivo de este arquivo existir.
 */
export function useVoltarFecha(aberto: boolean, fechar: () => void): void {
  /*
   * `fechar` costuma ser uma função criada na hora (`() => setAberta(false)`),
   * ou seja, uma identidade nova a cada render. Se ela entrasse nas dependências
   * do efeito, cada render desmontaria e remontaria a camada — com um
   * `history.back()` e um `pushState()` por render. O efeito passa a depender só
   * de `aberto`, e lê sempre a versão mais recente pela referência.
   */
  const fecharRef = useRef(fechar);
  useEffect(() => {
    fecharRef.current = fechar;
  });

  useEffect(() => {
    if (!aberto) return;

    const minhaCamada = ++sequencia;
    camadasAbertas.push(minhaCamada);
    window.history.pushState({ camada: true }, '');

    /*
     * Quando o próprio navegador tira a entrada do histórico, a limpeza não
     * deve tirá-la de novo — senão come a entrada da camada de baixo.
     */
    let fechadaPeloVoltar = false;

    const aoVoltar = (evento: PopStateEvent) => {
      if (camadasAbertas[camadasAbertas.length - 1] !== minhaCamada) return;
      if (ehVoltaNossa(evento)) return;
      fechadaPeloVoltar = true;
      fecharRef.current();
    };
    window.addEventListener('popstate', aoVoltar);

    return () => {
      window.removeEventListener('popstate', aoVoltar);
      const posicao = camadasAbertas.indexOf(minhaCamada);
      if (posicao >= 0) camadasAbertas.splice(posicao, 1);

      if (fechadaPeloVoltar) return;
      /*
       * Fechada pelo botão da tela: a entrada empilhada continua lá.
       * Consumi-la aqui evita que a pessoa precise apertar voltar duas vezes.
       */
      if ((window.history.state as { camada?: boolean } | null)?.camada) {
        marcarVoltaNossa();
        window.history.back();
      }
    };
  }, [aberto]);
}

export const TITULOS: Record<Tela, string> = {
  hoje: 'Hoje',
  tarefas: 'Tarefas',
  agenda: 'Agenda',
  projetos: 'Projetos',
  inbox: 'Caixa de entrada',
  foco: 'Modo Foco',
  /*
   * O nome não é "Assistente com IA" de propósito.
   *
   * É um interpretador de padrões de data e horário, rodando no aparelho —
   * ver ADR-005. Chamar de inteligência artificial o que é uma tabela de
   * expressões regulares seria vender o que não é.
   */
  entender: 'Escrever solto',
  notas: 'Notas',
  datas: 'Datas importantes',
  conquistas: 'Conquistas',
  estatisticas: 'Progresso',
  historico: 'Histórico',
  notificacoes: 'Avisos',
  busca: 'Buscar',
  perfil: 'Perfil',
  configuracoes: 'Configurações',
};
