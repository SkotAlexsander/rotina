# ADR-001 — A stack: PWA local em Vite + React + TypeScript

- **Data:** 14/08/2026
- **Situação:** aceita
- **Contexto:** primeira decisão do projeto, tomada depois da [auditoria](../00-AUDITORIA.md)

## Decisão

O Marina App é um **PWA instalável**, escrito em **Vite + React + TypeScript**, com o
núcleo de regras em TypeScript puro e testado com **Vitest**. Preparado para virar APK
Android por Capacitor mais tarde, sem reescrever nada.

## O problema

O material diz "aplicativo mobile" (prompts 05, 06 e 07) e "Mobile First" (§42 do PDF),
mas não diz em que tecnologia. O que existe é um arquivo HTML único de 1.198 linhas.
Três caminhos eram viáveis.

## Alternativas consideradas

### A) Continuar no arquivo HTML único, sem build

A favor: roda com dois cliques, zero dependência, é o que já existe.

Contra: o escopo escrito são 59 etapas, 7 entidades, 15 telas, motor de notificações,
recorrência, dependências entre tarefas, estatísticas. Isso não cabe num arquivo — e o
§8 do prompt 05 e a etapa 56 do PDF proíbem, com todas as letras, "arquivos gigantes",
"funções gigantes" e "código duplicado". O caminho A viola o pedido no segundo dia.

Contra também: sem tipos e sem teste, o núcleo (prioridade, conflito, recorrência,
notificação) é justamente onde o erro não aparece na tela. Uma prioridade calculada
errado não quebra nada — só entrega a resposta errada, todo dia, em silêncio.

### B) React Native / Expo

A favor: "aplicativo mobile" no sentido literal; notificação local nativa e agendada pelo
sistema operacional, que é o único jeito de o lembrete tocar com o app fechado.

Contra: exige cadeia Android completa, emulador ou aparelho para ver qualquer coisa, e
torna cada iteração cara. O histórico deste repositório é explícito no ponto: os apps
Prato e Acervo têm centenas de verificações na parte web e **zero** na casca nativa,
porque provar a casca nativa é caro e ficou sempre para depois.

Contra: as duas referências visuais entregues mostram um app que também precisa existir
em desktop (o próprio prompt 02 §5 e o PDF §30 pedem sidebar e layout de desktop). Em
React Native, desktop é um segundo alvo, não o mesmo código.

### C) PWA em Vite + React + TypeScript ← **escolhida**

A favor:

- **Mesmo código serve celular e desktop**, que é literalmente o que os prompts 02 e 03
  pedem (bottom navigation no celular, sidebar no desktop, "não simplesmente diminuir o
  desktop").
- **Camadas de verdade**, como manda o §2 do prompt 05: UI · componentes · estado ·
  regras de negócio · serviços · persistência.
- **O núcleo vira TypeScript puro sem I/O e roda em teste sem navegador.** É o que
  permite provar prioridade, conflito, recorrência e sobrecarga sem clicar em nada.
- **Verificação barata e repetível:** Playwright já está nesta máquina e mede as 12
  larguras do §3 do prompt 02 em segundos.
- **Rota conhecida até o APK.** Este repositório já levou Prato, Acervo e Vitrola de PWA
  a APK assinado com Capacitor. Não é aposta, é caminho andado.

Contra, e assumido: **notificação com o app fechado é limitada no navegador.** Ver
[ADR-003](ADR-003-notificacoes.md), que trata disso de frente em vez de fingir que
resolve.

## Dependências, uma a uma

A regra do §10 do prompt 01 e do §46 do PDF é não adicionar biblioteca sem justificativa.
Então cada uma tem que se defender:

| Dependência | Por que entra |
|---|---|
| `react` + `react-dom` | 15 telas com estado compartilhado. Reescrever reconciliação à mão é a dependência mais cara de todas, só que invisível |
| `typescript` | O §7 do prompt 05 pede modelos consistentes e o §8 pede tipagem. Data e horário são a fonte nº 1 de bug (§5 do prompt 06) — tipo pega isso na compilação |
| `vite` + `@vitejs/plugin-react` | Build, dev server e geração do bundle |
| `vitest` | Testa o núcleo puro. Sem isso, "prioridade sugerida corretamente" é opinião |
| `playwright` (só dev) | Mede responsividade e acessibilidade em navegador real, nas 12 larguras exigidas |

**O que fica de fora, de propósito:** biblioteca de componentes (Material, shadcn,
Chakra) — o §2 do prompt 03 proíbe parecer template genérico; biblioteca de data
(date-fns, dayjs, luxon) — ver [ADR-004](ADR-004-datas.md); biblioteca de estado (Redux,
Zustand, Jotai) — o §5 do prompt 05 pede centralizar **só** o que precisa ser
compartilhado, e Context + reducer dá conta; biblioteca de gráfico — as estatísticas do
§38 do PDF pedem "gráficos simples", e SVG à mão resolve sem 200 KB de bundle;
biblioteca de animação — as microinterações pedidas são curtas e CSS as faz.

`react-router-dom` fica **em aberto** até a fase de navegação: entra só se o botão físico
de voltar do Android exigir. Se o `history` do navegador resolver, não entra.

## Consequências

- É preciso `npm install` e `npm run build`. Deixa de ser "abrir o arquivo".
- Ganha-se `npm test` e medição por navegador — que é o que separa "parece funcionar" de
  "está provado".
- O caminho para APK fica aberto e não precisa ser decidido agora.
- A tipografia passa a ser servida localmente (ver auditoria §5): sem chamada ao Google,
  e funciona offline.
