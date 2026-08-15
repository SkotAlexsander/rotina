# Arquitetura

> Central Pessoal Inteligente · 14/08/2026
> Decisões formais: [ADR-001 stack](decisoes/ADR-001-stack.md) ·
> [ADR-002 dados locais](decisoes/ADR-002-dados-locais-sem-servidor.md) ·
> [ADR-003 notificações](decisoes/ADR-003-notificacoes.md) ·
> [ADR-004 datas](decisoes/ADR-004-datas.md)

---

## 1. A ideia central: um núcleo que não toca em nada

O §6 do prompt 05 pede que as regras de negócio sejam centralizadas e que a interface não
tenha cópias diferentes delas. O §40 do prompt 04 pede que o dado flua: concluir uma
tarefa tem que atualizar Hoje, Calendário, Projeto, Progresso, Histórico e Conquistas.

As duas coisas saem da mesma escolha estrutural:

```
       ┌──────────────────────────────────────────────┐
       │  NÚCLEO  (TypeScript puro, sem DOM, sem I/O) │
       │  não sabe que existe tela, banco ou relógio  │
       │                                              │
       │  datas · prioridade · agenda · recorrência   │
       │  conquistas · notificações · estatísticas    │
       │  interpretação de linguagem · validação      │
       └───────────────────┬──────────────────────────┘
                           │  funções puras: (estado, agora) → resultado
       ┌───────────────────┴──────────────────────────┐
       │  ESTADO  (Context + reducer)                 │
       │  uma fonte só. Toda tela lê daqui.           │
       └───────┬───────────────────────────┬──────────┘
               │                           │
   ┌───────────┴──────────┐   ┌────────────┴───────────┐
   │ DADOS (persistência) │   │ SERVIÇOS (o mundo)     │
   │ Repositorio (porta)  │   │ relógio · notificador  │
   │ IndexedDB · migração │   │ armazenamento · export │
   └──────────────────────┘   └────────────────────────┘
               │
   ┌───────────┴──────────────────────────────────────┐
   │ UI: telas → componentes → tokens                 │
   │ não calcula nada. Só mostra e dispara ação.      │
   └──────────────────────────────────────────────────┘
```

**A regra que sustenta tudo:** o núcleo **recebe o instante como argumento** e nunca lê o
relógio, nunca lê o banco, nunca toca no DOM. É isso que torna testável a frase "essa
tarefa tem prioridade alta porque vence amanhã" — dá para provar em 3 ms, sem navegador,
em qualquer data, inclusive 29 de fevereiro.

É o mesmo desenho que o bot da clínica adotou neste repositório, e pelo mesmo motivo:
quando a bancada aprovava um bot quebrado, o que mentia era sempre a camada que tocava a
tela.

---

## 2. Os três conceitos que o produto inteiro gira em torno

O §16 do prompt 02 é explícito: **Importância ≠ Gravidade ≠ Prioridade.** Hoje o
protótipo tem só um campo. Aqui eles ficam separados de verdade.

| Conceito | A pergunta | Níveis | Quem define |
|---|---|---|---|
| **Importância** | "Quanto isso importa?" | baixa · média · alta · muito alta | a Marina |
| **Gravidade** | "O que acontece se eu não fizer?" | normal · atenção · crítica · urgente | a Marina |
| **Prioridade** | "O que deve vir primeiro?" | normal · importante · urgente | **o sistema sugere**, ela decide |

Nenhum dos dois primeiros é obrigatório (§7 do prompt 04: campos avançados são opcionais).
Sem eles, a prioridade sai do prazo, que é o que sobra — e o app diz isso na cara.

### A conta da prioridade

Uma nota de 0 a 23, virando um dos três níveis. Os pesos ficam numa tabela nomeada, para
serem ajustáveis sem caçar número solto no código:

