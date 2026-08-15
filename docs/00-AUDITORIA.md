# Auditoria do que existe hoje

> Central Pessoal Inteligente · **14/08/2026** · antes de escrever uma linha de código novo.
> Método: leitura completa do material + **medição e prova em Chromium real**. O que está
> marcado como CONFIRMADO foi reproduzido rodando o arquivo, não deduzido do código.

---

## 1. O que foi lido

| Arquivo | O que é |
|---|---|
| `Central Pessoal Inteligente.pdf` (38 pág.) | **Prompt mestre.** 59 etapas, modelo de dados, ordem obrigatória de execução |
| `PROMPT — UI-UX DESIGNER…pdf` (29 pág.) | **Prompt de design.** Design system, paleta, gamificação, UX writing, visão final |
| `00_LEIA_PRIMEIRO.md` | Índice dos quatro primeiros prompts |
| `01_SEGURANCA_CODIGO_CLAUDE.md` | Auditoria de segurança e privacidade |
| `02_RESPONSIVIDADE_FUNCIONAMENTO_CLAUDE.md` | Responsividade, QA, estados, 12 breakpoints |
| `03_DESIGN_COHERENCIA_CLAUDE.md` | Design system, coerência, tokens, UX writing |
| `04_FUNCIONALIDADE_PROPOSITO_CLAUDE(1).md` | Propósito, fluxos, e o **motor de notificações** (§20 a §20.15) |
| `05_ARQUITETURA_CODIGO_MOBILE_CLAUDE.md` | Camadas, componentização, estado, regras de negócio |
| `06_BANCO_MODELO_DADOS_MOBILE_CLAUDE.md` | Entidades, relacionamentos, offline, datas, migrações |
| `07_TESTES_QA_MOBILE_CLAUDE.md` | Fluxos críticos, casos extremos, regressão |
| `451d03fa-…png` | **Referência visual definitiva** — 10 telas com **Marina Alves**, claro e escuro |
| `44226e37-…png` | Referência anterior — mesmas telas com a persona genérica "Alex Souza" |
| `central-pessoal-inteligente.html` | **O protótipo.** 1.198 linhas, 71 KB, arquivo único |

Não há código-fonte além do HTML. Não há `package.json`, banco, API, repositório git,
dependências, testes nem build. **O projeto começa aqui.**

---

## 2. O que o protótipo é de verdade

É uma **maquete navegável de alta fidelidade**, não um produto pela metade. A distinção
importa porque muda o que se faz com ele: não há o que "consertar e continuar" — há um
desenho a aproveitar e um produto a construir por baixo.

O que ele já resolve bem, e que vale preservar:

- **Direção visual madura.** Tokens de cor completos nos dois temas, escala de espaçamento,
  raios, sombras, uma família tipográfica com pesos, `prefers-reduced-motion` respeitado.
- **Arquitetura de navegação correta.** Sidebar no desktop, bottom navigation com FAB
  central no celular, e a mesma tela servindo as duas — que é o pedido do §22 do prompt 02.
- **Ícones próprios em SVG sprite**, uma só linguagem, sem biblioteca externa.
- **Zero erro de console** em 240 combinações medidas (12 larguras × 10 telas × 2 temas).
- **UX writing no tom certo:** "Seu dia está livre", "Está tudo organizado por aqui".

E o que ele não é: **nada é salvo, nada é calculado e nada é real.**

---

## 3. Defeitos confirmados por prova

Cada linha abaixo foi reproduzida num Chromium real
(`tmp_provar_defeitos.mjs`, 390×844). Nenhuma é suposição.

| # | Defeito | Prova |
|---|---|---|
| D1 | **Nada é salvo.** Recarregar a página apaga tudo o que foi criado | criou tarefa → `antes=true` · recarregou → `depois=false` |
| D2 | **A escolha de tema não sobrevive ao reload** | `dark` → recarregou → `light` |
| D3 | **O Assistente ignora o que você escreve.** Devolve resposta fixa | entrada `"xyzzy plugh nada a ver com nada"` → "Encontrei 3 atividades: Estudar, Projeto, Academia" |
| D4 | **O "Progresso do dia" não vem das tarefas.** É a constante `72` com ±8 por clique | mostra **72%** com **2 de 6** concluídas (real: 33%) |
| D5 | **Concluir uma tarefa re-sorteia a saudação do topo** — `greeting()` é sorteada dentro do render | "Bom dia, Alex! Tudo pronto para começar?" muda sozinha ao marcar uma tarefa |
| D6 | **Conflito só pega horário idêntico.** Não existe duração, então não existe sobreposição | `08:00` → conflito · `08:30`, no meio da aula das 08:00 → **sem conflito** |
| D7 | **Qualquer dia do calendário que não seja hoje mostra um vazio fixo** | `selectDay(1)` → "Esse dia ainda está livre", sempre |
| D8 | **Nenhum dia da grade do mês é clicável** | 0 elementos clicáveis em `#monthGrid` (são `<span>`) |
| D9 | **Projeto sem tarefas mostra `NaN%`** | divisão por zero em `renderProjetos` |
| D10 | **O Perfil mostra números fixos e a pessoa errada** | "124 tarefas concluídas · 8 projetos" e o nome **Alex / Desenvolvedor** |

