# ADR-004 — Datas: texto `AAAA-MM-DD` no banco, sem biblioteca, e nunca `new Date('...')`

- **Data:** 14/08/2026
- **Situação:** aceita

## Decisão

Data civil é guardada como **texto `AAAA-MM-DD`**. Horário como **texto `HH:MM`**.
Duração em **minutos inteiros**. Carimbo de acontecimento (criado em, concluído em) como
**ISO 8601 completo com fuso**. Sem biblioteca de data. Um único módulo,
`nucleo/datas.ts`, concentra toda a conversão — e é testado.

## O problema, que o material já antecipa

O §5 do prompt 06 diz, literalmente: *"Evitar bugs causados por conversões de data."* O
§52 do PDF manda testar ano bissexto, data inválida, data futura e mudança de fuso.

A armadilha em JavaScript é específica e silenciosa:

```js
new Date('2026-08-14')      // meia-noite em UTC  → 13/08 às 21:00 em Brasília
new Date('2026-08-14T00:00') // meia-noite local   → 14/08, correto
```

Uma prova marcada para 14/08 vira 13/08 na tela de quem está a oeste de Greenwich. Não
gera erro, não aparece em teste feito em UTC, e some do "hoje" da pessoa.

Pior ainda é armazenar `Date.toISOString()` para data civil: o valor gravado depende do
fuso de quem gravou. "14 de agosto" não é um instante — é um dia do calendário. Guardar
como instante é o erro de modelagem que produz todo o resto.

## Regras que valem no projeto inteiro

1. **Data civil nunca vira `Date` para ser guardada.** `'2026-08-14'` entra e sai como
   texto. Comparação de datas é comparação de texto, e funciona porque o formato é
   ordenável (`'2026-08-14' < '2026-09-01'`).
2. **`new Date(texto)` é proibido no código do projeto.** Quando precisar de um objeto
   `Date` — para saber o dia da semana, somar dias, montar a grade do mês — usa-se o
   construtor por partes: `new Date(ano, mes - 1, dia)`, que é sempre local.
3. **O "hoje" nunca é lido de dentro de uma função de regra.** Toda função do núcleo
   recebe o instante como argumento. É isso que permite testar "o que acontece na
   virada da meia-noite", "no 29 de fevereiro" e "no aniversário" sem mexer no relógio
   da máquina.
4. **Formatação para a tela é só `Intl.DateTimeFormat('pt-BR')`.** Já vem no navegador,
   acerta plural, mês por extenso e dia da semana, e não custa bundle.
5. **Horário de silêncio pode cruzar a meia-noite.** `22:00 → 07:00` é um intervalo que
   dá a volta; comparar como faixa simples reprova metade das noites. Caso de teste
   obrigatório.

## Por que sem biblioteca

`date-fns` resolveria — mas o que ele resolve aqui é formatação e soma de dias, que são
oito funções pequenas. O que ele **não** resolve é a decisão que causa o bug: guardar
data civil como instante. Uma biblioteca não impede esse erro; a regra 1 impede.

Além disso, o §10 do prompt 01 e o §46 do PDF pedem dependência justificada, e o §5 do
prompt 06 trata data como área de risco — área de risco é onde se quer código próprio e
testado, não uma caixa preta de 20 KB cujo comportamento em borda ninguém verificou neste
projeto.

Fica um gatilho de revisão honesto: **se aparecer necessidade de fuso horário de verdade**
(compromisso agendado em outro fuso, viagem, `IANA time zones`), esta decisão é reaberta
— `Temporal`, quando estiver disponível nos navegadores, ou uma biblioteca. Para uma
agenda pessoal vivida em um fuso só, texto e `Intl` bastam e erram menos.

## Casos de teste que nascem junto com o módulo

- `2026-02-29` — ano bissexto válido; `2027-02-29` — inválido
- somar 1 dia em `2026-12-31`, em `2026-02-28` (bissexto) e em `2026-02-28` de ano comum
- semana que atravessa a virada do mês e a do ano
- o dia da semana de uma data qualquer, conferido contra `Intl`
- silêncio `22:00→07:00`: 23:30 dentro, 06:59 dentro, 07:00 fora, 12:00 fora
- data de nascimento no futuro → recusada (§26 do PDF)
- idade calculada dinamicamente, e no próprio dia do aniversário (§26)
- ordenação de `AAAA-MM-DD` como texto batendo com a ordenação cronológica
