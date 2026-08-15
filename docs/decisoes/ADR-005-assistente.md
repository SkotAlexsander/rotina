# ADR-005 — O assistente lê padrões, não é um modelo de linguagem. E diz isso.

- **Data:** 14/08/2026
- **Situação:** aceita

## Decisão

O assistente é um **interpretador determinístico de português**, escrito neste projeto,
rodando no aparelho. Ele lê frases como *"amanhã estudar às 19h"* e devolve um rascunho
de tarefa para a Marina confirmar. **Nada é enviado para lugar nenhum, e o app não chama
o assistente de "IA".**

## O problema

O material pede um "Assistente com IA" (§31 do PDF mestre) e dá os exemplos do §32:

```
"Amanhã estudar às 19h."
"Toda segunda tenho aula às 8."
"Me lembre de entregar o trabalho quinta."
"Tenho reunião amanhã às 14."
```

E pede que o resultado seja: título, data, horário, duração, recorrência, prioridade e
categoria — com uma etapa de confirmação, e **nunca** modificando a agenda sozinho.

Só que o [ADR-002](ADR-002-dados-locais-sem-servidor.md) decidiu que os dados não saem do
aparelho. As duas coisas se chocam, e o choque é real.

## Alternativas

### A) Chamar um modelo de linguagem por API

A favor: entende frase que nenhum padrão pega, e é o que a palavra "IA" sugere.

Contra, e é decisivo: **a frase que ela digita é o dado mais sensível do aplicativo.**
"Consulta com a Dra. X quinta às 15h", "prova de Farmacologia", "ligar para a psicóloga" —
mandar isso para um servidor de terceiro é exatamente o que o ADR-002 recusou, e o §14 do
prompt 01 proíbe coleta desnecessária. Some a isso: exige chave de API (que num app de
front-end **não tem onde ficar em segurança**), exige internet, custa por uso, e falha
quando ela está no metrô a caminho da faculdade — que é justamente quando alguém anota
compromisso.

### B) Modelo de linguagem rodando no navegador

Contra: os pequenos o bastante para caber são grandes demais para baixar (centenas de
megabytes), e ruins demais em português para valer a espera. Um modelo que erra a data em
uma frase de cada cinco é pior que não ter assistente: ela para de confiar e passa a
conferir tudo, o que custa mais tempo que digitar.

### C) Interpretador determinístico de padrões ← **escolhida**

A favor:

- **Resolve os quatro exemplos do §32 e a maior parte do que se escreve na prática.**
  Data ("amanhã", "quinta", "dia 20", "20/08"), horário ("às 19h", "19h30", "de manhã"),
  duração ("por 2 horas"), repetição ("toda segunda", "segunda, quarta e sexta").
- **É testável.** Cada frase vira caso de teste, e o comportamento não muda sozinho na
  próxima versão do modelo de alguém.
- **Funciona offline, é instantâneo e não custa nada.**
- **Nada sai do aparelho** — o ADR-002 continua de pé.
- **Erra de forma previsível.** Quando não entende, devolve a frase inteira como título e
  **diz o que não entendeu** — em vez de inventar uma data com cara de certeza.

Contra, e assumido: não entende frase torta, ironia, nem construção que não esteja nos
padrões. Mitigação: a tela de confirmação mostra **exatamente** o que foi entendido, campo
por campo, e tudo é editável antes de virar tarefa.

## A regra de honestidade

O protótipo tinha uma tela de "Assistente" que respondia *"Entendi. Encontrei 3
atividades"* — **para qualquer entrada**, inclusive `"xyzzy plugh nada a ver com nada"`.
Era o defeito D3 da auditoria, e é o pior tipo de defeito: não quebra, mente.

Daí três regras que valem para esta tela:

1. **Nunca afirmar que entendeu o que não entendeu.** O que não foi reconhecido aparece
   como "não identifiquei a data", não como um palpite silencioso.
2. **Nunca aplicar sem confirmação** (§31 do PDF, §43 do prompt 04).
3. **Não chamar de "IA".** A tela se chama *Entender o que você escreveu*, e explica em
   uma linha que lê padrões de data e horário no seu aparelho. Chamar de inteligência
   artificial o que é uma tabela de expressões regulares seria vender o que não é —
   e a LEI ZERO deste repositório existe justamente contra isso.

## Consequências

- `nucleo/interpretar.ts` é puro e testado, como o resto do núcleo.
- A porta fica aberta: se um dia houver um modelo local que valha a pena
  (ver `10-projetos/agente-ia-local/` no repositório-mãe), ele entra **atrás da mesma
  interface** — recebe texto, devolve rascunho — sem mexer na tela nem na confirmação.
- O que o interpretador não pega, a Marina corrige em dois toques. O que um modelo
  remoto pegaria a mais não compensa mandar a rotina dela para fora do aparelho.
