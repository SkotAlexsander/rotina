# Plano de execução

> Central Pessoal Inteligente · aberto em 14/08/2026
> O estado corrente de cada fase fica em [`../ESTADO.md`](../ESTADO.md), que é o
> documento que uma sessão futura deve ler primeiro.

Cada fase termina com o projeto **rodando e verificável**. Nenhuma fase deixa a
aplicação quebrada esperando a seguinte.

---

| # | Fase | Entrega | Como se prova |
|---|---|---|---|
| 0 | **Auditoria** | `00-AUDITORIA.md` — 10 defeitos provados, 3 contradições resolvidas | prova comportamental em Chromium ✅ |
| 1 | **Arquitetura** | `01-ARQUITETURA.md` + 4 ADRs | decisões escritas com alternativa e motivo ✅ |
| 2 | **Fundação** | Vite + React + TS rodando, tokens migrados, tipografia local, PWA mínimo | `npm run build` verde · abre em branco no navegador |
| 3 | **Núcleo** | `datas · prioridade · agenda · recorrência · conquistas · notificações · estatísticas · validação` | `npm test` — teste antes do uso, incluindo bissexto e silêncio que cruza a meia-noite |
| 4 | **Persistência** | IndexedDB atrás da porta `Repositorio`, migração versionada, exportar/importar/apagar | escreve → recarrega → confere · migração testada nos dois sentidos |
| 5 | **Shell** | navegação (bottom nav no celular, sidebar no desktop), temas com a escolha salva, safe areas | 12 larguras medidas · tema sobrevive ao reload |
| 6 | **Captura** | Inbox, captura rápida, criar/editar/excluir tarefa e evento, importância e gravidade | percurso completo criar → editar → concluir → reabrir |
| 7 | **Hoje** | dashboard e Meu Dia com progresso **real**, prioridades, linha do tempo, mensagem contextual | progresso confere com a contagem de tarefas |
| 8 | **Calendário** | dia, semana, mês e agenda; todo dia clicável; conflito por sobreposição; prazos | dia 1 do mês, dia 31, mês virando, evento de 2h contra tarefa às 08:30 |
| 9 | **Projetos** | projeto com tarefas, progresso derivado, dependências | projeto sem tarefa não mostra `NaN` |
| 10 | **Notificações** | motor do §20 ligado à central, lembretes, silêncio, adiar, agrupamento | o motor é testado puro; a entrega reporta o nível real do aparelho |
| 11 | **Foco** | Modo Foco sem deriva de cronômetro, sessão registrada, notificação contida | conferido contra o relógio depois de trocar de tela |
| 12 | **Conquistas** | as condições avaliadas de verdade, com o desbloqueio na hora certa | cada condição tem teste |
| 13 | **Assistente** | linguagem natural → rascunho, com confirmação obrigatória | frases do §32 do PDF viram tarefa correta; frase sem sentido não inventa |
| 14 | **Perfil** | perfil, aniversário, datas importantes, configurações, exportar/importar | aniversário hoje, amanhã, 7 dias, sem data, 29/02 |
| 15 | **Estatísticas** | dia, semana, mês, histórico, revisão semanal | média só sobre dia registrado |
| 16 | **Busca** | busca global com filtros | acha em tarefa, projeto, nota, evento |
| 17 | **Onboarding** | 4 telas + perfil, com "pular por enquanto" | primeira abertura de banco vazio |
| 18 | **QA final** | responsividade medida, acessibilidade, casos extremos do §52, auditoria de código | relatório com número, não com adjetivo |

---

## Regras que valem em toda fase

- **Nada entra na tela sem comportamento.** O prompt mestre é explícito: o que aparece
  funciona, ou está marcado como futuro. Nada de botão decorativo.
- **Teste antes do uso, no núcleo.** Regra de negócio sem teste é opinião.
- **Documentar a decisão, não a linha de código.** ADR novo quando a escolha tiver
  alternativa real e consequência duradoura.
- **`ESTADO.md` atualizado ao fim de cada sessão** — feito, em andamento, próximo passo,
  problema encontrado. É o que permite outra sessão continuar sem recomeçar.
- **O que só o olho humano fecha fica listado como tal.** Nunca como "pronto".
