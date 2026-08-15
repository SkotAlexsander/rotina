/**
 * A foto de perfil.
 *
 * Recorta no centro, reduz para 256×256 e guarda como JPEG em `data:` — dentro
 * do próprio banco, junto do resto do perfil.
 *
 * ── Por que reduzir, e por que isso não é detalhe ────────────────────────
 *
 * A foto que sai de uma câmera de celular tem 12 megapixels e pode passar de
 * 5 MB. Guardar o arquivo original significaria:
 *
 *   • estourar a cota do navegador com UMA foto;
 *   • fazer o backup `.json` pesar mais que todo o resto do aplicativo somado;
 *   • carregar 5 MB de imagem para desenhar um círculo de 56 pixels.
 *
 * 256×256 é o dobro do maior tamanho em que a foto aparece, o que cobre tela
 * retina, e dá cerca de 15 KB. O §46 do PDF pede atenção a imagens pesadas;
 * aqui a atenção é reduzir antes de guardar, não depois de reclamar.
 *
 * E, como todo o resto: **a foto não vai para lugar nenhum.** Fica no
 * aparelho, no mesmo banco das tarefas.
 */

/** Lado do quadrado guardado. O avatar maior na tela tem 56px; 256 cobre retina. */
export const LADO_DA_FOTO = 256;
const QUALIDADE = 0.82;

/** Acima disto, o arquivo nem é lido — provavelmente não é foto. */
export const TAMANHO_MAXIMO_BYTES = 20 * 1024 * 1024;

export type ResultadoDaFoto =
  | { ok: true; dataUrl: string; bytes: number }
  | { ok: false; erro: string };

export async function prepararFoto(arquivo: File): Promise<ResultadoDaFoto> {
  if (!arquivo.type.startsWith('image/')) {
    return { ok: false, erro: 'Esse arquivo não é uma imagem.' };
  }
  if (arquivo.size > TAMANHO_MAXIMO_BYTES) {
    return { ok: false, erro: 'Essa imagem é grande demais. Tente outra.' };
  }

  let bitmap: ImageBitmap | HTMLImageElement;
  try {
    bitmap = await carregar(arquivo);
  } catch {
    return { ok: false, erro: 'Não consegui abrir essa imagem.' };
  }

  const largura = 'width' in bitmap ? bitmap.width : 0;
  const altura = 'height' in bitmap ? bitmap.height : 0;
  if (!largura || !altura) return { ok: false, erro: 'Essa imagem parece vazia.' };

  const tela = document.createElement('canvas');
  tela.width = LADO_DA_FOTO;
  tela.height = LADO_DA_FOTO;
  const pincel = tela.getContext('2d');
  if (!pincel) return { ok: false, erro: 'Este navegador não consegue processar a imagem.' };

  /*
   * Recorte quadrado pelo centro.
   *
   * Encolher a foto inteira para um quadrado a esmagaria — rosto achatado é o
   * defeito clássico de avatar. Recortar o maior quadrado central preserva a
   * proporção, e o centro é onde a pessoa quase sempre está.
   */
  const lado = Math.min(largura, altura);
  const origemX = (largura - lado) / 2;
  const origemY = (altura - lado) / 2;

  pincel.imageSmoothingEnabled = true;
  pincel.imageSmoothingQuality = 'high';
  pincel.drawImage(
    bitmap as CanvasImageSource,
    origemX,
    origemY,
    lado,
    lado,
    0,
    0,
    LADO_DA_FOTO,
    LADO_DA_FOTO,
  );

  if ('close' in bitmap && typeof bitmap.close === 'function') bitmap.close();

  const dataUrl = tela.toDataURL('image/jpeg', QUALIDADE);
  // 3/4 é a razão de bytes por caractere do base64
  const bytes = Math.round((dataUrl.length - dataUrl.indexOf(',') - 1) * 0.75);
  return { ok: true, dataUrl, bytes };
}

function carregar(arquivo: File): Promise<ImageBitmap | HTMLImageElement> {
  /*
   * `createImageBitmap` decodifica fora da linha principal — a tela não
   * congela ao escolher uma foto grande. Onde não existe, cai no `<img>`.
   */
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(arquivo);
  }
  return new Promise((resolver, rejeitar) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolver(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      rejeitar(new Error('falha ao decodificar'));
    };
    img.src = url;
  });
}
