/**
 * As notas presas a uma tarefa ou projeto.
 *
 * O §34 do PDF diz que nota pode ser solta ou vinculada. Vinculada é a que
 * importa na hora de FAZER: o link da aula gravada dentro da tarefa "assistir
 * a aula", a bibliografia dentro do projeto do TCC.
 *
 * Uma nota guardada numa gaveta separada, que ela precisa lembrar de abrir, é
 * uma nota que não vai ser lida.
 */

import { useState } from 'react';
import { useApp } from '@estado/AppContext';
import { EditorDeNota } from '@telas/Notas';
import { Folha } from './Folha';
import { Icone } from '@ui/icones/Icone';
import '@telas/Notas.css';

export function NotasDoItem({
  tarefaId,
  projetoId,
}: {
  tarefaId?: string;
  projetoId?: string;
}) {
  const { estado } = useApp();
  const [criando, setCriando] = useState(false);
  const [editando, setEditando] = useState<string | null>(null);

  const minhas = estado.notas.filter((n) =>
    tarefaId ? n.tarefaId === tarefaId : projetoId ? n.projetoId === projetoId : false,
  );
  const notaEmEdicao = minhas.find((n) => n.id === editando) ?? null;

  return (
    <div className="detalhe-lembretes">
      <p className="campo-rotulo">Notas {minhas.length > 0 && `(${minhas.length})`}</p>

      {minhas.length > 0 && (
        <div className="notas-anexadas">
          {minhas.map((n) => (
            <button
              key={n.id}
              type="button"
              className="nota-anexada"
              onClick={() => setEditando(n.id)}
            >
              <Icone nome="nota" tamanho={15} />
              <span>{n.texto}</span>
            </button>
          ))}
        </div>
      )}

      <button type="button" className="botao-texto" onClick={() => setCriando(true)}>
        <Icone nome="mais" tamanho={15} />
        {minhas.length === 0 ? 'Escrever uma nota' : 'Outra nota'}
      </button>

      <Folha aberta={criando} aoFechar={() => setCriando(false)} titulo="Nova nota">
        <EditorDeNota
          {...(tarefaId ? { tarefaId } : {})}
          {...(projetoId ? { projetoId } : {})}
          aoFechar={() => setCriando(false)}
        />
      </Folha>

      <Folha aberta={notaEmEdicao !== null} aoFechar={() => setEditando(null)} titulo="Nota">
        {notaEmEdicao && (
          <EditorDeNota nota={notaEmEdicao} aoFechar={() => setEditando(null)} />
        )}
      </Folha>
    </div>
  );
}
