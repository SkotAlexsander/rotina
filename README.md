# Central Pessoal Inteligente

**Agenda, tarefas, projetos e lembretes num aplicativo só — que funciona sem internet,
sem conta, sem servidor, e cujos dados nunca saem do aparelho.**

Feito para uma estudante de medicina brasileira, em português, para celular.
Aplicativo Android instalável e aplicativo web, do mesmo código.

[![baixar o APK](https://img.shields.io/badge/baixar-APK%20assinado-2F6B5C?style=for-the-badge)](../../releases/latest)

<p align="center">
  <img src="docs/imagens/01-hoje-escuro.png" width="240" alt="Tela Hoje, tema escuro">
  <img src="docs/imagens/03-agenda.png" width="240" alt="Agenda do dia e do mês">
  <img src="docs/imagens/04-escrever-solto.png" width="240" alt="Escrever solto: a frase vira rascunho">
</p>

---

## O que ele faz

| | |
|---|---|
| **Hoje** | o dia dela em uma tela: progresso real, o que passou do prazo, o que vem agora, e *"quanto tempo você tem?"* — que responde com o que cabe |
| **Tarefas** | prioridade calculada (importância × gravidade × prazo × duração) que **explica o motivo em português**, lembretes, notas presas, dependências, adiar sem culpa |
| **Agenda** | semana, dia e mês, conflito de horário por sobreposição real, tempo livre, e *"organizar meu dia"* com prévia antes de mexer em nada |
| **Escrever solto** | *"amanhã revisar Farmacologia às 19h"* vira rascunho — e a tela mostra o que **não** entendeu, e não cria nada sem confirmação |
| **Modo Foco** | cronômetro que lê o relógio em vez de contar, alarme com 5 sons à escolha, e nada se perde ao trocar de aba |
| **Progresso, Conquistas, Histórico** | 22 conquistas, sem XP e sem nível; média só sobre dia com registro; 400 dias de histórico e nem um a mais |

<p align="center">
  <img src="docs/imagens/02-tarefas.png" width="200" alt="Lista de tarefas com filtros">
  <img src="docs/imagens/05-modo-foco.png" width="200" alt="Modo Foco">
  <img src="docs/imagens/06-progresso.png" width="200" alt="Progresso da semana">
  <img src="docs/imagens/09-notas.png" width="200" alt="Notas">
</p>

---

## As três coisas que este projeto trata como não-negociáveis

### 1. Nada se perde quando o celular desliga

Recarregar a página não prova nada sobre um aparelho **desligado** — o processo do
navegador, a aba e a memória continuam vivos. Por isso existe uma bancada que **fecha o
navegador inteiro e o abre de novo sobre o mesmo disco**:

```bash
npm run reinicio
```

Ela verifica que a tarefa pendente volta, que a concluída volta **concluída**, que a nota,
o histórico, as conquistas e o tema voltam, que a apresentação inicial **não** volta — e a
mais difícil: **o lembrete das 09:00 que venceu com o aparelho desligado a noite inteira
está esperando às 10:00**, quando ela liga.

Isso funciona porque **não existe temporizador de lembrete**. O motor recalcula, a cada
tique, o que já venceu segundo o que está gravado. Quem agenda com `setTimeout` perde o
alarme no desligamento e ele nunca mais toca.

### 2. O lembrete toca com o aplicativo fechado — e isso foi medido, não prometido

Durante boa parte do projeto a documentação dizia que o aviso com o app fechado *"só o APK
resolve"*. **Está certo e é incompleto**, e a diferença quase passou:

> Dentro de um APK, o app continua sendo uma **WebView**. Quando a pessoa fecha o
> aplicativo, o processo morre e o service worker morre junto. O WebView do Android não
> acorda service worker em segundo plano. Um APK feito só empacotando o site teria
> **exatamente o mesmo alcance do navegador** — com o agravante de agora *parecer* que
> resolveu.

O que resolve é registrar o aviso no **AlarmManager do Android**: o alarme mora no sistema
operacional, não no aplicativo, e o próprio sistema o reagenda depois de um reinício.

Está em duas metades, e a divisão é a do projeto inteiro:
[`nucleo/agendamentoNativo.ts`](app/src/nucleo/agendamentoNativo.ts) decide **quais**
alarmes deveriam existir (puro, sem plugin, 15 testes) e
[`servicos/agendadorNativo.ts`](app/src/servicos/agendadorNativo.ts) conversa com o
Android.

Três detalhes que só aparecem olhando o alarme do sistema de perto:

- **o horário de silêncio é aplicado ao AGENDAR**, porque o alarme do sistema não reavalia
  nada — tocaria às 3 da manhã e acordaria a pessoa;
- **cada sincronização cancela o que não vale mais**, senão adiar uma prova três vezes
  deixaria três alarmes tocando em dias diferentes;
- **`USE_EXACT_ALARM`**, porque do Android 14 em diante a outra permissão nasce negada e o
  lembrete das 07:00 chegaria "em algum momento da manhã".

E foi verificado **dentro de um Android**, não deduzido:

```bash
npm run aparelho
```

<p align="center">
  <img src="docs/imagens/12-no-android.png" width="230" alt="O aplicativo rodando num Android">
</p>

A bancada instala o APK assinado, abre o aplicativo, confere na **árvore de interface**
que o que está na tela é o produto (e não uma caixa do sistema), cria uma tarefa com
lembrete, confirma o alarme no `dumpsys alarm` — e então **mata o aplicativo à força** e
confirma que o alarme continua registrado. É essa última linha que sustenta a promessa.

### 3. Os dados são dela, e isso é garantido pelo sistema — não pelo nosso código

- **O aplicativo não pede permissão de INTERNET.** Ela não está declarada no manifesto. O
  Android não deixaria o app acessar a rede nem se o código tentasse. Tipografia, ícones e
  sons vêm dentro do arquivo; os 5 sons do alarme são **sintetizados** com Web Audio, e não
  tocados de arquivo.
- **Sem cópia automática no Google Drive** (`allowBackup="false"`). O padrão do Android
  mandaria a agenda, as notas e o histórico dela para a nuvem sem ninguém pedir. Quem faz
  cópia é ela, no Perfil, num arquivo JSON que ela vê.
- **Sem conta e sem servidor.** Tudo em IndexedDB, atrás de uma porta `Repositorio`.

---

## Como é feito por dentro

```
src/nucleo/       o domínio PURO — sem DOM, sem I/O, sem relógio.
                  toda função recebe `agora: Date` como argumento; é isso que
                  torna data, prioridade e notificação testáveis de verdade
src/dados/        porta Repositorio · IndexedDB · repositório em memória ·
                  migrações versionadas · exportar/importar/apagar
src/servicos/     relógio, som, foto, notificação, alarme do Android
src/telas/        15 telas
src/ui/           componentes e tokens
qa/               as bancadas: navegador, banco real, desligamento, aparelho
```

**Vite 7 · React 19 · TypeScript estrito.** Em produção o pacote inteiro é `react` +
`react-dom` — nenhuma outra dependência, `npm audit` limpo. 378 KB, 115 KB comprimido.

Três decisões que valem ser conhecidas antes de ler o código:

- **data civil é texto `AAAA-MM-DD`**, e `new Date('2026-08-15')` é **proibido** no projeto
  (interpreta como UTC e volta um dia em quase todo fuso do Brasil). Só
  `new Date(ano, mes-1, dia)`;
- **o assistente não é IA, e a tela não diz que é.** É um interpretador determinístico de
  padrões de português rodando no aparelho ([ADR-005](docs/decisoes/ADR-005-assistente.md));
  a tela se chama "Escrever solto";
- **conquistas sim, XP e nível não.**

Toda decisão dessas está escrita, com a alternativa que foi descartada e o motivo, em
[`docs/decisoes/`](docs/decisoes/).

---

## Verificação

```bash
npm run verificar   # tipos + 408 testes + banco real + navegador + desligamento
npm run aparelho    # as 11 verificações contra um Android ligado
```

| | |
|---|---|
| Testes do núcleo (Vitest, sem navegador) | **408** |
| Percurso de uso em Chromium real | **64** |
| Contrato do repositório no **IndexedDB de verdade** | **16** |
| Desligar e ligar o aparelho | **13** |
| **Rodando dentro de um Android** | **11** |
| Responsividade: 12 larguras × 2 temas × 15 telas | **360** combinações, zero rolagem horizontal |
| Alvos de toque | nenhum abaixo de 44×44px |
| Contraste de texto | WCAG AA nos dois temas |

Há **uma exceção declarada**, e ela é impressa toda vez que a bancada roda: a célula da
grade do mês usa o mínimo de **24px** de largura (WCAG 2.2 AA) em vez de 44, porque sete
colunas de 44px precisam de 308px e um aparelho de 320px não tem. A altura segue em 44.

> O ponto de partida foi um protótipo HTML que **parecia** pronto: recarregar apagava tudo,
> o progresso era fixo em 72% com 2 de 6 tarefas feitas, o assistente respondia igual a
> qualquer entrada, e nenhum dia do calendário era clicável. Os **10 defeitos foram
> reproduzidos num Chromium real antes de qualquer linha ser escrita** — não deduzidos da
> leitura do código. Estão em [`docs/00-AUDITORIA.md`](docs/00-AUDITORIA.md).
>
> E a bancada já se enganou sozinha três vezes. A mais recente: a prova de "a tela não
> está em branco" contava **cores distintas** no screenshot e passou com folga numa tela
> onde só havia uma caixa de erro do emulador por cima do aplicativo. Quando um medidor e
> um achado discordam, **desconfie do medidor primeiro**.

---

## Rodar

```bash
cd app
npm install
npm run dev          # http://localhost:5183
```

Precisa de Node 20+.

### Montar o APK

O projeto Android é **gerado**, não versionado — o que está no repositório são as decisões
que o geram, para que um `npx cap add android` não as apague em silêncio:

```bash
cd app
npx cap add android          # cria android/ com os padrões do Capacitor
npm run android:ajustar      # tira INTERNET e a cópia na nuvem, põe o alarme exato
npm run icones:android       # ícones e tela de abertura a partir do mesmo SVG do app web
npm run apk                  # o APK assinado
```

A assinatura vem de **fora do repositório**, por variável de ambiente — chave e senha nunca
entram no controle de versão:

```
CP_KEYSTORE=/caminho/da/chave.jks
CP_SENHA=a-senha
```

Sem elas, o build **avisa e sai sem assinatura**, em vez de falhar de um jeito confuso.

O Gradle 8 precisa de **JDK 21**; o JDK que vem no Android Studio é o 25 e é recusado com
*"Unsupported class file major version 69"*.

---

## Estado

O produto está inteiro e sem defeito conhecido. Falta **anexos** (arquivo preso a uma
tarefa) — o item mais caro do material original e o de menor uso num app de rotina, porque
guardar arquivo compete pela mesma cota onde moram todos os dados dela.

E falta a única coisa que bancada nenhuma faz: **usar por uma semana no celular de
verdade**. O emulador prova que o aplicativo funciona; não prova que ele serve.

O estado completo, com o que está provado e com o que não está, fica em
[`ESTADO.md`](ESTADO.md) — é o primeiro arquivo a ler.

---

*As imagens mostram uma persona de demonstração. O aplicativo não vem com dado nenhum:
abre vazio e é preenchido por quem usa.*