### Alvos de toque abaixo do mínimo (medido em ≤480px)

O §7 do prompt 02, o §22 do 03 e o §33 do PDF de design exigem área de toque adequada.
O mínimo praticado é 44×44px (WCAG 2.5.5 / iOS HIG). O que está fora:

| Controle | Tamanho | Onde dói |
|---|---|---|
| `.chk` — **marcar tarefa como concluída** | **21×21px** | é o controle mais usado do aplicativo inteiro |
| `.link-btn` "Ver todas" | 60×**16**px | dashboard |
| `.tl-title` — item da linha do tempo | 94×**18**px | Meu Dia e Calendário |
| `.pt-row` — tarefa dentro do projeto | 246×**29**px | Projetos |
| `.theme-opt` | 30×30px | topo e Perfil |
| `.avatar-btn` | 36×36px | topo |
| `.icon-btn` (notificações) | 38×38px | topo |
| `.tab`, `.chip-toggle`, `.chip`, `.btn` | 34–39px de altura | abas, formulários |

**Sem overflow horizontal de página** em nenhuma das 240 combinações: o documento fica em
`+0px` em todas. As faixas que se estendem além da borda (`.tabs`, `.week-strip`) têm
`overflow-x: auto` — é rolagem de propósito, não layout quebrado. Fica só a observação de
que a faixa da semana exige rolagem em telas de 320 a 414px, que é a largura da maioria
dos celulares.

---

## 4. O que o produto pede e o protótipo nem começou

Confrontando o pedido escrito com o que existe:

| Pedido | Estado |
|---|---|
| **Importância** ("quanto isso importa?") | não existe |
| **Gravidade** ("o que acontece se eu não fizer?") | não existe |
| **Prioridade sugerida pelo sistema** a partir das duas + prazo + duração | não existe — há um único campo manual de prioridade |
| **Duração** da atividade e "essa tarefa cabe aqui?" | não existe |
| **Motor de notificações** (§20 do prompt 04 — 15 subseções) | não existe. Há 4 notificações fixas escritas à mão |
| Lembretes que **disparam** | não existem |
| Horário de silêncio | não existe |
| **Organizar meu dia** com prévia e confirmação | não existe |
| **Quanto tempo tenho?** (15/30/60/120 min) | não existe |
| Recorrência | não existe |
| Dependências entre tarefas | não existem |
| Notas, anexos, tags, categorias | não existem |
| Busca global | não existe |
| Estatísticas / Histórico / Revisão semanal | não existem |
| Datas importantes e aniversário | não existem |
| Onboarding | não existe |
| Inbox → virar tarefa | não existe (a Inbox só adiciona e remove texto) |
| Editar ou excluir uma tarefa | não existe |
| Estados de loading, erro e recuperação | não existem |
| Persistência, offline, migração | não existem |

Contagem honesta: das 59 etapas do prompt mestre, o protótipo encosta em **9**, e nenhuma
delas por inteiro.

---

## 5. Segurança e privacidade — o que a auditoria achou

Aplicando o `01_SEGURANCA_CODIGO_CLAUDE.md` ao que existe:

**Nada crítico, porque não há praticamente nada.** Sem backend, sem autenticação, sem
API, sem token, sem `.env`, sem dependência de terceiro em código. A superfície de ataque
de um arquivo HTML sem rede é quase nula.

Três pontos reais mesmo assim:

1. **Três chamadas externas a `fonts.googleapis.com` e `fonts.gstatic.com`.** Toda abertura
   do app avisa a Google. Num aplicativo pessoal de saúde/estudo isso é vazamento de
   padrão de uso sem contrapartida — e sem rede a tipografia cai para a fonte do sistema.
   **Decisão: as fontes passam a ser locais.**
