import { describe, it, expect } from 'vitest';
import {
  normalizarTexto,
  normalizarTextoLongo,
  normalizarHora,
  normalizarTag,
  validarTitulo,
  validarData,
  validarHora,
  validarDuracao,
  validarDataNascimento,
  validarNome,
  validarTags,
  validarTarefa,
  validarEvento,
  validarIntervalo,
  LIMITES,
} from '@nucleo/validacao';

const HOJE = '2026-08-14';

/** Escritos por código, para o fonte deste arquivo continuar sendo texto. */
const LARGURA_ZERO = String.fromCharCode(0x200b);
const BOM = String.fromCharCode(0xfeff);
const CONTROLE = String.fromCharCode(7);

describe('normalização — aceitar entrada humana, não brigar com ela', () => {
  it('apara e colapsa espaço', () => {
    expect(normalizarTexto('  Estudar   para   a prova  ')).toBe('Estudar para a prova');
    expect(normalizarTexto('linha um\nlinha dois')).toBe('linha um linha dois');
  });

  it('tira o que é invisível e quebraria a busca depois', () => {
    expect(normalizarTexto(`pro${LARGURA_ZERO}va`)).toBe('prova');
    expect(normalizarTexto(`${BOM}Prova`)).toBe('Prova');
    expect(normalizarTexto(`Pro${CONTROLE}va`)).toBe('Prova');
  });

  it('não estraga acento nem emoji', () => {
    expect(normalizarTexto('Revisão de Anatomia 🎓')).toBe('Revisão de Anatomia 🎓');
  });

  it('texto longo mantém parágrafo, mas não deixa acumular linha em branco', () => {
    expect(normalizarTextoLongo('um\n\n\n\ndois')).toBe('um\n\ndois');
    expect(normalizarTextoLongo('um\r\ndois')).toBe('um\ndois');
    expect(normalizarTextoLongo('  um  \n  dois  ')).toBe('um\ndois');
  });
});

describe('horário escrito do jeito que a pessoa digita', () => {
  it('aceita as formas comuns', () => {
    expect(normalizarHora('9:5')).toBe('09:05');
    expect(normalizarHora('19:30')).toBe('19:30');
    expect(normalizarHora('19h30')).toBe('19:30');
    expect(normalizarHora('19h')).toBe('19:00');
    expect(normalizarHora('19')).toBe('19:00');
    expect(normalizarHora('0930')).toBe('09:30');
    expect(normalizarHora(' 8 h ')).toBe('08:00');
  });

  it('recusa o que não é horário', () => {
    for (const ruim of ['25:00', '12:61', 'meio-dia', '', 'abc', '99']) {
      expect(normalizarHora(ruim), ruim).toBeNull();
    }
  });
});

describe('tags', () => {
  it('normaliza para minúscula com hífen, sem o #', () => {
    expect(normalizarTag('#Faculdade')).toBe('faculdade');
    expect(normalizarTag('  Prova Final ')).toBe('prova-final');
  });

  it('remove repetida e limita a quantidade', () => {
    const r = validarTags(['#prova', 'Prova', 'prova']);
    expect(r.ok && r.valor).toEqual(['prova']);
    const demais = validarTags(Array.from({ length: 25 }, (_, i) => `t${i}`));
    expect(demais.ok).toBe(false);
  });
});

describe('título', () => {
  it('exige alguma coisa escrita', () => {
    expect(validarTitulo('').ok).toBe(false);
    expect(validarTitulo('    ').ok).toBe(false);
    expect(validarTitulo(LARGURA_ZERO).ok).toBe(false);
  });

  it('aceita e já devolve normalizado', () => {
    const r = validarTitulo('  Estudar   Fisiologia  ');
    expect(r.ok && r.valor).toBe('Estudar Fisiologia');
  });

  it('recusa o que não cabe', () => {
    expect(validarTitulo('x'.repeat(LIMITES.titulo + 1)).ok).toBe(false);
    expect(validarTitulo('x'.repeat(LIMITES.titulo)).ok).toBe(true);
  });
});

describe('data, horário e duração', () => {
  it('data que não existe é recusada, com mensagem humana', () => {
    const r = validarData('2027-02-29');
    expect(r.ok).toBe(false);
    expect(!r.ok && r.erro).toBe('Essa data não existe.');
  });

  it('campo vazio é ausência, não erro', () => {
    expect(validarData('')).toEqual({ ok: true, valor: undefined });
    expect(validarHora(undefined)).toEqual({ ok: true, valor: undefined });
    expect(validarDuracao('')).toEqual({ ok: true, valor: undefined });
  });

  it('duração aceita número e texto, e arredonda', () => {
    expect(validarDuracao(90)).toEqual({ ok: true, valor: 90 });
    expect(validarDuracao('90')).toEqual({ ok: true, valor: 90 });
    expect(validarDuracao('1,5')).toEqual({ ok: true, valor: 2 });
  });

  it('duração impossível é recusada com explicação', () => {
    expect(validarDuracao(0).ok).toBe(false);
    expect(validarDuracao(-30).ok).toBe(false);
    expect(validarDuracao('abc').ok).toBe(false);
    const longa = validarDuracao(25 * 60);
    expect(longa.ok).toBe(false);
    expect(!longa.ok && longa.erro).toContain('Quebre em partes');
  });
});