```
importância    baixa 0  ·  média 2  ·  alta 4  ·  muito alta 6
gravidade      normal 0 ·  atenção 2,5 ·  crítica 5 ·  urgente 7,5
prazo          atrasada 8 · hoje 6 · amanhã 4 · em 2-3 dias 2,5 · em 4-7 dias 1 · depois 0 · sem data 0
duração        +1,5 se leva 2h ou mais E vence hoje ou amanhã
                    (tarefa longa com prazo curto precisa começar antes, não na hora)

nota ≥ 11  → urgente        nota ≥ 6 → importante        abaixo → normal
```

O corte de urgente é **11, e não 12**, por causa de um caso concreto que só
apareceu quando os testes rodaram: gravidade crítica (5) + prazo hoje (6) dá
exatamente 11, e com o corte em 12 uma tarefa **crítica para hoje** ficava
classificada como apenas "importante". Em 11 ela é urgente, e "crítica e vence
amanhã" (5 + 4 = 9) continua importante — que é o certo: o crítico de hoje vem
antes do crítico de amanhã.

A gravidade pesa um pouco mais que a importância de propósito: "o que acontece se eu não
fizer" é a pergunta que separa o que dói de verdade. Uma prova vale mais que um trabalho
que dá para entregar atrasado, mesmo que os dois sejam importantes.

### A conta devolve o motivo, não só o número

O §8 do PDF pede a frase *"Essa tarefa parece ter prioridade alta porque vence amanhã."*
Então a função não retorna um nível: retorna nível **e** o fator que mais pesou.

```ts
calcularPrioridade(tarefa, hoje) → {
  nivel: 'urgente',
  nota: 13.5,
  motivo: 'vence amanhã e é crítica',
  fatores: [ {nome:'prazo', peso:4}, {nome:'gravidade', peso:5}, ... ]
}
```

Sem isso, a sugestão vira caixa preta — e o §43 do prompt 04 exige que a usuária mantenha
o controle. Controle sem explicação é só obediência.

### O ajuste manual vence, e é lembrado

Quando ela troca a prioridade na mão, o campo `prioridadeManual` é gravado e a sugestão
para de sobrescrever. O card mostra que foi ela quem definiu, com um caminho de volta para
"usar a sugestão".

---

## 3. Modelo de dados

Segue o §49 do PDF e o §1 do prompt 06, com os ajustes que a decisão local-first permite
(sem `user_id`: só existe uma pessoa) e o que os `.md` acrescentaram (importância e
gravidade, que não estavam no PDF).

Convenções, valendo em todas as entidades: `id` é `crypto.randomUUID()` — não
`Date.now()`, que colide (defeito D-extra da auditoria); data civil é texto `AAAA-MM-DD`;
horário é `HH:MM`; duração em minutos; carimbos são ISO completo. Ver
[ADR-004](decisoes/ADR-004-datas.md).

```
PERFIL          id, nome, nomeExibicao, profissao, avatar, dataNascimento,
                preferencias, configNotificacoes, criadoEm, atualizadoEm

TAREFA          id, titulo, descricao, categoriaId, projetoId,
                importancia, gravidade, prioridadeManual, prioridadeCalculada,
                status, data, horario, duracaoMin,
                lembretes[], recorrencia, dependeDe[], tags[],
                criadaEm, concluidaEm, adiamentos[]

EVENTO          id, titulo, descricao, data, horaInicio, duracaoMin, local,
                lembretes[], recorrencia, criadoEm

PROJETO         id, nome, descricao, status, prazo, criadoEm
                (progresso NÃO é campo: é derivado das tarefas — §3 do prompt 06)

CATEGORIA       id, nome, icone, cor
NOTA            id, texto, tarefaId?, projetoId?, eventoId?, criadaEm
ITEM_INBOX      id, texto, criadoEm
LEMBRETE        id, alvoTipo, alvoId, minutosAntes, disparaEm, status
NOTIFICACAO     id, tipo, titulo, mensagem, prioridade, agendadaPara,
                lidaEm, adiadaPara, alvoTipo, alvoId
CONQUISTA       id, nome, descricao, condicao, desbloqueadaEm
DATA_IMPORTANTE id, titulo, data, tipo, descricao, lembrete, notificar
HISTORICO       id, acao, entidadeTipo, entidadeId, em, dados
SESSAO_FOCO     id, tarefaId, inicio, fim, duracaoMin, concluida
```

