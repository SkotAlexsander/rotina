/**
 * O formulário de tarefa e de compromisso.
 *
 * Duas coisas mandam no desenho desta tela:
 *
 *   §54 do PDF   "o usuário não deve preencher dezenas de campos para criar uma
 *                 simples tarefa. Campos avançados devem aparecer somente
 *                 quando necessários."
 *   §7 do 04     importância e gravidade NÃO são obrigatórias.
 *
 * Por isso o caminho curto é: escrever o título e salvar. Importância,
 * gravidade, duração e descrição vivem atrás de "Mais opções", recolhidas.
 */

import { useMemo, useState } from 'react';
import type {
  Categoria,
  Data,
  Evento,
  Gravidade,
  Importancia,
  Recorrencia,
  Tarefa,
} from '@nucleo/tipos';
import { conflitosDe, itensDoDia } from '@nucleo/agenda';
import { calcularPrioridade, sugestaoDePrioridade } from '@nucleo/prioridade';
import { somarDias, formatarDataCompleta } from '@nucleo/datas';
import { validarEvento, validarTarefa, type TarefaValidada } from '@nucleo/validacao';
import { Botao, FileiraDeEscolhas } from './basicos';
import { SeletorDeLembretes } from './Lembretes';
import { SeletorDeCategoria, EditorDeTags, tagsUsadas } from './Categorias';
import { SeletorDeRepeticao } from './Repeticao';
import { Icone } from '@ui/icones/Icone';
import './componentes.css';

export type ModoDoFormulario = 'tarefa' | 'compromisso';

/** O que o formulário devolve além dos campos validados. */
export interface ExtrasDoFormulario {
  /** antecedências de lembrete, em minutos */
  lembretes: number[];
  categoriaId?: string;
  recorrencia?: Recorrencia;
}

const IMPORTANCIAS: { valor: Importancia; rotulo: string }[] = [
  { valor: 'baixa', rotulo: 'Baixa' },
  { valor: 'media', rotulo: 'Média' },
  { valor: 'alta', rotulo: 'Alta' },
  { valor: 'muito_alta', rotulo: 'Muito alta' },
];

const GRAVIDADES: { valor: Gravidade; rotulo: string }[] = [
  { valor: 'normal', rotulo: 'Normal' },
  { valor: 'atencao', rotulo: 'Atenção' },
  { valor: 'critica', rotulo: 'Crítica' },
  { valor: 'urgente', rotulo: 'Urgente' },
];

type EscolhaDeDia = 'hoje' | 'amanha' | 'outro' | 'sem-data';

