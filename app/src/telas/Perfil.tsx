/**
 * PERFIL — §25 e §27 do PDF, §32 do prompt 04.
 *
 * "O perfil deve parecer uma área pessoal." E o §47 pede exportação de dados e
 * exclusão de conta — que, num aplicativo sem servidor, é o arquivo de backup
 * e o botão de apagar. É aqui que o risco R2 do ESTADO.md se fecha: sem
 * exportar, limpar os dados do navegador apaga tudo sem volta.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '@estado/AppContext';
import type { Tela } from '@estado/navegacao';
import { calcularIdade, diasAteAniversario, formatarDataCompleta } from '@nucleo/datas';
import { quantasDesbloqueadas } from '@nucleo/conquistas';
import { validarDataNascimento, validarNome, validarTextoOpcional, LIMITES } from '@nucleo/validacao';
import { lerEnvelope, nomeDoArquivo, paraJSON, descreverImportacao } from '@dados/transferencia';
import { espacoUsado } from '@dados/indexeddb';
import { prepararFoto } from '@servicos/foto';
import { despertarAudio, tocar, SONS, ROTULO_DO_SOM, DESCRICAO_DO_SOM } from '@servicos/som';
import { Botao, Cartao, Interruptor } from '@ui/componentes/basicos';
import { Folha } from '@ui/componentes/Folha';
import { Icone } from '@ui/icones/Icone';
import './Perfil.css';

export function Perfil({ aoNavegar }: { aoNavegar: (t: Tela) => void }) {
  const { estado, hoje, agora, despachar, substituirEstado, apagarTudo } = useApp();
  const perfil = estado.perfil;

  const [editando, setEditando] = useState(false);
  const [confirmandoApagar, setConfirmandoApagar] = useState(false);
  const [importacao, setImportacao] = useState<
    { estado: import('@nucleo/tipos').EstadoDominio; resumo: string; avisos: string[] } | null
  >(null);
  const [erroDeImportacao, setErroDeImportacao] = useState<string | null>(null);
  const arquivoRef = useRef<HTMLInputElement>(null);

  const conquistas = quantasDesbloqueadas(estado);
  const concluidas = estado.tarefas.filter((t) => t.status === 'concluida').length;
  const idade = perfil.dataNascimento ? calcularIdade(perfil.dataNascimento, hoje) : null;
  const faltamParaAniversario = perfil.dataNascimento
    ? diasAteAniversario(perfil.dataNascimento, hoje)
    : null;

  const exportar = () => {
    const conteudo = paraJSON(estado, agora);
    const url = URL.createObjectURL(new Blob([conteudo], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = nomeDoArquivo(agora);
    link.click();
    // devolver o objeto: sem isto o navegador segura o arquivo inteiro na memória
    URL.revokeObjectURL(url);
    despachar({ tipo: 'atualizar-perfil', mudancas: {} }); // carimba atualizadoEm
  };

  const lerArquivo = async (arquivo: File) => {
    setErroDeImportacao(null);
    const texto = await arquivo.text();
    const resultado = lerEnvelope(texto);
    if (!resultado.ok) {
      setErroDeImportacao(resultado.erro);
      return;
    }
    setImportacao({
      estado: resultado.estado,
      resumo: descreverImportacao(resultado.estado),
      avisos: resultado.avisos,
    });
  };

  return (
    <>
      {/* ────────────────────────────────────────── a área pessoal ──── */}
      <Cartao>
        <div className="perfil-topo">
          <FotoDePerfil />
          <div className="perfil-identidade">
            <h2>{perfil.nomeExibicao || perfil.nome || 'Sem nome ainda'}</h2>
            {perfil.profissao && <p>{perfil.profissao}</p>}
            {perfil.dataNascimento && (
              <p className="perfil-nascimento">
                {formatarDataCompleta(perfil.dataNascimento)}
                {perfil.preferencias.mostrarIdadeNoAniversario && idade !== null && ` · ${idade} anos`}
              </p>
            )}
          </div>
          <Botao aparencia="secundario" icone="lapis" onClick={() => setEditando(true)}>
            Editar
          </Botao>
        </div>

        {faltamParaAniversario !== null && faltamParaAniversario <= 7 && (
          <p className="perfil-aniversario">
            {faltamParaAniversario === 0
              ? 'Hoje é o seu dia. 🎉'
              : faltamParaAniversario === 1
                ? 'Seu aniversário é amanhã.'
                : `Seu aniversário chega em ${faltamParaAniversario} dias.`}
          </p>
        )}

        <div className="perfil-numeros">
          <div>
            <strong className="num">{concluidas}</strong>
            <span>{concluidas === 1 ? 'tarefa concluída' : 'tarefas concluídas'}</span>
          </div>
          <div>
            <strong className="num">{estado.projetos.length}</strong>
            <span>{estado.projetos.length === 1 ? 'projeto' : 'projetos'}</span>
          </div>
          <button type="button" onClick={() => aoNavegar('conquistas')}>
            <strong className="num">{conquistas.feitas}</strong>
            <span>de {conquistas.total} conquistas</span>
          </button>
        </div>
      </Cartao>

      {/* ─────────────────────────────────────────────── aparência ──── */}
      <Cartao titulo="Aparência">
        <div className="fileira-escolhas" role="group" aria-label="Tema">
          {(
            [
              { valor: 'claro', rotulo: 'Claro', icone: 'sol' },
              { valor: 'escuro', rotulo: 'Escuro', icone: 'lua' },
              { valor: 'sistema', rotulo: 'Do sistema', icone: 'sistema' },
            ] as const
          ).map((o) => (
            <button
              key={o.valor}
              type="button"
              className="escolha perfil-tema"
              aria-pressed={perfil.preferencias.tema === o.valor}
              onClick={() =>
                despachar({
                  tipo: 'atualizar-perfil',
                  mudancas: { preferencias: { ...perfil.preferencias, tema: o.valor } },
                })
              }
            >
              <Icone nome={o.icone} tamanho={17} />
              {o.rotulo}
            </button>
          ))}
        </div>

        <Interruptor
          titulo="Fundo vivo no tema escuro"
          descricao="Luz que se move devagar atrás do conteúdo"
          ligado={perfil.preferencias.fundoVivo}
          aoMudar={(novo) =>
            despachar({
              tipo: 'atualizar-perfil',
              mudancas: { preferencias: { ...perfil.preferencias, fundoVivo: novo } },
            })
          }
        />
      </Cartao>

      {/* ───────────────────────────────── som do cronômetro ──── */}
      <Cartao titulo="Som do cronômetro">
        <p className="campo-dica">
          Toca quando a sessão de foco termina. Toque para ouvir antes de escolher.
        </p>
        <ul className="perfil-sons">
          {SONS.map((s) => (
            <li key={s}>
              <button
                type="button"
                className="perfil-som"
                aria-pressed={perfil.preferencias.somDoAlarme === s}
                onClick={() => {
                  /*
                   * Escolher JÁ toca. O toque na opção é a interação que o
                   * navegador exige para liberar áudio — e é também o momento
                   * em que a pessoa quer saber como soa. Escolher às cegas e
                   * descobrir na primeira sessão seria o pior dos dois.
                   */
                  despertarAudio();
                  tocar(s);
                  despachar({
                    tipo: 'atualizar-perfil',
                    mudancas: { preferencias: { ...perfil.preferencias, somDoAlarme: s } },
                  });
                }}
              >
                <span className="perfil-som-marca" aria-hidden>
                  <Icone nome={perfil.preferencias.somDoAlarme === s ? 'check' : 'sino'} tamanho={17} />
                </span>
                <span className="perfil-som-texto">
                  <strong>{ROTULO_DO_SOM[s]}</strong>
                  <small>{DESCRICAO_DO_SOM[s]}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Cartao>

      {/* ──────────────────────────────────────────── notificações ──── */}
      <Cartao titulo="Avisos">
        <p className="campo-dica">
          O aplicativo só avisa quando ajuda. Aqui você decide sobre o quê.
        </p>
        {(
          [
            ['tarefas', 'Tarefas', 'prazo chegando e acúmulo do dia'],
            ['compromissos', 'Compromissos', 'meia hora antes de começar'],
            ['alertasAtraso', 'Prazos vencidos', 'sem cobrança, só o lembrete'],
            ['lembretesInteligentes', 'Lembretes sugeridos', 'o app propõe a hora; você confirma'],
            ['conquistas', 'Conquistas', ''],
            ['aniversarios', 'Aniversários e datas', ''],
            ['resumoDiario', 'Resumo do fim do dia', ''],
            ['resumoSemanal', 'Resumo da semana', ''],
          ] as const
        ).map(([chave, titulo, descricao]) => (
          <Interruptor
            key={chave}
            titulo={titulo}
            {...(descricao ? { descricao } : {})}
            ligado={perfil.configNotificacoes[chave]}
            aoMudar={(novo) =>
              despachar({
                tipo: 'atualizar-perfil',
                mudancas: { configNotificacoes: { ...perfil.configNotificacoes, [chave]: novo } },
              })
            }
          />
        ))}
      </Cartao>

      {/* ───────────────────────────────────── horário de silêncio ──── */}
      <Cartao titulo="Horário de silêncio">
        <Interruptor
          titulo="Não me avisar de madrugada"
          descricao={`${perfil.configNotificacoes.silencio.inicio} às ${perfil.configNotificacoes.silencio.fim}`}
          ligado={perfil.configNotificacoes.silencio.ativo}
          aoMudar={(novo) =>
            despachar({
              tipo: 'atualizar-perfil',
              mudancas: {
                configNotificacoes: {
                  ...perfil.configNotificacoes,
                  silencio: { ...perfil.configNotificacoes.silencio, ativo: novo },
                },
              },
            })
          }
        />
        {perfil.configNotificacoes.silencio.ativo && (
          <div className="perfil-silencio">
            <div className="campo">
              <label className="campo-rotulo" htmlFor="silencio-inicio">
                A partir de
              </label>
              <input
                id="silencio-inicio"
                type="time"
                value={perfil.configNotificacoes.silencio.inicio}
                onChange={(e) =>
                  despachar({
                    tipo: 'atualizar-perfil',
                    mudancas: {
                      configNotificacoes: {
                        ...perfil.configNotificacoes,
                        silencio: { ...perfil.configNotificacoes.silencio, inicio: e.target.value },
                      },
                    },
                  })
                }
              />
            </div>
            <div className="campo">
              <label className="campo-rotulo" htmlFor="silencio-fim">
                Até
              </label>
              <input
                id="silencio-fim"
                type="time"
                value={perfil.configNotificacoes.silencio.fim}
                onChange={(e) =>
                  despachar({
                    tipo: 'atualizar-perfil',
                    mudancas: {
                      configNotificacoes: {
                        ...perfil.configNotificacoes,
                        silencio: { ...perfil.configNotificacoes.silencio, fim: e.target.value },
                      },
                    },
                  })
                }
              />
            </div>
          </div>
        )}
        <p className="campo-dica">
          Compromisso continua passando no silêncio — um que começa às 07:15 precisa avisar
          antes das 07:00.
        </p>
      </Cartao>

      {/* ─────────────────────────────────────────── os seus dados ──── */}
      <Cartao titulo="Seus dados">
        <p className="campo-dica">
          Tudo o que você escreve fica <strong>neste aparelho</strong>. Não há servidor, não
          há conta, e nada sai daqui — nem para mim.
        </p>

        <EspacoUsado />

        <div className="perfil-dados-acoes">
          <Botao aparencia="secundario" icone="exportar" onClick={exportar}>
            Baixar uma cópia
          </Botao>
          <Botao aparencia="secundario" icone="importar" onClick={() => arquivoRef.current?.click()}>
            Restaurar de um arquivo
          </Botao>
          <input
            ref={arquivoRef}
            type="file"
            accept="application/json,.json"
            className="apenas-leitor"
            onChange={(e) => {
              const arquivo = e.target.files?.[0];
              if (arquivo) void lerArquivo(arquivo);
              e.target.value = '';
            }}
          />
        </div>

        {erroDeImportacao && <p className="campo-erro">{erroDeImportacao}</p>}

        <p className="campo-dica">
          <Icone nome="alerta" tamanho={14} /> Limpar os dados do navegador apaga tudo. Baixar
          uma cópia de vez em quando é o que protege.
        </p>
      </Cartao>

      {/* ────────────────────────────────────────────── apagar tudo ──── */}
      <Cartao>
        {confirmandoApagar ? (
          <div className="perfil-apagar">
            <p>
              <Icone nome="alerta" tamanho={16} /> Isso apaga todas as tarefas, compromissos,
              projetos, notas e conquistas. <strong>Não tem volta.</strong> Se ainda não baixou
              uma cópia, baixe antes.
            </p>
            <div style={{ display: 'flex', gap: 'var(--e-2)' }}>
              <Botao aparencia="discreto" onClick={() => setConfirmandoApagar(false)}>
                Cancelar
              </Botao>
              <Botao
                aparencia="perigo"
                onClick={() => {
                  void apagarTudo();
                  setConfirmandoApagar(false);
                }}
              >
                Apagar tudo mesmo assim
              </Botao>
            </div>
          </div>
        ) : (
          <Botao aparencia="perigo" icone="lixeira" onClick={() => setConfirmandoApagar(true)}>
            Apagar todos os meus dados
          </Botao>
        )}
      </Cartao>

      {/* ───────────────────────────────────── editar o perfil ──── */}
      <Folha aberta={editando} aoFechar={() => setEditando(false)} titulo="Editar perfil">
        <FormularioDePerfil aoFechar={() => setEditando(false)} />
      </Folha>

      {/* ──────────────────────── confirmar antes de sobrescrever ──── */}
      <Folha
        aberta={importacao !== null}
        aoFechar={() => setImportacao(null)}
        titulo="Restaurar backup"
      >
        {importacao && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--e-4)' }}>
            <p>
              O arquivo tem <strong>{importacao.resumo}</strong>.
            </p>
            <p className="campo-erro">
              <Icone nome="alerta" tamanho={16} /> Restaurar substitui o que está aqui agora.
            </p>
            {importacao.avisos.length > 0 && (
              <ul className="campo-dica" style={{ display: 'grid', gap: 'var(--e-1)' }}>
                {importacao.avisos.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            )}
            <div style={{ display: 'flex', gap: 'var(--e-3)', justifyContent: 'flex-end' }}>
              <Botao aparencia="discreto" onClick={() => setImportacao(null)}>
                Cancelar
              </Botao>
              <Botao
                aparencia="principal"
                onClick={() => {
                  void substituirEstado(importacao.estado);
                  setImportacao(null);
                }}
              >
                Restaurar
              </Botao>
            </div>
          </div>
        )}
      </Folha>
    </>
  );
}

