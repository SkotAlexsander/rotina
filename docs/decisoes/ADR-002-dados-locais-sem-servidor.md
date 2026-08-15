# ADR-002 — Os dados ficam no aparelho. Não há servidor nem conta.

- **Data:** 14/08/2026
- **Situação:** aceita

## Decisão

Tudo o que a Marina escrever fica **no aparelho dela**, em IndexedDB. Não existe servidor,
não existe cadastro, não existe login, não existe sincronização na nuvem. Em troca, existe
**exportar e importar** o arquivo de dados inteiro.

## O contexto que força a decisão

O §47 do PDF mestre pede "autenticação segura, controle de sessão, controle de acesso" —
e o §8 do prompt 01 lista o que o aplicativo guarda: nome, profissão, data de nascimento,
tarefas, compromissos, projetos, notas, histórico.

Lendo junto com o §14 do prompt 01 ("evitar coleta desnecessária; armazenar apenas aquilo
que realmente precisa") e o §7 do prompt 01 ("garantir que o cliente nunca seja a única
autoridade para decisões de autorização" — condicionado a *caso exista autenticação*),
aparece a pergunta que decide tudo:

**para quantas pessoas este aplicativo é?**

A resposta está no material inteiro: **uma.** Marina Alves, estudante de medicina. Não
há times, não há compartilhamento, não há papéis, não há convites.

## O raciocínio

Um servidor com contas só existe para resolver dois problemas: **vários usuários se
separarem** e **um usuário alcançar seus dados de outro aparelho**. O primeiro não existe
aqui. O segundo é real, mas tem solução mais barata que um backend: exportar o arquivo.

E o custo de ter servidor, num aplicativo de uma pessoa só, é alto e permanente:

- passa a existir uma cópia da rotina, dos estudos e da data de nascimento dela **numa
  máquina que não é dela**;
- passa a existir senha para vazar, sessão para sequestrar, endpoint para atacar,
  autorização para errar. O §9 do prompt 01 lista tudo isso — e todo item dessa lista
  vira risco só depois que o servidor existe;
- passa a existir conta a pagar e serviço a manter, para sempre.

**Segurança que não se constrói não pode falhar.** A maneira mais forte de proteger a
rotina dela é o dado nunca sair do aparelho. Assim o checklist do §16 do prompt 01 é
atendido pela ausência de superfície, não por vigilância: sem *secret* embutido, sem rota
para proteger, sem autorização a validar no servidor, sem log com informação sensível.

## O que entra no lugar do backup em nuvem

O §15 do prompt 01 pede avaliar consistência, recuperação e exclusão acidental; o §47 do
PDF pede backup, exportação de dados e exclusão de conta. Local, isso vira:

- **Exportar** — um `.json` com tudo, versionado pelo esquema, gerado no aparelho;
- **Importar** — restaura em outro aparelho ou depois de limpar o navegador;
- **Apagar tudo** — com confirmação escrita, cumprindo "exclusão de conta";
- **Lembrete de exportar** quando faz muito tempo desde o último — porque a fragilidade
  real do local-first não é ataque, é a pessoa limpar os dados do navegador sem saber.

## O que fica registrado como risco assumido

1. **Limpar os dados do site apaga tudo.** Mitigação: exportação fácil, lembrete, e
   `navigator.storage.persist()` pedido na primeira execução (o navegador então protege
   o armazenamento contra limpeza automática).
2. **Não há sincronização entre celular e computador.** Assumido: exportar e importar
   resolve o caso raro; sincronizar de verdade exigiria o servidor que esta decisão
   recusa.
3. **Sem criptografia em repouso na v1.** O IndexedDB fica sob a proteção do próprio
   aparelho (bloqueio de tela, perfil de usuário). Cifrar com senha é possível — o app
   Acervo deste mesmo repositório usa AES-GCM com PBKDF2 — mas cobra uma senha em toda
   abertura de um aplicativo que se abre dez vezes por dia. Fica registrado como opção
   futura, ligável nas Configurações, não como padrão.

## Consequências

- Some inteiramente a lista de auditoria de backend do §9 do prompt 01: não há endpoint,
  CORS, *rate limiting* nem token.
- O app funciona **offline por construção**, não como recurso adicional — o que atende de
  graça o §4 do prompt 06 e o §6 do prompt 07.
- A camada de persistência tem que ser **trocável**: um `Repositorio` com implementação
  IndexedDB hoje. Se um dia entrar servidor, entra por trás dessa interface, sem mexer em
  tela nenhuma.
