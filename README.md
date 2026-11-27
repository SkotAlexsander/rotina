# Rotina

Agenda, tarefas, projetos e lembretes num app só, em português, que funciona sem internet, sem conta e sem servidor. Android e web saem do mesmo código.

**Estado:** parado (desde ago/2026) · última mudança real: 15/08/2026 (`298b192`, "Central Pessoal Inteligente vira Rotina")

[Baixar o APK assinado](https://github.com/SkotAlexsander/rotina/releases/latest)

## Prints

<p align="center">
  <img src="docs/prints/rotina-celular-abertura.webp" width="240" alt="Primeira abertura, no celular (400 px)">
  <img src="docs/prints/rotina-celular-hoje.webp" width="240" alt="Tela Hoje vazia, no celular (400 px)">
</p>

![Tela Hoje no computador (1440×900)](docs/prints/rotina-desktop-hoje.webp)

Tirados em 27/11/2026 com `npm run dev`, app vazio (ele não vem com dado nenhum). A barra lateral ainda diz **"Central Pessoal"**, o nome antigo (`app/src/ui/Casca.tsx`). As telas cheias, com a persona de demonstração, estão em [`docs/imagens/`](docs/imagens/).

## O que tem pronto

Conferido no código (`app/src/`) e no [`ESTADO.md`](ESTADO.md):

- Telas: Hoje, Tarefas, Agenda (dia, semana, mês), Caixa de entrada, Escrever solto, Notas, Projetos, Modo Foco, Datas importantes, Progresso, Histórico, Conquistas, Perfil, Avisos, Busca e a primeira abertura (onboarding).
- Prioridade calculada que explica o motivo em português (`src/nucleo/prioridade.ts`).
- "Escrever solto": frase vira rascunho por padrões locais, não é IA (`src/nucleo/interpretar.ts`).
- Dados no IndexedDB do aparelho, com cópia para baixar e restaurar.
- Lembrete com o app fechado no Android, via alarme do sistema (Capacitor Local Notifications).
- Funciona offline (service worker).
- Bancada: testes do núcleo em Vitest, contrato do IndexedDB, percurso em navegador, responsividade, reinício do aparelho.

## Onde parou e próximo passo

Do `ESTADO.md` (15/08/2026): o código está completo menos **anexos**. O que falta não é código:

1. Rodar `npm run aparelho` de novo: as 11 verificações no Android são de antes da troca de nome para Rotina. O APK novo só foi conferido de forma estática.
2. Instalar no celular de quem vai usar e usar por uma semana.
3. Ligar um lembrete para dois minutos, trancar o celular e esperar tocar.
4. Anexos, se fizer falta.
5. Trocar o "Central Pessoal" que sobrou na barra lateral.

## Como rodar

Node 20+.

```bash
cd app
npm install
npm run dev          # http://localhost:5183
npm run verificar    # tipos + testes + banco + navegador + reinício
npm run apk          # APK assinado (precisa de CP_KEYSTORE e CP_SENHA no ambiente)
```

O projeto Android é gerado, não versionado. A ordem para montar o APK está em [`docs/README-detalhado.md`](docs/README-detalhado.md#montar-o-apk). O Gradle 8 precisa do JDK 21.

## Stack e pastas

React 19 + TypeScript + Vite · Capacitor 8 (Android) · IndexedDB · Vitest + Playwright na bancada. Sem roteador e sem biblioteca de estado.

```text
app/src/nucleo/    regras puras: agenda, prioridade, recorrência, lembretes
app/src/dados/     IndexedDB, migrações, cópia de segurança
app/src/telas/     as telas
app/src/servicos/  alarme nativo, som, foto, relógio
app/qa/            bancada (medir, banco, reinício, aparelho, apk)
docs/              decisões (ADR), auditoria, imagens, README detalhado
ESTADO.md          o primeiro arquivo a ler numa sessão nova
```

## Mais detalhes

O README completo anterior (as três garantias, como é feito, a verificação) está em [`docs/README-detalhado.md`](docs/README-detalhado.md).

## Licença

MIT ([`LICENSE`](LICENSE)). As imagens mostram uma persona de demonstração; o app abre vazio.
