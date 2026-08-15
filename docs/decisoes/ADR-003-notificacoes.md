# ADR-003 — Notificações: o que dá para prometer, e o que não dá

- **Data:** 14/08/2026
- **Situação:** aceita

## Decisão

O **motor de notificações** (§20 do prompt 04, com suas 15 subseções) é escrito como
código puro, sem I/O: recebe o estado e o instante, devolve a lista de notificações que
*deveriam* existir. Esse motor é testado e é a parte que realmente importa.

A **entrega** dessa notificação tem três níveis, e o app usa o melhor disponível sem
mentir sobre o resto:

| Nível | Quando funciona | O que entrega |
|---|---|---|
| **1. Dentro do app** | app aberto | central de notificações, avisos e sugestões na hora |
| **2. Notificação do sistema** | app instalado e o navegador vivo em segundo plano | o aviso aparece na barra do sistema |
| **3. Alarme com o app fechado** | **só no APK** (Capacitor + `LocalNotifications`) | toca mesmo com tudo fechado |

## Por que isso precisa de uma decisão explícita

Porque é a única promessa do material que a tecnologia escolhida não cumpre por inteiro,
e fingir o contrário produziria o pior defeito possível num aplicativo de rotina: **a
pessoa confia no lembrete, o lembrete não toca, e ela perde a prova.**

Os limites são do navegador, não de implementação:

- **`new Notification()` é proibida no Android.** O Chrome no Android só entrega
  notificação criada pelo *service worker*, via `registration.showNotification()`. Um
  código que use o construtor direto funciona no computador e falha em silêncio no
  celular — que é onde o app vive.
- **Não existe agendamento local no padrão web.** Não há como dizer ao navegador "acorde
  às 18h30". `setTimeout` morre quando a aba morre. A `Notification Triggers API`, que
  resolveria isso, nunca saiu do experimento e foi retirada.
- **Servido por rede local (`http://192.168.x.x`) não é contexto seguro.** Sem HTTPS ou
  `localhost`, não há instalação, não há service worker e não há notificação — testar o
  app no celular pelo IP da máquina vai mostrar um app sem nenhuma das três coisas, e
  isso não é defeito do app.

## Como o app se comporta dentro desses limites

1. **Toda notificação futura é agendada no banco local**, com hora, tipo e o que a
   originou. Não depende de temporizador vivo.
2. **A cada abertura, e enquanto o app estiver aberto**, o motor varre o que venceu:
   o que passou da hora e não foi mostrado aparece na central, com o carimbo da hora em
   que *deveria* ter tocado — não a hora em que a pessoa abriu o app.
3. **Com permissão concedida e service worker ativo**, o que vence com o app em segundo
   plano é entregue pelo `registration.showNotification()` na próxima vez que o service
   worker acordar (`periodicsync` quando o navegador der, ou na volta ao app).
4. **As Configurações dizem a verdade.** A tela de notificações mostra, em texto claro, o
   nível ativo naquele aparelho — e quando o nível 3 não estiver disponível, diz que o
   lembrete pode atrasar se o app estiver fechado. Sem letras miúdas.

O §20.15 do prompt 04 diz que a inteligência do sistema deve aparecer principalmente na
capacidade de **não incomodar**. Isso é do motor, não da entrega — e o motor é 100%
alcançável aqui: agrupamento, controle de frequência, horário de silêncio, respeito ao
Modo Foco, nada de série de alertas sobre o mesmo item.

## O caminho para o nível 3

A casca Capacitor com `@capacitor/local-notifications` entrega alarme real com o app
fechado, e o motor não muda uma linha: só troca quem executa a ordem "avise às 18h30".
Por isso a interface de entrega é isolada desde o primeiro dia:

```
motor (puro, testado)  →  NotificadorPort  →  ├── NotificadorNoApp      (nível 1)
                                              ├── NotificadorServiceWorker (nível 2)
                                              └── NotificadorCapacitor  (nível 3, depois)
```

## Consequências

- O motor é testável sem navegador e sem relógio: recebe o instante como argumento.
- A promessa feita à usuária é a que o aparelho dela cumpre, medida em tempo de execução.
- Quando o APK for gerado, o ganho é trocar uma implementação de porta — não reescrever
  a lógica de quando avisar.