// ─────────────────────────────────────────────────────── foto de perfil ────

/**
 * A foto: escolher, ver, trocar e tirar.
 *
 * `capture` não é passado de propósito. No celular, sem ele o sistema
 * pergunta "câmera ou galeria?"; com ele, abre a câmera direto — e a maior
 * parte das vezes a foto que a pessoa quer já está na galeria.
 */
function FotoDePerfil() {
  const { estado, despachar } = useApp();
  const perfil = estado.perfil;
  const entrada = useRef<HTMLInputElement>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const escolher = async (arquivo: File) => {
    setErro(null);
    setOcupado(true);
    const r = await prepararFoto(arquivo);
    setOcupado(false);
    if (!r.ok) {
      setErro(r.erro);
      return;
    }
    despachar({ tipo: 'atualizar-perfil', mudancas: { avatar: r.dataUrl } });
  };

  return (
    <div className="perfil-foto">
      <button
        type="button"
        className="perfil-foto-alvo"
        onClick={() => entrada.current?.click()}
        aria-label={perfil.avatar ? 'Trocar a foto de perfil' : 'Escolher uma foto de perfil'}
        disabled={ocupado}
      >
        {perfil.avatar ? (
          <img src={perfil.avatar} alt="" className="perfil-foto-imagem" />
        ) : (
          <span className="perfil-inicial" aria-hidden>
            {(perfil.nome || '?').trim().charAt(0).toUpperCase()}
          </span>
        )}
        <span className="perfil-foto-lapis" aria-hidden>
          <Icone nome={ocupado ? 'relogio' : 'lapis'} tamanho={13} />
        </span>
      </button>

      <input
        ref={entrada}
        type="file"
        accept="image/*"
        className="apenas-leitor"
        onChange={(e) => {
          const arquivo = e.target.files?.[0];
          if (arquivo) void escolher(arquivo);
          e.target.value = '';
        }}
      />

      {perfil.avatar && (
        <button
          type="button"
          className="botao-texto perfil-foto-tirar"
          onClick={() => {
            const semFoto = { ...perfil };
            delete semFoto.avatar;
            despachar({ tipo: 'atualizar-perfil', mudancas: { avatar: undefined } });
            void semFoto;
          }}
        >
          Tirar foto
        </button>
      )}

      {erro && <p className="campo-erro perfil-foto-erro">{erro}</p>}
    </div>
  );
}

