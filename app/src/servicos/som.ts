/**
 * Os sons do cronômetro.
 *
 * **Gerados por Web Audio, não tocados de arquivo.** Três motivos, e o
 * primeiro é o que decide:
 *
 * 1. **Nada é buscado na rede.** O app inteiro roda offline e não fala com
 *    servidor nenhum (ADR-002). Um `.mp3` de alarme viraria a única exceção —
 *    e ainda somaria peso ao pacote.
 * 2. Som sintetizado tem duração e volume exatos, sempre. Arquivo tem o
 *    silêncio de entrada de quem exportou, e o volume de quem masterizou.
 * 3. Dá para ouvir a prévia na hora de escolher, sem baixar nada.
 *
 * O tamanho disto tudo: zero byte de asset.
 */

import { SONS_DE_ALARME, type SomDeAlarme } from '@nucleo/tipos';

export const SONS = SONS_DE_ALARME;
export type NomeDoSom = SomDeAlarme;

export const ROTULO_DO_SOM: Record<NomeDoSom, string> = {
  sino: 'Sino',
  marimba: 'Marimba',
  gota: 'Gota',
  sussurro: 'Sussurro',
  nenhum: 'Nenhum (só vibrar)',
};

export const DESCRICAO_DO_SOM: Record<NomeDoSom, string> = {
  sino: 'Claro e curto. Chama a atenção sem assustar.',
  marimba: 'Três notas subindo. Alegre.',
  gota: 'Uma nota só, grave. Discreto.',
  sussurro: 'Ruído macio, quase um ar. Para quem estuda com gente por perto.',
  nenhum: 'Só a vibração do aparelho, quando houver.',
};

/** Uma nota: quando começa, que frequência, quanto dura, e quão alta. */
interface Nota {
  atrasoS: number;
  hz: number;
  duracaoS: number;
  volume: number;
  forma?: OscillatorType;
}

const RECEITAS: Record<Exclude<NomeDoSom, 'nenhum' | 'sussurro'>, Nota[]> = {
  // dó agudo e a quinta acima: intervalo que soa "resolvido", sem tensão
  sino: [
    { atrasoS: 0, hz: 880, duracaoS: 1.1, volume: 0.22 },
    { atrasoS: 0.02, hz: 1318.5, duracaoS: 0.9, volume: 0.1 },
    { atrasoS: 0.55, hz: 880, duracaoS: 1.0, volume: 0.16 },
  ],
  // dó–mi–sol, subindo: a cadência mais amigável que existe
  marimba: [
    { atrasoS: 0, hz: 523.25, duracaoS: 0.35, volume: 0.2, forma: 'triangle' },
    { atrasoS: 0.14, hz: 659.25, duracaoS: 0.35, volume: 0.2, forma: 'triangle' },
    { atrasoS: 0.28, hz: 783.99, duracaoS: 0.6, volume: 0.22, forma: 'triangle' },
  ],
  gota: [{ atrasoS: 0, hz: 392, duracaoS: 0.7, volume: 0.24, forma: 'sine' }],
};

let contexto: AudioContext | null = null;

/**
 * O contexto de áudio só nasce depois de um toque da pessoa.
 *
 * Todo navegador bloqueia som antes da primeira interação — e criar o contexto
 * cedo demais deixa ele "suspenso" para sempre, com o alarme falhando em
 * silêncio na hora que importa.
 */
function obterContexto(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Construtor =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Construtor) return null;
  contexto ??= new Construtor();
  if (contexto.state === 'suspended') void contexto.resume();
  return contexto;
}

function tocarNota(ctx: AudioContext, nota: Nota, inicio: number): void {
  const oscilador = ctx.createOscillator();
  const ganho = ctx.createGain();

  oscilador.type = nota.forma ?? 'sine';
  oscilador.frequency.setValueAtTime(nota.hz, inicio + nota.atrasoS);

  /*
   * A envoltória é o que separa "nota musical" de "bipe de micro-ondas":
   * ataque quase instantâneo e queda exponencial, como corda ou barra
   * percutida. Sem isso, o som corta seco e estala.
   */
  const t0 = inicio + nota.atrasoS;
  ganho.gain.setValueAtTime(0, t0);
  ganho.gain.linearRampToValueAtTime(nota.volume, t0 + 0.012);
  ganho.gain.exponentialRampToValueAtTime(0.0001, t0 + nota.duracaoS);

  oscilador.connect(ganho).connect(ctx.destination);
  oscilador.start(t0);
  oscilador.stop(t0 + nota.duracaoS + 0.05);
}

/** Ruído macio, para quem não pode fazer barulho na biblioteca. */
function tocarSussurro(ctx: AudioContext, inicio: number): void {
  const duracao = 1.2;
  const amostras = Math.floor(ctx.sampleRate * duracao);
  const buffer = ctx.createBuffer(1, amostras, ctx.sampleRate);
  const dados = buffer.getChannelData(0);

  // ruído rosa simplificado: mais grave que o branco, menos agressivo
  let anterior = 0;
  for (let i = 0; i < amostras; i++) {
    const branco = Math.random() * 2 - 1;
    anterior = (anterior + 0.02 * branco) / 1.02;
    dados[i] = anterior * 3.5;
  }

  const fonte = ctx.createBufferSource();
  fonte.buffer = buffer;

  const filtro = ctx.createBiquadFilter();
  filtro.type = 'lowpass';
  filtro.frequency.value = 900;

  const ganho = ctx.createGain();
  ganho.gain.setValueAtTime(0, inicio);
  ganho.gain.linearRampToValueAtTime(0.3, inicio + 0.25);
  ganho.gain.linearRampToValueAtTime(0, inicio + duracao);

  fonte.connect(filtro).connect(ganho).connect(ctx.destination);
  fonte.start(inicio);
  fonte.stop(inicio + duracao);
}

/**
 * Toca o som escolhido. Falhar aqui nunca pode derrubar nada — o cronômetro
 * já cumpriu o trabalho dele; o som é o acessório.
 */
export function tocar(nome: NomeDoSom): void {
  if (nome === 'nenhum') {
    vibrar();
    return;
  }
  try {
    const ctx = obterContexto();
    if (!ctx) return;
    const inicio = ctx.currentTime + 0.02;

    if (nome === 'sussurro') tocarSussurro(ctx, inicio);
    else for (const nota of RECEITAS[nome]) tocarNota(ctx, nota, inicio);

    vibrar();
  } catch {
    // navegador sem áudio, ou política que bloqueia: segue em silêncio
  }
}

/**
 * Vibração — o aviso que funciona no bolso, no silencioso e na biblioteca.
 *
 * Padrão curto-pausa-curto: distinguível de notificação de mensagem sem ser
 * um tremor longo.
 */
function vibrar(): void {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([120, 90, 120]);
    }
  } catch {
    // vibração é opcional em toda plataforma
  }
}

/** Prepara o áudio no primeiro toque da pessoa, para o alarme não falhar depois. */
export function despertarAudio(): void {
  try {
    obterContexto();
  } catch {
    // sem áudio disponível
  }
}