**Progresso de projeto não é campo armazenado.** O §3 do prompt 06 manda não duplicar
informação; progresso guardado é progresso que desatualiza. É calculado das tarefas na
hora de mostrar — e o caso "projeto sem tarefas" devolve `null`, não `NaN` (defeito D9 da
auditoria).

**Adiar é registrado, não apagado.** O §22 do prompt 04 pede histórico de adiamentos e diz
que adiar não deve parecer falha. Fica um vetor na tarefa, alimentando a conquista
"Devagar, mas foi".

---

## 4. Estrutura de pastas

```
app/
├── index.html
├── package.json · tsconfig.json · vite.config.ts
├── public/
│   ├── manifest.webmanifest
│   ├── sw.js                  ← service worker (offline + notificação nível 2)
│   ├── fontes/                ← tipografia local, sem chamar o Google
│   └── icones/
├── src/
│   ├── nucleo/                ← PURO. sem DOM, sem I/O, sem relógio. É o que se testa.
│   │   ├── tipos.ts           ← as entidades acima
│   │   ├── datas.ts           ← toda conversão de data mora aqui, e só aqui
│   │   ├── prioridade.ts      ← a conta da seção 2
│   │   ├── agenda.ts          ← conflito por sobreposição, "cabe aqui?", sobrecarga,
│   │   │                        "quanto tempo tenho?", organizar meu dia
│   │   ├── recorrencia.ts     ← diário/semanal/mensal/dias específicos
│   │   ├── notificacoes.ts    ← o motor do §20: (estado, agora) → o que avisar
│   │   ├── conquistas.ts      ← condições avaliadas sobre o estado
│   │   ├── estatisticas.ts    ← resumo do dia, da semana, do mês
│   │   ├── interpretar.ts     ← "amanhã estudar às 19h" → rascunho de tarefa
│   │   └── validacao.ts       ← toda entrada é suspeita (§5 do prompt 01)
│   ├── dados/
│   │   ├── repositorio.ts     ← a PORTA. a UI só conhece isto.
│   │   ├── indexeddb.ts       ← a implementação de hoje
│   │   ├── migracoes.ts       ← versão do esquema → passos de migração (§7 do prompt 06)
│   │   └── transferencia.ts   ← exportar / importar / apagar tudo
│   ├── estado/
│   │   ├── AppContext.tsx     ← fonte única. toda tela lê daqui.
│   │   └── acoes.ts           ← concluir, adiar, criar… cada uma efetiva em cascata
│   ├── servicos/
│   │   ├── relogio.ts         ← o único lugar que lê `new Date()`
│   │   ├── notificador.ts     ← a porta do ADR-003, com as 3 implementações
│   │   └── armazenamento.ts   ← `storage.persist()`, cotas, aviso de backup
│   ├── ui/
│   │   ├── tokens.css         ← FONTE ÚNICA de cor, espaço, raio, sombra, tipografia
│   │   ├── global.css
│   │   ├── componentes/       ← Botao, Campo, Card, Selo, Modal, Folha, Vazio, Esqueleto…
│   │   └── icones/            ← sprite SVG, uma só linguagem
│   ├── telas/                 ← Hoje, Tarefas, Calendário, Projetos, Inbox, Foco,
│   │                            Conquistas, Estatísticas, Notificações, Perfil,
│   │                            Configurações, Busca, Onboarding
│   ├── App.tsx · main.tsx
│   └── testes/                ← espelha nucleo/ — um arquivo de teste por módulo
└── qa/                        ← medição em navegador real (12 larguras, contraste, toque)
```

