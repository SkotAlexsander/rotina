/**
 * A única linguagem de ícones do produto — §9 e §34 do material.
 *
 * Traçado aberto, 24×24, espessura 1.8, sem preenchimento. Herda a cor do
 * texto por `currentColor` e escala com a tipografia, que é exatamente o que
 * emoji NÃO faz: emoji muda de desenho por sistema operacional, não obedece ao
 * tema e não tem estado. Por isso o §10 do 03 o proíbe na estrutura.
 */

export type NomeIcone =
  | 'inicio' | 'tarefas' | 'agenda' | 'perfil' | 'mais'
  | 'inbox' | 'projetos' | 'foco' | 'conquistas' | 'estatisticas'
  | 'sino' | 'busca' | 'config' | 'ajustes'
  | 'sol' | 'lua' | 'sistema'
  | 'check' | 'x' | 'anterior' | 'proximo' | 'expandir' | 'recolher'
  | 'lapis' | 'lixeira' | 'relogio' | 'alerta' | 'info'
  | 'adiar' | 'repetir' | 'nota' | 'exportar' | 'importar' | 'estrela';

/** Só o miolo do `<svg>`: o invólucro é montado pelo componente. */
const DESENHOS: Record<NomeIcone, string> = {
  inicio: '<path d="M4 11.5 12 4l8 7.5"/><path d="M6 10.2V19a1 1 0 0 0 1 1h4v-6h2v6h4a1 1 0 0 0 1-1v-8.8"/>',
  tarefas: '<rect x="4" y="4" width="16" height="16" rx="4.5"/><path d="M8 12.3l2.6 2.6L16 9.3"/>',
  agenda: '<rect x="4" y="5.5" width="16" height="15" rx="2.5"/><path d="M4 10h16"/><path d="M8 3.5v3M16 3.5v3"/>',
  perfil: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  inbox: '<path d="M4 12h4l2 3h4l2-3h4"/><path d="M4 12V6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6"/><path d="M4 12v6a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-6"/>',
  projetos: '<path d="M4 7a1.5 1.5 0 0 1 1.5-1.5H9l2 2h7.5A1.5 1.5 0 0 1 20 9v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18Z"/>',
  foco: '<circle cx="12" cy="13" r="7.5"/><path d="M12 13V9"/><path d="M9.5 3h5"/>',
  conquistas: '<path d="M7 4h10v4a5 5 0 0 1-10 0Z"/><path d="M7 5H4.5A1.5 1.5 0 0 0 3 6.5 3.5 3.5 0 0 0 6.5 10H7"/><path d="M17 5h2.5A1.5 1.5 0 0 1 21 6.5 3.5 3.5 0 0 1 17.5 10H17"/><path d="M9 17.5h6"/><path d="M12 13v4.5"/><path d="M8 21h8"/>',
  estatisticas: '<path d="M4 20V4"/><path d="M4 20h16"/><path d="M8 20v-5M12.5 20v-9M17 20v-6"/>',
  sino: '<path d="M6 10a6 6 0 0 1 12 0c0 4 1.5 5.5 1.5 5.5h-15S6 14 6 10Z"/><path d="M10 18.5a2 2 0 0 0 4 0"/>',
  busca: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
  config: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.2M12 18.8V21M4.2 7.5l1.9 1.1M17.9 15.4l1.9 1.1M4.2 16.5l1.9-1.1M17.9 8.6l1.9-1.1"/>',
  ajustes: '<path d="M5 7h14M5 12h14M5 17h14"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="9" cy="17" r="2"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  lua: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z"/>',
  sistema: '<rect x="3.5" y="5" width="17" height="12" rx="2"/><path d="M8 20h8M12 17v3"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  anterior: '<path d="M14.5 5l-7 7 7 7"/>',
  proximo: '<path d="M9.5 5l7 7-7 7"/>',
  expandir: '<path d="M6 9.5l6 6 6-6"/>',
  recolher: '<path d="M6 14.5l6-6 6 6"/>',
  lapis: '<path d="M4 20h4l10-10a2.1 2.1 0 0 0-3-3L5 17Z"/><path d="M14.5 6.5l3 3"/>',
  lixeira: '<path d="M4.5 6.5h15"/><path d="M9 6.5V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v1.5"/><path d="M6.5 6.5 7.5 20a1.5 1.5 0 0 0 1.5 1.4h6a1.5 1.5 0 0 0 1.5-1.4l1-13.5"/><path d="M10.5 10v7M13.5 10v7"/>',
  relogio: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5.3l3.3 2"/>',
  alerta: '<path d="M12 4.5 21 19H3Z"/><path d="M12 10v4"/><circle cx="12" cy="16.8" r=".6" fill="currentColor"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".7" fill="currentColor"/>',
  adiar: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 1.5"/><path d="M3.5 6.5 7 3.5"/>',
  repetir: '<path d="M4 11a7 7 0 0 1 12-4.9l2 2"/><path d="M20 13a7 7 0 0 1-12 4.9l-2-2"/><path d="M18 4v4.5h-4.5M6 20v-4.5h4.5"/>',
  nota: '<path d="M6 4h9l5 5v11a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z"/><path d="M14 4v5h5"/><path d="M8 13h8M8 16.5h5"/>',
  exportar: '<path d="M12 15V4"/><path d="M8 8l4-4 4 4"/><path d="M5 15v3.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V15"/>',
  importar: '<path d="M12 4v11"/><path d="M8 11l4 4 4-4"/><path d="M5 15v3.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V15"/>',
  estrela: '<path d="m12 4 2.4 5 5.6.8-4 4 1 5.6-5-2.7-5 2.7 1-5.6-4-4 5.6-.8Z"/>',
};

export interface PropsIcone {
  nome: NomeIcone;
  /** em px. O padrão acompanha o corpo do texto. */
  tamanho?: number;
  /**
   * Descrição para leitor de tela. **Ausente = decorativo**, e o ícone é
   * escondido da tecnologia assistiva — que é o certo quando há texto ao lado.
   * Repetir em voz alta o que já está escrito atrapalha em vez de ajudar.
   */
  rotulo?: string;
  className?: string;
}

export function Icone({ nome, tamanho = 20, rotulo, className }: PropsIcone) {
  const decorativo = rotulo === undefined;

  /*
   * Guarda de tempo de execução.
   *
   * O tipo `NomeIcone` só existe na compilação. Se um nome desconhecido chegar
   * aqui em tempo de execução — dado importado, refatoração mal feita — o
   * `DESENHOS[nome]` seria `undefined`, e o certo é não desenhar nada em vez de
   * jogar `undefined` dentro do `__html`.
   */
  const desenho = DESENHOS[nome];
  if (!desenho) return null;

  return (
    <svg
      className={className}
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={decorativo || undefined}
      role={decorativo ? undefined : 'img'}
      aria-label={rotulo}
      focusable="false"
      style={{ flexShrink: 0 }}
      // o conteúdo vem de uma tabela fixa neste arquivo — nada de fora entra aqui
      dangerouslySetInnerHTML={{ __html: desenho }}
    />
  );
}