describe('data de nascimento (§26 do PDF)', () => {
  it('aceita uma data real do passado', () => {
    expect(validarDataNascimento('1999-03-22', HOJE)).toEqual({ ok: true, valor: '1999-03-22' });
  });

  it('recusa data futura', () => {
    const r = validarDataNascimento('2027-01-01', HOJE);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.erro).toContain('futuro');
  });

  it('hoje não é futuro', () => {
    expect(validarDataNascimento(HOJE, HOJE).ok).toBe(true);
  });

  it('aceita 29 de fevereiro de ano bissexto e recusa de ano comum', () => {
    expect(validarDataNascimento('2000-02-29', HOJE).ok).toBe(true);
    expect(validarDataNascimento('2001-02-29', HOJE).ok).toBe(false);
  });

  it('pede conferência quando o ano é implausível', () => {
    expect(validarDataNascimento('1880-01-01', HOJE).ok).toBe(false);
  });

  it('e continua opcional — o §50 do PDF diz para não obrigar', () => {
    expect(validarDataNascimento(undefined, HOJE)).toEqual({ ok: true, valor: undefined });
    expect(validarDataNascimento('', HOJE)).toEqual({ ok: true, valor: undefined });
  });
});

describe('nome', () => {
  it('pergunta de um jeito humano quando falta', () => {
    const r = validarNome('   ');
    expect(!r.ok && r.erro).toBe('Como você quer ser chamada?');
  });

  it('aceita nome com acento', () => {
    expect(validarNome('Marina Alves')).toEqual({ ok: true, valor: 'Marina Alves' });
  });
});

describe('o formulário inteiro', () => {
  it('devolve TODOS os problemas de uma vez, não um por vez', () => {
    const r = validarTarefa({ titulo: '', data: '2026-13-01', duracaoMin: -5 });
    expect(r.ok).toBe(false);
    expect(r.erros).toHaveLength(3);
  });

  it('caminho feliz devolve tudo já normalizado', () => {
    const r = validarTarefa({
      titulo: '  Estudar  Fisiologia ',
      data: '2026-08-15',
      horario: '19h30',
      duracaoMin: '120',
      importancia: 'alta',
      gravidade: 'critica',
      tags: ['#Prova', 'prova'],
    });
    expect(r.ok).toBe(true);
    expect(r.ok && r.valor).toEqual({
      titulo: 'Estudar Fisiologia',
      data: '2026-08-15',
      horario: '19:30',
      duracaoMin: 120,
      importancia: 'alta',
      gravidade: 'critica',
      tags: ['prova'],
    });
  });

  it('recusa valor de escala que não existe — entrada de fora não é confiável', () => {
    expect(validarTarefa({ titulo: 'x', importancia: 'altíssima' }).ok).toBe(false);
    expect(validarTarefa({ titulo: 'x', gravidade: 'catastrofica' }).ok).toBe(false);
    expect(validarTarefa({ titulo: 'x', prioridadeManual: 'maxima' }).ok).toBe(false);
  });

  it('horário sem dia é recusado em vez de adivinhar "hoje"', () => {
    const r = validarTarefa({ titulo: 'x', horario: '19:00' });
    expect(r.ok).toBe(false);
    expect(r.erros).toContain('Escolha o dia antes do horário.');
  });

  it('compromisso exige dia e horário; tarefa não', () => {
    expect(validarTarefa({ titulo: 'Ler o capítulo' }).ok).toBe(true);
    const ev = validarEvento({ titulo: 'Aula' });
    expect(ev.ok).toBe(false);
    expect(ev.erros).toContain('Um compromisso precisa de dia.');
    expect(ev.erros).toContain('Um compromisso precisa de horário.');
    expect(validarEvento({ titulo: 'Aula', data: HOJE, horario: '08:00' }).ok).toBe(true);
  });

  it('o texto que a pessoa escreveu não é mutilado por sanitização', () => {
    // o React escapa na saída; corromper o dado na entrada seria pior
    const r = validarTarefa({ titulo: 'Ler <Anatomia & Fisiologia>' });
    expect(r.ok && r.valor.titulo).toBe('Ler <Anatomia & Fisiologia>');
  });
});

describe('intervalo de silêncio', () => {
  it('aceita o que cruza a meia-noite', () => {
    expect(validarIntervalo('22:00', '07:00')).toEqual({
      ok: true, valor: { inicio: '22:00', fim: '07:00' },
    });
  });

  it('aceita escrito de forma solta', () => {
    expect(validarIntervalo('22h', '7h')).toEqual({
      ok: true, valor: { inicio: '22:00', fim: '07:00' },
    });
  });

  it('recusa início igual ao fim, que silenciaria nada ou tudo', () => {
    expect(validarIntervalo('22:00', '22:00').ok).toBe(false);
  });
});
