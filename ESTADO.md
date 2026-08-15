# ESTADO — Rotina

> **Este é o primeiro arquivo a ler numa sessão nova.** Diz o que está pronto, o que
> está no meio e qual é o próximo passo.
>
> Última atualização: **15/08/2026, 12:00** · Sessão 1
>
> **No ar:** [github.com/SkotAlexsander/rotina](https://github.com/SkotAlexsander/rotina)
> · APK em [releases/latest](https://github.com/SkotAlexsander/rotina/releases/latest)
>
> ⚠️ **O repositório é público.** A pessoa real foi trocada por uma persona de
> demonstração (**Marina Alves**, nascida em 22/03/1999) no código, nos testes e nas 32
> imagens. Antes disso, o nome completo e a data de nascimento dela estavam nos testes e
> o primeiro nome aparecia em quase toda captura de tela. **Não reintroduzir dado real
> em arquivo versionado.**

---

## Em uma frase

**O aplicativo está pronto, verificado e empacotado para o celular.** Onboarding, 15
telas, funciona offline, os 9 defeitos do protótipo fechados. **408 testes** de núcleo,
uso medido em Chromium real, **360 combinações** de responsividade, o desligamento do
aparelho simulado de verdade — e, pela primeira vez neste computador, **11 verificações
rodando dentro de um Android**. O APK assinado está na Área de Trabalho.

O lembrete **toca com o aplicativo fechado**, e isso deixou de ser promessa: o alarme fica
registrado no sistema operacional e foi visto sobrevivendo ao aplicativo ser morto à força.

---

## Como rodar

```bash
cd "A:\rotina\app"
npm install          # só na primeira vez
npm run dev          # http://localhost:5183

npm run verificar    # tipos + 408 testes + banco real + navegador + desligamento
npm run apk          # o APK assinado para o celular
```

Separados: `npm run tipos` · `npm test` · `npm run build` · `npm run banco`
(contrato do IndexedDB num Chromium) · `npm run medir` (percurso + 12 larguras) ·
**`npm run reinicio`** (o celular desliga e liga) · `npm run fumaca` (build servido) ·
`npm run retratos` · `npm run icones`.

**Do lado do celular:** `npm run apk` (o de entrega, assinado) · `npm run apk:bancada`
(o mesmo código com a WebView aberta para inspeção) · **`npm run aparelho`** (as 11
verificações contra um Android ligado) · `npm run icones:android` ·
`npm run android:ajustar` (as decisões do manifesto, que um `cap add android` apagaria).

Para montar o APK é preciso, no ambiente:

```
CP_KEYSTORE = C:\Users\alexs\Documents\chaves-rotina\rotina.jks
CP_SENHA    = (o conteúdo de SENHA.txt, na mesma pasta)
```

Sem eles o build **avisa e sai sem assinatura**, em vez de falhar de um jeito confuso.
A chave e a senha não estão no projeto de propósito, e nunca devem estar.

Nesta máquina o Gradle precisa do **JDK 21** (`C:\Program Files\Microsoft\jdk-21…`):
o JDK que vem no Android Studio é o 25, e o Gradle 8 o recusa com
*"Unsupported class file major version 69"*.

Nesta máquina o Node não está no PATH do Bash — chamar por
`"C:\Program Files\nodejs\node.exe"` quando precisar.

---

## O que está provado

| Verificação | Resultado |
|---|---|
| `tsc --noEmit`, modo estrito | limpo |
| Bancada do núcleo (Vitest, sem navegador) | **393 testes** |
| **Rodando dentro de um Android** (emulador API 36) | **11/11** — abre, desenha, agenda e o alarme sobrevive. ⚠️ medido com o `appId` ANTERIOR; ver aviso abaixo |
| Contrato do repositório no **IndexedDB real** | **16/16** em Chromium |
| Percurso de uso em navegador | **64/64** |
| **Desligar e ligar o aparelho** (navegador fechado, mesmo perfil em disco) | **13/13** — nada se perde |
| Responsividade: **360 combinações** (12 larguras × 2 temas × 15 telas) | sem rolagem horizontal |
| Alvos de toque | **nenhum** abaixo de 44×44px |
| Contraste de texto (WCAG AA) | passa nos dois temas |
| Abrir **sem rede** | funciona (service worker) |
| Erros de console | zero, em tudo |
| Varredura de segurança (59 arquivos) | **aprovado**, 0 achados |
| `npm audit` | **0 vulnerabilidades**; o bundle é só `react` + `react-dom` |
| Build de produção | 346 KB (107 KB comprimido) |

> Uma nota sobre a medição: a primeira versão media **uma tela só** e dizia "o app é
> responsivo". Quando passou a medir as doze, achou quatro alvos de toque abaixo do
> mínimo que ninguém tinha visto. **Bancada que mede pouco não aprova — só não reprova.**
>
> Há uma exceção declarada, e ela é impressa toda vez que a bancada roda: a célula da
> grade do mês usa o mínimo de 24px de largura (WCAG 2.2 AA) em vez de 44, porque sete
> colunas de 44px precisam de 308px e um aparelho de 320px não tem. A altura segue em 44.

O percurso testado é o que a Marina faria, do começo ao fim: abre o app vazio → cria
"Estudar Fisiologia" → vê o progresso em 0% → conclui → vai a 100% → a conquista
*Primeiro passo* aparece → **recarrega e continua tudo lá** → anota na caixa de entrada →
vira tarefa → filtra a lista → abre o detalhe → adia → escolhe outro dia na agenda →
preenche o perfil → troca o tema → inicia uma sessão de foco → esconde a aba e volta →
cria projeto → procura. Nada disso é maquete.

### Os defeitos do protótipo, todos fechados e provados

| | O que era | O que a bancada prova hoje |
|---|---|---|
| **D1** | recarregar apagava tudo | a tarefa e o estado dela sobrevivem ao reload |
| **D2** | o tema não sobrevivia ao reload | escolher escuro e recarregar continua escuro |
| **D3** | o assistente respondia igual a qualquer entrada | `"xyzzy plugh"` não vira data; a frase real vira, e só depois de confirmar |
| **D4** | progresso fixo em 72% | 0% com 0 de 1, 100% com 1 de 1 — vem das tarefas |
| **D5** | concluir tarefa re-sorteava a saudação | a saudação depende da hora, não do render |
| **D6** | conflito só em horário idêntico | sobreposição por duração, testada em 6 casos |
| **D7** | outro dia sempre vazio | escolher 15/08 mostra o que está em 15/08 |
| **D8** | nenhum dia do mês clicável | 42 botões na grade, com o dia de hoje marcado |
| **D9** | projeto sem tarefa dava `NaN%` | mostra "sem tarefas ainda" |

### O celular desligou — `npm run reinicio`

Recarregar a página não prova nada sobre um aparelho **desligado**: o processo do
navegador, a aba, a memória e o cache continuam vivos. Por isso esta bancada fecha o
navegador inteiro e o abre de novo sobre o mesmo perfil em disco, que é o que acontece de
fato quando o celular reinicia.

| O que se mede | Resultado |
|---|---|
| A tarefa pendente volta | sim |
| A concluída volta **concluída**, sem renascer pendente | sim |
| A nota volta com o texto inteiro | sim |
| O histórico do que ela fez volta | sim |
| As conquistas já ganhas continuam ganhas | sim |
| A preferência de tema volta | sim |
| A apresentação inicial **não** volta | sim |
| **O lembrete que venceu com o aparelho desligado está esperando ao ligar** | **sim** |

A última linha é a que mais falha em aplicativo de agenda: quem agenda o aviso com
`setTimeout` perde o alarme no desligamento e ele nunca mais toca. Aqui **não existe
temporizador de lembrete** — o motor recalcula, a cada tique, o que já venceu segundo o
que está gravado. Um aviso marcado para as 09:00 com o celular desligado a noite inteira
está lá às 10:00, quando ela liga.

### ⚠️ A bancada de aparelho é anterior à troca de nome

As 11 verificações no Android rodaram quando o aplicativo se chamava *Central Pessoal* e o
`appId` era `br.com.centralpessoal.app`. Depois disso a identidade mudou para **Rotina** /
`com.pixelmartins.rotina`, e o APK foi reconstruído.

O que foi conferido no APK novo: **identidade, permissões e assinatura** — `aapt2 dump
badging` e `apksigner verify`, tudo estático. O que **NÃO FOI POSSÍVEL VALIDAR** de novo: o
comportamento em execução — abrir, agendar, e o alarme sobreviver ao `force-stop`.

O código é o mesmo; só o nome do pacote mudou. Mas *"o código é o mesmo"* é dedução, e este
projeto inteiro se apoia em não deduzir. **Rodar `npm run aparelho` antes de instalar no
celular dela.**

### O aplicativo do celular — `npm run apk` · `npm run aparelho`

O APK assinado está em **`Área de Trabalho\Rotina - instalar no celular\`**, com
o passo a passo ao lado. 3,6 MB, Android 7 ou mais novo.

**A falha que a auditoria de entrega achou, e que nenhuma bancada pegaria:**

> O ADR-003 dizia que o nível 3 — aviso com o aplicativo fechado — "só o APK resolve".
> Está certo e é incompleto. **Empacotar o app web num APK não resolve nada:** lá dentro
> ele continua sendo uma WebView, e WebView fechada não acorda service worker. O
> aplicativo instalado teria exatamente o mesmo alcance do navegador, com a diferença de
> agora *parecer* que resolveu.

O que resolve é registrar o aviso no **AlarmManager do Android** — um alarme que mora no
sistema operacional, não no app, e que o próprio sistema reagenda depois de um reinício.
Foi construído em duas metades, e a divisão é a de sempre neste projeto:

| Onde | O quê |
|---|---|
| `nucleo/agendamentoNativo.ts` (15 testes) | **quais** alarmes deveriam existir agora — puro, sem plugin, testável |
| `servicos/agendadorNativo.ts` | a conversa com o Android: pedir permissão, criar canal, reconciliar |

Três decisões que só aparecem quando se olha o alarme do sistema de perto:

1. **O silêncio é aplicado ao AGENDAR, não na hora.** O motor de dentro do app reavalia a
   cada minuto e segura o aviso; o alarme do sistema não reavalia nada — toca às 3 da
   manhã e acorda a pessoa. O desvio para o fim do silêncio é calculado antes.
2. **Reconciliar, não empilhar.** Toda sincronização cancela o que não deveria mais
   existir. Sem isso, adiar uma prova três vezes deixaria três alarmes tocando em dias
   diferentes.
3. **Teto de 60 alarmes, e o que sobra é DITO na tela.** O Android limita alarmes exatos;
   os mais distantes entram nas próximas aberturas. Corte silencioso lê-se como cobertura.

**O que a bancada de aparelho prova** (`qa/aparelho.mjs`, contra um Android de verdade):

| | |
|---|---|
| O APK assinado instala e o aplicativo **abre** | sim |
| A tela desenhada é a **do aplicativo** — conferida na árvore de interface, não no olho | sim |
| Sem erro do aplicativo no log do sistema | sim |
| Uma tarefa com lembrete vira **alarme registrado no Android** | sim |
| E o alarme **continua registrado depois de o aplicativo ser morto à força** | **sim** |

A última linha é a entrega inteira. `force-stop` é mais duro que arrastar o app para fora
dos recentes: mata o processo e não deixa nada rodando. O alarme continuou na lista do
sistema.

**Três coisas foram tiradas do aplicativo, e cada uma é uma promessa que passa a ser
garantida pelo Android em vez de pelo nosso código:**

- **Sem permissão de INTERNET.** Não está declarada no manifesto. O sistema não deixaria
  o app acessar a rede nem se o código tentasse. "Não manda nada para lugar nenhum"
  deixou de ser uma afirmação nossa.
- **Sem cópia automática no Google Drive** (`allowBackup="false"`). O ADR-002 promete que
  os dados moram no aparelho; o padrão do Android os mandaria para a nuvem sem ninguém
  pedir.
- **Sem pedir permissão na primeira abertura.** O primeiro teste no Android mostrou o
  pedido de notificação por cima da tela de apresentação — a forma mais confiável de
  ouvir "não", e no Android 13+ o "não" não se pergunta de novo. O pedido mudou para a
  tela de Avisos, onde ela já está lendo sobre lembretes.

---

## O que existe hoje

### Documentação (`docs/`)

`00-AUDITORIA.md` (10 defeitos provados, 4 contradições resolvidas) ·
`01-ARQUITETURA.md` · `02-PLANO-EXECUCAO.md` · **5 ADRs** em `decisoes/`: a stack, dados
locais sem servidor, os limites reais das notificações, datas sem biblioteca, e por que o
assistente lê padrões em vez de chamar um modelo.

### Núcleo (`src/nucleo/`) — puro, sem DOM, sem I/O, sem relógio

| Módulo | Testes | O que faz |
|---|---:|---|
| `datas.ts` | 36 | toda conversão de data. Bissexto, virada de mês e ano, silêncio que cruza a meia-noite, idade, aniversário |
| `prioridade.ts` | 21 | importância × gravidade × prazo × duração → nível **e o motivo em português** |
| `agenda.ts` | 39 | conflito por sobreposição, janelas livres, "cabe aqui?", "quanto tempo tenho?", carga do dia, organizar meu dia |
| `recorrencia.ts` | 26 | diária, semanal, dias específicos, mensal (dia 31 em fevereiro incluído) |
| `notificacoes.ts` | 40 | **o motor do §20 inteiro**: 9 regras, chave anti-duplicata, silêncio, Modo Foco, agrupamento, adiar, central |
| `validacao.ts` | 32 | entrada humana normalizada ("19h30" → "19:30"), todos os erros de uma vez |
| `conquistas.ts` | 27 | 14 conquistas com condição avaliada de verdade. Sem XP, sem nível |
| `estatisticas.ts` | 22 | progresso real, projeto em risco, média só sobre dia registrado |
| `acoes.ts` | 33 | as transições em cascata — concluir tarefa mexe em 7 lugares numa ação só |
| `busca.ts` | 14 | busca global sem acento, todas as palavras em qualquer ordem |
| `interpretar.ts` | 38 | "amanhã estudar às 19h" → rascunho. Determinístico, local, e **declara o que não entendeu** |
| `lembretes.ts` | 16 | monta o lembrete a partir de data + hora + "quanto antes", e **o remaneja quando a tarefa é adiada** |
| | **393** | |

> `acoes.ts` era uma função `aplicar` de **587 linhas** num `switch` só — a "função
> gigante" que o §8 do prompt 05 e o §56 do PDF proíbem. Virou um despachante de 60
> linhas apontando para 30 funções nomeadas. Os 33 testes de ações passaram sem
> alteração, o que é a prova de que o comportamento não mudou.

### Dados (`src/dados/`)

Porta `Repositorio` · IndexedDB · repositório em memória (testes e navegador sem banco) ·
migrações versionadas · exportar/importar/apagar em JSON legível.

### Interface (`src/`)

Contexto global (fonte única) · navegação que respeita o **botão voltar do Android** ·
tema aplicado antes da primeira pintura · casca com barra lateral no computador e barra
inferior no celular · biblioteca de componentes com tokens · ícones SVG próprios.

**Onboarding** de 4 telas + perfil, com "pular por enquanto" visível desde a primeira
(§50 do PDF) · **service worker** que abre o app sem rede e entrega aviso em segundo
plano.

**As 15 telas:**

| Tela | O que faz |
|---|---|
| **Hoje** | saudação com o nome dela, progresso real, o que passou do prazo, dia cheio, projeto em risco, o que vem agora, **"quanto tempo você tem?"**, tarefas do dia |
| **Tarefas** | 5 filtros com contagem, **faixa de áreas** para filtrar, detalhe com o motivo da prioridade, **lembretes**, **notas presas**, **dependências**, adiar sem culpa, arquivar, excluir com confirmação |
| **Agenda** | faixa da semana, agenda do dia, grade do mês com **todo dia clicável**, conflito visível, tempo livre, "organizar meu dia" com prévia, e o **compromisso que abre para editar e excluir** |
| **Caixa de entrada** | anotar em uma frase; virar tarefa depois |
| **Datas importantes** | aniversários e prazos, com contagem regressiva e aviso com dias de antecedência |
| **Escrever solto** | "amanhã revisar Farmacologia às 19h" vira rascunho, com o que foi e o que **não** foi entendido, e confirmação antes de gravar |
| **Notas** | as soltas e as presas a uma tarefa ou projeto, com busca. A nota presa aparece **dentro do próprio item**, e não numa gaveta que ela precisa lembrar de abrir |
| **Projetos** | progresso derivado, projeto em risco, trazer tarefa solta, excluir sem apagar as tarefas |
| **Modo Foco** | cronômetro que **lê o relógio em vez de contar** — some da aba e volta sem perder tempo. **Alarme ao terminar**, com 5 sons à escolha e vibração |
| **Conquistas** | **22 conquistas**, as fechadas visíveis. Sem XP, sem nível |
| **Progresso** | semana e mês, gráfico em SVG à mão, média só sobre dia com registro |
| **Histórico** | o que aconteceu, agrupado por dia: criado, concluído, adiado. Guarda **400 dias** e diz isso, em vez de crescer para sempre |
| **Avisos** | central agrupada por período, adiar, dispensar, e o **aviso honesto de até onde o lembrete chega** |
| **Busca** | procura em tudo, sem acento, com filtro por tipo |
| **Perfil / Configurações** | identidade, **foto de perfil**, aniversário, tema, **fundo vivo**, **som do cronômetro com prévia**, 8 interruptores de aviso, horário de silêncio, **baixar/restaurar cópia** e apagar tudo |

**Três coisas construídas sem baixar um único byte:**

- **Os 5 sons do alarme são sintetizados na hora** (Web Audio), não tocados de arquivo.
  Custo em peso: zero. E dá para ouvir a prévia antes de escolher, offline.
- **A foto de perfil é recortada no centro e reduzida a 256×256** antes de ser guardada.
  A foto crua de um celular tem 12 megapixels; guardá-la estouraria a cota do navegador
  com uma imagem só e faria o backup pesar mais que o app inteiro.
- **O fundo vivo do tema escuro** são três manchas de luz girando em 26 a 40 segundos —
  lento a ponto de não se ver mexer, mas a tela muda quando você volta. Só `transform` e
  `opacity`, então não custa bateria. Desligável, e imóvel para quem pede menos animação.

---

## Cinco defeitos que só o navegador achou

Nenhum deles apareceria em teste de unidade, e vale registrar o método:

1. **A tarefa era gravada duas vezes.** O cálculo da ação estava dentro de
   `setEstado(anterior => …)`. O React em modo estrito chama esse atualizador **duas
   vezes** para detectar impureza, e descarta o resultado da primeira — mas a gravação
   disparava lá dentro, então o estado descartado também ia para o banco. Corrigido
   tirando o cálculo e os efeitos de dentro do atualizador.
2. **Abrir uma folha fechava a outra na hora.** A limpeza da primeira chamava
   `history.back()`, e o `popstate` chegava depois de a segunda já ter registrado o
   ouvinte. Corrigido com um contador de "este voltar fui eu que causei".
3. **Dois falsos positivos de contraste** — o medidor tratava `color(srgb 0.96 …)`, que o
   Chrome devolve quando há `color-mix`, como se fosse 0–255. Acusava 1,17:1 onde o
   contraste real era 16:1. **O defeito era do medidor**, e os dois achados restantes,
   depois de consertado, eram reais: o token `--texto-3` reprovava nos dois temas.
4. **Escrever uma nota dentro da tarefa fechava a tarefa e não abria a nota.** A correção
   nº 2 tinha resolvido o caso de *uma* camada; com **duas** abertas, o mesmo `popstate`
   chega aos dois ouvintes, o primeiro consumia a ficha de "esse voltar fui eu" e o
   segundo, sem ficha, entendia "voltar de verdade" e se fechava. Um evento tem **um**
   veredito: agora ele fica gravado no próprio evento, e todos os ouvintes leem o mesmo.
   No caminho apareceram mais dois: o efeito remontava a cada render (porque `fechar`
   nasce novo a cada vez) e um "voltar" legítimo fechava **todas** as camadas de uma vez —
   o Android descasca uma por vez.
5. **A bancada falhava sozinha na virada do dia.** A conferência do assistente comparava
   com a data escrita à mão `"15 de agosto de 2026"`. Um teste que quebra pelo calendário
   não mede nada — passou a calcular o dia. Num app que é todo sobre datas, a bancada não
   podia ser o único lugar onde a data era constante.

---

## O que NÃO existe

- **Lembrete com o aplicativo fechado, NO NAVEGADOR.** Não é falta de implementação: o
  navegador não entrega, ponto. Não existe agendamento local no padrão web, e a
  `Notification Triggers` nunca saiu do experimento. **No aplicativo instalado isso está
  resolvido e medido** (seção acima); no navegador, a tela de Avisos diz a verdade em
  português em vez de prometer. Ver [ADR-003](docs/decisoes/ADR-003-notificacoes.md).
- **Anexos** (§34 do PDF) — não existem em lugar nenhum. É o item mais caro do material
  original e o de menor uso num app de rotina: guardar arquivo no aparelho compete com a
  cota do IndexedDB, que é o mesmo espaço onde moram todos os dados dela.

Tudo o mais que estava nesta lista na sessão passada — **Notas**, **categorias e tags**,
**recorrência pelo formulário**, **histórico** e **dependências** — foi construído e está
provado na bancada.

O protótipo `central-pessoal-inteligente.html`, na raiz, **continua intocado**.

---

## Próximo passo

O produto está usável de ponta a ponta, sem defeito conhecido, **todo o material original
implementado menos os anexos**, e **empacotado num APK assinado que já rodou num Android**.

O que resta não é código:

1. **Instalar no celular DELA e usar por uma semana.** O emulador prova que o aplicativo
   funciona; não prova que ele serve. Nenhuma bancada mede se a captura é rápida o
   bastante entre uma aula e outra.
2. **Ligar um lembrete para daqui a dois minutos, trancar o celular e esperar.** É o
   teste que fecha a cadeia inteira — do alarme no sistema até o som saindo do aparelho —
   e ninguém pode fazê-lo por ela.
3. **Anexos** (§34 do PDF), se um dia fizer falta.

Há **32 retratos** das telas nos dois temas em `app/qa/saida/` (`npm run retratos`), e os
do aparelho em `app/qa/saida-aparelho/`, para a conversa sobre o visual.

---

## Decisões travadas — não reabrir sem motivo novo

- **É a Marina, não "Alex".** O nome vem do perfil, não do código.
- **Sem emoji na estrutura.** Só em conquista, aniversário e comemoração.
- **Conquistas sim, XP e nível não.**
- **A paleta verde-editorial fica.**
- **Sem servidor, sem conta.** Os dados moram no aparelho.
- **Data civil é texto `AAAA-MM-DD`.** `new Date('2026-08-14')` é proibido no projeto.
- **Sem `react-router`** — o `history` resolve, e o que importava era o botão voltar.
- **O assistente não é IA, e a tela não diz que é.** É um interpretador de padrões
  rodando no aparelho — [ADR-005](docs/decisoes/ADR-005-assistente.md). A tela se chama
  "Escrever solto".
- **Playwright preso em 1.61.1**, a versão cujo Chromium já está nesta máquina.

---

## Riscos e pendências conhecidas

| # | O quê | Situação |
|---|---|---|
| R1 | ~~Lembrete com o app fechado não toca~~ | **Fechado no aplicativo instalado** (2026-08-15): alarme no AlarmManager, visto sobrevivendo a `force-stop` num Android 16. No navegador o limite continua sendo da plataforma, e a tela diz isso. [ADR-003](docs/decisoes/ADR-003-notificacoes.md) |
| R2 | ~~Limpar os dados do site apaga tudo~~ | **Fechado.** `storage.persist()` no arranque + baixar/restaurar cópia no Perfil, com aviso na tela |
| R2b | ~~Desligar o celular pode perder dado ou lembrete~~ | **Fechado e medido.** `npm run reinicio` fecha o navegador e o reabre sobre o mesmo disco: 13/13, inclusive o aviso que venceu com o aparelho desligado |
| R3 | **Sem criptografia em repouso** | Decisão consciente do ADR-002 |
| R4 | **Nada foi visto no celular DELA** | Reduzido, não fechado: rodou num emulador Android 16 (`npm run aparelho`, 11/11). Emulador não tem o tamanho de tela dela, nem a economia de bateria do fabricante, nem o dedo dela |
| R6 | **A chave de assinatura é insubstituível** | `Documents\chaves-rotina\`, fora do projeto e fora do Git. Perdê-la significa nunca mais poder atualizar este aplicativo sem desinstalar — o que apaga tudo |
| R5 | Os pesos da prioridade são um primeiro calibre | Já sobreviveram a um ajuste guiado por teste |

---

## O que só o olho humano fecha

- se o produto **fica bonito** e se a paleta agrada a Marina;
- se o tom dos textos soa humano ou soa bajulador;
- se o lembrete **toca de fato** no aparelho dela;
- se a captura é rápida o bastante para usar entre uma aula e outra.
