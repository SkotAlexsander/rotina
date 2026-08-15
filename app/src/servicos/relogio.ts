/**
 * O relógio.
 *
 * Este é o **único** lugar do aplicativo que chama `new Date()` sem argumento.
 * Todo o núcleo recebe o instante como parâmetro — é o que permite testar
 * "o que acontece na virada da meia-noite" e "no dia do aniversário" sem mexer
 * no relógio da máquina.
 *
 * Ter um só ponto de leitura também resolve um problema prático: uma aba
 * aberta desde ontem precisa perceber que virou o dia. Sem isso, a tela "Hoje"
 * continua mostrando ontem até alguém recarregar.
 */

export interface Relogio {
  agora(): Date;
  /** Avisa a cada tique. Devolve a função que cancela. */
  aoTicar(ouvinte: (agora: Date) => void): () => void;
}

/** Um minuto: é a menor unidade que a interface mostra. */
export const INTERVALO_TIQUE_MS = 60_000;

export function criarRelogio(intervaloMs = INTERVALO_TIQUE_MS): Relogio {
  const ouvintes = new Set<(agora: Date) => void>();
  let temporizador: ReturnType<typeof setInterval> | null = null;

  const avisar = () => {
    const agora = new Date();
    for (const o of ouvintes) o(agora);
  };

  const ligar = () => {
    if (temporizador !== null) return;
    /*
     * Alinha o primeiro tique com a virada do minuto do relógio. Sem isso, um
     * app aberto às 10:00:59 só perceberia 10:01 quase um minuto depois — e a
     * virada da meia-noite chegaria atrasada, que é onde isso dói.
     */
    const msAteOProximoMinuto = intervaloMs - (Date.now() % intervaloMs);
    const primeiro = setTimeout(() => {
      avisar();
      temporizador = setInterval(avisar, intervaloMs);
    }, msAteOProximoMinuto);
    temporizador = primeiro as unknown as ReturnType<typeof setInterval>;
  };

  const desligar = () => {
    if (temporizador !== null) {
      clearInterval(temporizador);
      clearTimeout(temporizador);
      temporizador = null;
    }
  };

  /*
   * O navegador estrangula temporizador de aba escondida — e no celular pode
   * congelar de vez. Voltar para a aba tem que recalcular na hora, senão a
   * pessoa vê o estado de horas atrás.
   */
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') avisar();
    });
  }

  return {
    agora: () => new Date(),
    aoTicar(ouvinte) {
      ouvintes.add(ouvinte);
      ligar();
      return () => {
        ouvintes.delete(ouvinte);
        if (ouvintes.size === 0) desligar();
      };
    },
  };
}

export const relogio = criarRelogio();

/** Gera identificador. Isolado aqui porque `randomUUID` não existe em todo lugar. */
export function novoId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  /*
   * Reserva para contexto sem `randomUUID` (http sem TLS, navegador antigo).
   * Nunca `Date.now()` sozinho: dois itens criados no mesmo milissegundo
   * receberiam o mesmo id — foi um dos defeitos achados no protótipo.
   */
  const aleatorio = () => Math.floor(Math.random() * 0x100000000).toString(16).padStart(8, '0');
  return `${Date.now().toString(16)}-${aleatorio()}-${aleatorio()}`;
}