// ────────────────────────────────────────────────────── espaço usado ────

function EspacoUsado() {
  const [espaco, setEspaco] = useState<{ usadoBytes: number; cotaBytes: number } | null>(null);

  useEffect(() => {
    let vivo = true;
    void espacoUsado().then((r) => {
      if (vivo) setEspaco(r);
    });
    return () => {
      vivo = false;
    };
  }, []);

  if (!espaco) return null;
  const kb = espaco.usadoBytes / 1024;
  const texto = kb < 1024 ? `${kb.toFixed(0)} KB` : `${(kb / 1024).toFixed(1)} MB`;
  return <p className="campo-dica">Seus dados ocupam {texto} neste aparelho.</p>;
}

// ─────────────────────────────────────────────── formulário do perfil ────

function FormularioDePerfil({ aoFechar }: { aoFechar: () => void }) {
  const { estado, hoje, despachar } = useApp();
  const perfil = estado.perfil;

  const [nome, setNome] = useState(perfil.nome);
  const [profissao, setProfissao] = useState(perfil.profissao ?? '');
  const [nascimento, setNascimento] = useState(perfil.dataNascimento ?? '');
  const [mostrarIdade, setMostrarIdade] = useState(perfil.preferencias.mostrarIdadeNoAniversario);
  const [erros, setErros] = useState<string[]>([]);

  const salvar = () => {
    const problemas: string[] = [];
    const n = validarNome(nome);
    if (!n.ok) problemas.push(n.erro);

    const p = validarTextoOpcional(profissao, LIMITES.profissao, 'A profissão');
    if (!p.ok) problemas.push(p.erro);

    const d = validarDataNascimento(nascimento, hoje);
    if (!d.ok) problemas.push(d.erro);

    if (problemas.length > 0) {
      setErros(problemas);
      return;
    }

    despachar({
      tipo: 'atualizar-perfil',
      mudancas: {
        nome: n.ok ? n.valor : perfil.nome,
        ...(p.ok && p.valor !== undefined ? { profissao: p.valor } : {}),
        ...(d.ok && d.valor !== undefined ? { dataNascimento: d.valor } : {}),
        preferencias: { ...perfil.preferencias, mostrarIdadeNoAniversario: mostrarIdade },
      },
    });
    aoFechar();
  };

  const nascimentoMemo = useMemo(() => hoje, [hoje]);

  return (
    <form
      noValidate
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--e-4)' }}
      onSubmit={(e) => {
        e.preventDefault();
        salvar();
      }}
    >
      <div className="campo">
        <label className="campo-rotulo" htmlFor="perfil-nome">
          Como você quer ser chamada
        </label>
        <input
          id="perfil-nome"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          maxLength={LIMITES.nome}
          autoComplete="given-name"
        />
      </div>

      <div className="campo">
        <label className="campo-rotulo" htmlFor="perfil-profissao">
          O que você faz
        </label>
        <input
          id="perfil-profissao"
          value={profissao}
          onChange={(e) => setProfissao(e.target.value)}
          placeholder="Estudante de medicina"
          maxLength={LIMITES.profissao}
        />
      </div>

      <div className="campo">
        <label className="campo-rotulo" htmlFor="perfil-nascimento">
          Data de nascimento (opcional)
        </label>
        <input
          id="perfil-nascimento"
          type="date"
          value={nascimento}
          max={nascimentoMemo}
          onChange={(e) => setNascimento(e.target.value)}
        />
        <p className="campo-dica">Serve só para o app lembrar do seu dia. Pode pular.</p>
      </div>

      {nascimento && (
        <Interruptor
          titulo="Mostrar minha idade no aniversário"
          ligado={mostrarIdade}
          aoMudar={setMostrarIdade}
        />
      )}

      {erros.length > 0 && (
        <ul className="campo-erro" style={{ display: 'grid', gap: 'var(--e-1)' }}>
          {erros.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}

      <div style={{ display: 'flex', gap: 'var(--e-3)', justifyContent: 'flex-end' }}>
        <Botao aparencia="discreto" onClick={aoFechar}>
          Cancelar
        </Botao>
        <Botao aparencia="principal" type="submit">
          Salvar
        </Botao>
      </div>
    </form>
  );
}
