/**
 * Categoria e tags — §36 do PDF.
 *
 * Duas formas de organizar que servem a coisas diferentes, e misturá-las é o
 * erro comum:
 *
 *   CATEGORIA  uma só por tarefa, de uma lista curta e estável. Responde
 *              "de que área é isso?" — e é o que faz a estatística "onde meu
 *              tempo foi" dizer alguma coisa útil.
 *   TAG        quantas quiser, livres, criadas na hora. Responde "que assunto
 *              é este?" — #cardio, #prova2, #resumir.
 *
 * A tela mostra as duas juntas, mas nunca finge que são a mesma coisa.
 */

import { useMemo, useState } from 'react';
import type { Categoria } from '@nucleo/tipos';
import { normalizarTag, LIMITES } from '@nucleo/validacao';
import { Icone } from '@ui/icones/Icone';
import './Categorias.css';

export function SeletorDeCategoria({
  categorias,
  escolhida,
  aoEscolher,
}: {
  categorias: Categoria[];
  escolhida: string | undefined;
  aoEscolher: (id: string | undefined) => void;
}) {
  if (categorias.length === 0) return null;

  return (
    <div className="campo">
      <span className="campo-rotulo" id="rotulo-categoria">
        Categoria
      </span>
      <div className="fileira-escolhas" role="group" aria-labelledby="rotulo-categoria">
        {categorias.map((c) => (
          <button
            key={c.id}
            type="button"
            className="escolha"
            aria-pressed={escolhida === c.id}
            /* tocar de novo na escolhida desmarca: sem categoria é resposta válida */
            onClick={() => aoEscolher(escolhida === c.id ? undefined : c.id)}
          >
            {c.nome}
          </button>
        ))}
      </div>
    </div>
  );
}

export function EditorDeTags({
  tags,
  aoMudar,
  /** as tags que já existem no aplicativo, para sugerir em vez de fazer digitar */
  sugestoes,
}: {
  tags: string[];
  aoMudar: (novas: string[]) => void;
  sugestoes: string[];
}) {
  const [rascunho, setRascunho] = useState('');

  const disponiveis = useMemo(
    () => sugestoes.filter((s) => !tags.includes(s)).slice(0, 8),
    [sugestoes, tags],
  );

  const acrescentar = (bruta: string) => {
    const limpa = normalizarTag(bruta);
    if (!limpa || tags.includes(limpa)) {
      setRascunho('');
      return;
    }
    if (tags.length >= LIMITES.tagsPorItem) return;
    aoMudar([...tags, limpa]);
    setRascunho('');
  };

  return (
    <div className="campo">
      <span className="campo-rotulo">Tags</span>

      {tags.length > 0 && (
        <ul className="tags-escolhidas">
          {tags.map((t) => (
            <li key={t}>
              <span className="tag">
                #{t}
                <button
                  type="button"
                  onClick={() => aoMudar(tags.filter((x) => x !== t))}
                  aria-label={`Tirar a tag ${t}`}
                >
                  <Icone nome="x" tamanho={13} />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="tags-entrada">
        <label className="apenas-leitor" htmlFor="tag-nova">
          Escrever uma tag
        </label>
        <input
          id="tag-nova"
          value={rascunho}
          onChange={(e) => setRascunho(e.target.value)}
          onKeyDown={(e) => {
            /*
             * Enter e vírgula acrescentam. O Enter NÃO pode enviar o
             * formulário aqui — quem está escrevendo uma tag ainda não terminou
             * de preencher a tarefa.
             */
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              acrescentar(rascunho);
            }
            if (e.key === 'Backspace' && rascunho === '' && tags.length > 0) {
              aoMudar(tags.slice(0, -1));
            }
          }}
          placeholder="cardio, prova2…"
          maxLength={LIMITES.tag}
          autoComplete="off"
        />
        <button
          type="button"
          className="botao botao-secundario"
          onClick={() => acrescentar(rascunho)}
          disabled={!normalizarTag(rascunho)}
        >
          Pôr
        </button>
      </div>

      {disponiveis.length > 0 && (
        <div className="tags-sugestoes">
          <span className="campo-dica">Já usadas:</span>
          {disponiveis.map((s) => (
            <button key={s} type="button" className="tag tag-sugestao" onClick={() => acrescentar(s)}>
              #{s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Todas as tags já usadas no aplicativo, da mais frequente para a menos. */
export function tagsUsadas(tarefas: { tags: string[] }[]): string[] {
  const contagem = new Map<string, number>();
  for (const t of tarefas) {
    for (const tag of t.tags) contagem.set(tag, (contagem.get(tag) ?? 0) + 1);
  }
  return [...contagem.entries()].sort((a, b) => b[1] - a[1]).map(([tag]) => tag);
}
