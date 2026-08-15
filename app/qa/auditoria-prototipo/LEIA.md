# As provas da auditoria

Estes dois scripts são a **evidência** por trás de [`docs/00-AUDITORIA.md`](../../../docs/00-AUDITORIA.md).
Eles rodam contra o protótipo original (`central-pessoal-inteligente.html`, na raiz do
projeto), que segue intocado.

Ficam versionados porque uma afirmação sobre defeito precisa poder ser reconferida — por
outra sessão, ou daqui a seis meses.

> **O protótipo em si não está neste repositório.** Ele é material de trabalho do autor,
> não parte do produto. Estes scripts ficam mesmo assim: eles são a descrição exata do que
> foi medido e de como, que é o que dá peso ao laudo. Sem o arquivo, eles não rodam — e
> dizem isso ao serem chamados, em vez de falharem por dentro.

```bash
cd app

node qa/auditoria-prototipo/provar-defeitos.mjs
#   reproduz os 10 defeitos, um por um, em Chromium real

node qa/auditoria-prototipo/medir.mjs
#   mede 12 larguras × 10 telas × 2 temas: overflow, alvos de toque, erros de console
```

O que eles acharam, em resumo: nada é salvo, o progresso não vem das tarefas, o
assistente devolve resposta fixa para qualquer entrada, conflito só é detectado em
horário idêntico, nenhum dia do calendário mensal é clicável, e o controle de concluir
tarefa tem 21×21px onde o mínimo são 44×44.