export function FormularioTarefa({
  modo,
  hoje,
  tarefas,
  eventos,
  categorias,
  aoSalvar,
  aoCancelar,
}: {
  modo: ModoDoFormulario;
  hoje: Data;
  tarefas: Tarefa[];
  eventos: Evento[];
  categorias: Categoria[];
  aoSalvar: (dados: TarefaValidada, extras: ExtrasDoFormulario) => void;
  aoCancelar: () => void;
}) {
  const [titulo, setTitulo] = useState('');
  const [escolhaDeDia, setEscolhaDeDia] = useState<EscolhaDeDia>(
    modo === 'compromisso' ? 'hoje' : 'hoje',
  );
  const [dataLivre, setDataLivre] = useState<string>(hoje);
  const [horario, setHorario] = useState('');
  const [duracao, setDuracao] = useState('');
  const [descricao, setDescricao] = useState('');
  const [importancia, setImportancia] = useState<Importancia | undefined>();
  const [gravidade, setGravidade] = useState<Gravidade | undefined>();
  const [maisOpcoes, setMaisOpcoes] = useState(false);
  const [erros, setErros] = useState<string[]>([]);
  const [conflitoAceito, setConflitoAceito] = useState(false);
  const [lembretes, setLembretes] = useState<number[]>([]);
  const [categoriaId, setCategoriaId] = useState<string | undefined>();
  const [tags, setTags] = useState<string[]>([]);
  const [recorrencia, setRecorrencia] = useState<Recorrencia | undefined>();

  const sugestoesDeTag = useMemo(() => tagsUsadas(tarefas), [tarefas]);

  const data: string | undefined = useMemo(() => {
    if (escolhaDeDia === 'sem-data') return undefined;
    if (escolhaDeDia === 'hoje') return hoje;
    if (escolhaDeDia === 'amanha') return somarDias(hoje, 1);
    return dataLivre;
  }, [escolhaDeDia, hoje, dataLivre]);

  const rascunho = {
    titulo,
    descricao: descricao || undefined,
    data,
    horario: horario || undefined,
    duracaoMin: duracao || undefined,
    importancia,
    gravidade,
  };

  /* §12 e §13: o conflito é conferido ENQUANTO se preenche, não depois de salvar. */
  const conflitos = useMemo(() => {
    if (!data || !horario) return [];
    const validos = validarTarefa(rascunho);
    if (!validos.ok) return [];
    const doDia = itensDoDia(tarefas, eventos, data);
    return conflitosDe(
      {
        data,
        horario: validos.valor.horario!,
        ...(validos.valor.duracaoMin !== undefined ? { duracaoMin: validos.valor.duracaoMin } : {}),
      },
      doDia,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, horario, duracao, tarefas, eventos]);

  /* A sugestão de prioridade aparece só quando há o que sugerir (§8 do PDF). */
  const sugestao = useMemo(() => {
    if (!titulo.trim()) return null;
    const provisoria: Tarefa = {
      id: 'previa',
      titulo,
      status: 'pendente',
      lembretes: [],
      dependeDe: [],
      tags: [],
      adiamentos: [],
      criadaEm: '',
      ...(data ? { data: data as Data } : {}),
      ...(importancia ? { importancia } : {}),
      ...(gravidade ? { gravidade } : {}),
      ...(duracao ? { duracaoMin: Number(duracao) || undefined } : {}),
    };
    return sugestaoDePrioridade(provisoria, hoje);
  }, [titulo, data, importancia, gravidade, duracao, hoje]);

  const enviar = () => {
    const resultado = modo === 'compromisso' ? validarEvento(rascunho) : validarTarefa(rascunho);
    if (!resultado.ok) {
      setErros(resultado.erros ?? [resultado.erro]);
      return;
    }
    if (conflitos.length > 0 && !conflitoAceito) {
      setErros([]);
      setConflitoAceito(false);
      return;
    }
    aoSalvar(
      { ...resultado.valor, tags: [...new Set([...resultado.valor.tags, ...tags])] },
      {
        lembretes,
        ...(categoriaId ? { categoriaId } : {}),
        ...(recorrencia ? { recorrencia } : {}),
      },
    );
  };

  const precisaDecidirConflito = conflitos.length > 0 && !conflitoAceito;

  /*
   * `noValidate` desliga a validação do navegador de propósito.
   *
   * Ela recusa o envio SEM DIZER POR QUÊ quando algum atributo (`min`, `step`,
   * `pattern`) não bate — foi assim que um compromisso de 60 minutos ficou
   * impossível de salvar, sem uma linha de erro na tela, e sem nada no console.
   * Quem valida aqui é `nucleo/validacao.ts`, que responde em português e
   * mostra todos os problemas de uma vez (§12 do 01_SEGURANCA).
   */
  return (
    <form
      noValidate
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--e-4)' }}
      onSubmit={(e) => {
        e.preventDefault();
        enviar();
      }}
    >
      <div className="campo">
        <label className="campo-rotulo" htmlFor="campo-titulo">
          {modo === 'compromisso' ? 'O que é' : 'O que precisa fazer'}
        </label>
        <input
          id="campo-titulo"
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          placeholder={modo === 'compromisso' ? 'Aula de Anatomia' : 'Estudar para a prova'}
          autoComplete="off"
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
        />
      </div>

      <FileiraDeEscolhas<EscolhaDeDia>
        rotulo="Quando"
        valor={escolhaDeDia}
        aoEscolher={setEscolhaDeDia}
        opcoes={[
          { valor: 'hoje', rotulo: 'Hoje' },
          { valor: 'amanha', rotulo: 'Amanhã' },
          { valor: 'outro', rotulo: 'Outro dia' },
          ...(modo === 'tarefa'
            ? [{ valor: 'sem-data' as const, rotulo: 'Sem data' }]
            : []),
        ]}
      />

      {escolhaDeDia === 'outro' && (
        <div className="campo">
          <label className="campo-rotulo" htmlFor="campo-data">
            Dia
          </label>
          <input
            id="campo-data"
            type="date"
            value={dataLivre}
            onChange={(e) => setDataLivre(e.target.value)}
          />
        </div>
      )}

      <div style={{ display: 'flex', gap: 'var(--e-3)' }}>
        <div className="campo" style={{ flex: 1 }}>
          <label className="campo-rotulo" htmlFor="campo-hora">
            Horário {modo === 'tarefa' && '(opcional)'}
          </label>
          <input
            id="campo-hora"
            type="time"
            value={horario}
            onChange={(e) => {
              setHorario(e.target.value);
              setConflitoAceito(false);
            }}
            disabled={escolhaDeDia === 'sem-data'}
          />
        </div>
        {/*
          O campo de duração usa `step={1}`, e não 5.

          Com `min={1}` e `step={5}`, os valores que o navegador aceita passam a
          ser 1, 6, 11… — e **60 fica inválido**. O formulário então recusa o
          envio EM SILÊNCIO: o clique em Salvar não faz nada e nenhuma mensagem
          aparece. A bancada pegou isso ao tentar editar um compromisso de 60
          minutos, e é o motivo de todos os formulários levarem `noValidate`.
        */}
        <div className="campo" style={{ flex: 1 }}>
          <label className="campo-rotulo" htmlFor="campo-duracao">
            Duração (min)
          </label>
          <input
            id="campo-duracao"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            value={duracao}
            onChange={(e) => {
              setDuracao(e.target.value);
              setConflitoAceito(false);
            }}
            placeholder={modo === 'compromisso' ? '60' : '30'}
          />
        </div>
      </div>

      {/* ── conflito: avisa claro e deixa a decisão com ela (§12 do 04) ── */}
      {conflitos.length > 0 && (
        <div className={`aviso aviso-atencao`} style={{ position: 'static' }}>
          <Icone nome="alerta" tamanho={18} className="aviso-marca" />
          <span className="aviso-texto">
            Você já tem <strong>{conflitos[0]!.titulo}</strong> nesse horário
            {conflitos.length > 1 && ` (e mais ${conflitos.length - 1})`}.
            {conflitoAceito && ' Vai ficar junto mesmo assim.'}
          </span>
          {!conflitoAceito && (
            <button type="button" className="botao-texto" onClick={() => setConflitoAceito(true)}>
              Manter assim
            </button>
          )}
        </div>
      )}

      {/* ── lembrete: o §19 permite mais de um ───────────────────────── */}
      <SeletorDeLembretes
        data={data as Data | undefined}
        horario={horario || undefined}
        escolhidos={lembretes}
        aoMudar={setLembretes}
        hoje={hoje}
      />

      {/* ── sugestão de prioridade, com o motivo em português ───────── */}
      {sugestao && modo === 'tarefa' && (
        <p className="campo-dica" style={{ display: 'flex', gap: 'var(--e-2)' }}>
          <Icone nome="info" tamanho={16} />
          {sugestao}
        </p>
      )}

      {/* ── o que não é obrigatório fica recolhido (§54 do PDF) ────── */}
      <div>
        <button
          type="button"
          className="botao-texto"
          aria-expanded={maisOpcoes}
          onClick={() => setMaisOpcoes((v) => !v)}
        >
          <Icone nome={maisOpcoes ? 'recolher' : 'expandir'} tamanho={16} />
          {maisOpcoes ? 'Menos opções' : 'Mais opções'}
        </button>
      </div>

      {maisOpcoes && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--e-4)' }}>
          {modo === 'tarefa' && (
            <>
              <div>
                <FileiraDeEscolhas
                  rotulo="Importância"
                  valor={importancia}
                  aoEscolher={setImportancia}
                  opcoes={IMPORTANCIAS}
                />
                <p className="campo-dica">Quanto isso importa para você?</p>
              </div>
              <div>
                <FileiraDeEscolhas
                  rotulo="Gravidade"
                  valor={gravidade}
                  aoEscolher={setGravidade}
                  opcoes={GRAVIDADES}
                />
                <p className="campo-dica">O que acontece se você não fizer?</p>
              </div>

              <SeletorDeCategoria
                categorias={categorias}
                escolhida={categoriaId}
                aoEscolher={setCategoriaId}
              />

              <EditorDeTags tags={tags} aoMudar={setTags} sugestoes={sugestoesDeTag} />

              <SeletorDeRepeticao valor={recorrencia} aoMudar={setRecorrencia} temData={Boolean(data)} />
            </>
          )}
          <div className="campo">
            <label className="campo-rotulo" htmlFor="campo-descricao">
              Detalhes
            </label>
            <textarea
              id="campo-descricao"
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Alguma coisa que você não quer esquecer"
            />
          </div>
        </div>
      )}

      {erros.length > 0 && (
        <ul className="campo-erro" style={{ display: 'grid', gap: 'var(--e-1)' }}>
          {erros.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}

      <div style={{ display: 'flex', gap: 'var(--e-3)', justifyContent: 'flex-end' }}>
        <Botao aparencia="discreto" onClick={aoCancelar}>
          Cancelar
        </Botao>
        <Botao aparencia="principal" type="submit" disabled={precisaDecidirConflito}>
          {modo === 'compromisso' ? 'Criar compromisso' : 'Criar tarefa'}
        </Botao>
      </div>

      {data && escolhaDeDia === 'outro' && (
        <p className="campo-dica">{formatarDataCompleta(dataLivre as Data)}</p>
      )}
    </form>
  );
}

/** A prioridade que a tarefa TERIA, para a prévia. */
export function previaDePrioridade(tarefa: Tarefa, hoje: Data) {
  return calcularPrioridade(tarefa, hoje);
}