2. **18 usos de `innerHTML` com template string.** Hoje não há injeção explorável — o
   `escapeHTML()` está aplicado nos pontos que recebem texto da pessoa e os `id` são
   numéricos. Mas é uma arquitetura em que *a próxima linha escrita com pressa* vira XSS
   armazenado. O §4 do prompt 01 pede exatamente que se evite `innerHTML` sem necessidade.
3. **Colisão de identificador.** `id: Date.now()` em `addTaskFinal` e `addInboxItem`: dois
   itens criados no mesmo milissegundo recebem o mesmo id, e aí concluir um marca o outro.

Sobre privacidade, o que o produto vai guardar é pesado: rotina, estudos, compromissos,
data de nascimento. O §14 do prompt 01 e o §47 do PDF mandam guardar só o necessário.
**Isso empurra a decisão de arquitetura para dados locais no aparelho, sem servidor** —
ver [ADR-002](decisoes/ADR-002-dados-locais-sem-servidor.md).

---

## 6. As três contradições entre as fontes, e como ficam resolvidas

O material foi escrito em momentos diferentes e diverge em três pontos. Deixar a
divergência em aberto produziria um produto incoerente, então cada uma fica decidida aqui.

**Ordem de autoridade adotada:** arquivos `.md` numerados (mais recentes e mais
específicos) → PDFs (prompt mestre original) → PNGs (referência visual, que os próprios
prompts mandam **não copiar literalmente**).

### 6.1 Quem usa o aplicativo

O PDF mestre e o PNG antigo dizem "Alex". Os sete `.md` e o PNG novo dizem
**Marina Alves, Estudante MD** — e o protótipo ficou com "Alex / Desenvolvedor",
inclusive no Perfil.

→ **É Marina.** "Alex" era o exemplo genérico do prompt original. E o nome não fica
escrito no código: vem do perfil, que a pessoa preenche no onboarding — o §25 do PDF pede
justamente que o nome cadastrado seja o usado na interface.

### 6.2 Emojis

O §12 do PDF de design manda usar emoji como personalidade (🎯 Prioridades, 📅 Agenda).
O §10 do `03_DESIGN_COHERENCIA` proíbe emoji em menu, cards, títulos, botões, calendário,
navegação, filtros e formulários — liberando só em conquistas, aniversário e comemorações.

→ **Vale o `.md`, que é a instrução mais recente e mais específica.** O emoji sai da
estrutura e fica onde tem função emocional. Na prática o protótipo hoje viola isso em
todos os títulos de tela e de card ("🎯 Prioridades de hoje", "☀️ Meu Dia", "📥 Inbox").
Isso também resolve um problema técnico: emoji não é ícone — muda de desenho por sistema
operacional, não herda cor do tema e não escala com a tipografia.

### 6.3 Gamificação com XP e nível

O PNG mostra "Nível 12 · 2.450 XP · +200 XP" por conquista. O §17 do PDF de design diz
"não transformar a aplicação em um jogo", o §44 fala em gamificação **sem pressão**, e o
§24 do prompt 04 diz que o progresso deve ser informativo e não virar pressão.

→ **Conquistas sim, placar de XP não.** Nível e pontuação criam exatamente a métrica que
faz a pessoa se sentir devendo quando a semana foi ruim — e uma estudante de medicina vai
ter semanas ruins. As conquistas ficam com ícone, nome, descrição, estado e data, como
manda o §18 do PDF.

### 6.4 Cor principal

Os dois PNGs são roxos; o protótipo é verde. O §1 do `03` diz que a imagem é **referência,
não modelo a copiar**, e pede identidade própria; o §3 pede "Modern Editorial +
Productivity".

→ **Fica o verde do protótipo**, que já está resolvido nos dois temas, é mais editorial e
menos "template de app roxo", e é o único dos três que alguém já viu rodando. A referência
roxa continua valendo para composição, hierarquia e densidade.

---

## 7. Conclusão

Não há o que consertar no protótipo: os dez defeitos não são bugs, são a ausência de um
produto por baixo do desenho. Corrigir D4 (progresso) exige um cálculo que exige dados
reais, que exigem persistência, que exige modelo de dados — ou seja, o conserto de
qualquer um deles é o próprio produto.

**O que se aproveita:** a direção visual, os tokens, o mapa de navegação, os ícones e o tom
dos textos. Tudo isso migra.

**O que se constrói:** o domínio (importância, gravidade, prioridade, duração, conflito,
recorrência), a persistência, o motor de notificações e as telas que hoje não existem.

Próximo documento: [01-ARQUITETURA.md](01-ARQUITETURA.md).