Uma regra de dependência, verificável por leitura de `import`: **`nucleo/` não importa
nada de `ui/`, `dados/`, `servicos/` nem de biblioteca externa.** Se um dia importar, o
núcleo deixou de ser testável e a arquitetura vazou.

---

## 5. O fluxo que amarra as funcionalidades

O §40 do prompt 04 pede que concluir uma tarefa atualize tudo. Isso não pode depender de
cada tela lembrar de se atualizar — vira o "estado duplicado" que o §5 do prompt 05
proíbe. Então concluir é **uma ação só**, com efeitos em cascata dentro do estado:

```
concluirTarefa(id, agora)
   ├── tarefa.status = concluída, concluidaEm = agora
   ├── cancela os lembretes futuros dela            (§20.12 do prompt 04)
   ├── remove as notificações agendadas dela
   ├── grava no histórico
   ├── recalcula o progresso do dia                  (real, das tarefas — não constante)
   ├── recalcula o progresso do projeto, se houver
   ├── libera as tarefas que dependiam dela          (§17 do prompt 04)
   ├── avalia conquistas                             (e mostra a que desbloquear)
   └── devolve o feedback: "Tudo certo."             (§42 do prompt 04)
```

Como todas as telas leem do mesmo estado, nenhuma precisa saber que isso aconteceu.

---

## 6. Design system

Vem do que o protótipo já resolveu bem, com as correções que a auditoria apontou.

**Fonte única em `tokens.css`.** Nenhum componente escreve cor, espaço ou raio literal —
o §21 do prompt 03 proíbe valor aleatório por componente.

- **Cor:** a paleta verde-editorial do protótipo, nos dois temas, mais os tokens que
  faltam (estados de foco, superfície elevada, sobreposição de modal).
- **Tipografia:** uma família, servida localmente. Escala Display · H1 · H2 · H3 · Corpo ·
  Corpo pequeno · Legenda · Rótulo.
- **Espaço:** 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64.
- **Toque:** todo alvo com **no mínimo 44×44px**. A auditoria achou nove controles abaixo
  disso, incluindo o de concluir tarefa, com 21px. É medido por script no QA, não no olho.
- **Emoji fora da estrutura.** Ícone é SVG que herda cor e escala. Emoji fica em
  conquista, aniversário e comemoração — decisão registrada na seção 6.2 da auditoria.
- **Movimento curto e com propósito**, `prefers-reduced-motion` respeitado (já está no
  protótipo, e continua).

---

## 7. Como o produto se prova

| Camada | Como se verifica | Onde |
|---|---|---|
| Núcleo | Vitest, sem navegador. Prioridade, conflito, recorrência, silêncio, bissexto, motor de notificação | `src/testes/` |
| Persistência | escreve → recarrega → confere; migração de esquema testada dos dois lados | `src/testes/` |
| Tela | Playwright em Chromium: 12 larguras × telas × 2 temas — overflow, alvo de toque, contraste, erro de console | `qa/` |
| Fluxo | percursos do §24 do prompt 02 e do §1 do prompt 07, do jeito que a pessoa faz | `qa/` |

O que **não** se verifica sozinho, e fica dito: se está bonito, se o tom dos textos agrada,
e se o lembrete toca no aparelho dela. Esses precisam de olho humano — e vão listados como
tal no `ESTADO.md`, nunca como "pronto".

---

## 8. Ordem de construção

O PDF traz uma ordem obrigatória de 29 passos. Ela é seguida, com uma inversão declarada:
**persistência e núcleo vêm antes das telas.**

O PDF põe "implementar dashboard" no passo 07 e o modelo de dados na etapa 49. Construir
tela sobre dado que ainda não existe é exatamente como o protótipo atual nasceu — e é por
isso que ele mostra 72% com 2 de 6 tarefas feitas. A ordem aqui é: dado real → regra
testada → tela que só mostra.

O restante da sequência do PDF é respeitado. O plano fase a fase está em
[02-PLANO-EXECUCAO.md](02-PLANO-EXECUCAO.md).
