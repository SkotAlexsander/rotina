import { describe, it, expect } from 'vitest';
import {
  avaliar,
  mesclar,
  deveEntregarAgora,
  paraCentral,
  naoLidas,
  agruparPorPeriodo,
  adiarNotificacao,
  sugerirLembrete,
  type Candidata,
} from '@nucleo/notificacoes';
import type { Notificacao } from '@nucleo/tipos';
import { paraInstante } from '@nucleo/datas';
import { estado, perfil, tarefa, evento, em } from './ajudantes';

const HOJE = '2026-08-14';
const chaves = (cs: Candidata[]) => cs.map((c) => c.chave);
const tipos = (cs: Candidata[]) => cs.map((c) => c.tipo);

let n = 0;
const novoId = () => `n${++n}`;
const comId = (c: Candidata): Notificacao => ({ ...c, id: novoId() });

describe('a regra que manda em tudo: não incomodar à toa (§20.15)', () => {
  it('dia vazio não gera notificação nenhuma', () => {
    expect(avaliar({ estado: estado(), agora: em(HOJE, '10:00') })).toEqual([]);
  });

  it('tarefa comum, sem prazo e sem gravidade, não vira aviso', () => {
    const e = estado({ tarefas: [tarefa({ titulo: 'Organizar gaveta' })] });
    expect(avaliar({ estado: e, agora: em(HOJE, '10:00') })).toEqual([]);
  });

  it('prazo que vence amanhã só vira aviso se a tarefa importar', () => {
    const boba = estado({ tarefas: [tarefa({ data: '2026-08-15' })] });
    expect(tipos(avaliar({ estado: boba, agora: em(HOJE, '10:00') }))).not.toContain('prazo');

    const importa = estado({ tarefas: [tarefa({ data: '2026-08-15', gravidade: 'critica' })] });
    expect(tipos(avaliar({ estado: importa, agora: em(HOJE, '10:00') }))).toContain('prazo');
  });
});

describe('compromisso chegando', () => {
  it('avisa 30 minutos antes, com o tempo que falta', () => {
    const e = estado({ eventos: [evento({ titulo: 'Aula de Anatomia', data: HOJE, horaInicio: '19:00' })] });
    const c = avaliar({ estado: e, agora: em(HOJE, '18:35') });
    expect(c).toHaveLength(1);
    expect(c[0]?.titulo).toBe('Aula de Anatomia');
    expect(c[0]?.mensagem).toBe('Começa em 25 min, às 19:00.');
  });

  it('não avisa cedo demais nem depois de começar', () => {
    const e = estado({ eventos: [evento({ data: HOJE, horaInicio: '19:00' })] });
    expect(avaliar({ estado: e, agora: em(HOJE, '18:00') })).toHaveLength(0);
    expect(avaliar({ estado: e, agora: em(HOJE, '19:05') })).toHaveLength(0);
  });

  it('respeita o interruptor de compromissos nas configurações', () => {
    const p = perfil();
    p.configNotificacoes.compromissos = false;
    const e = estado({ perfil: p, eventos: [evento({ data: HOJE, horaInicio: '19:00' })] });
    expect(avaliar({ estado: e, agora: em(HOJE, '18:40') })).toHaveLength(0);
  });
});

describe('atraso — útil e neutro, nunca culpado (§20.7 e §44 do PDF)', () => {
  const atrasada = (t: string) => tarefa({ titulo: t, data: '2026-08-10' });

  it('avisa uma vez por tarefa, por dia', () => {
    const e = estado({ tarefas: [atrasada('Trabalho')] });
    const c = avaliar({ estado: e, agora: em(HOJE, '10:00') });
    expect(chaves(c)).toContain(`atraso:${e.tarefas[0]!.id}:${HOJE}`);
  });

  it('a partir de três, agrupa em vez de disparar uma por uma (§20.13)', () => {
    const e = estado({ tarefas: [atrasada('a'), atrasada('b'), atrasada('c'), atrasada('d')] });
    const atrasos = avaliar({ estado: e, agora: em(HOJE, '10:00') }).filter((c) => c.tipo === 'atraso');
    expect(atrasos).toHaveLength(1);
    expect(atrasos[0]?.titulo).toBe('4 tarefas passaram do prazo');
  });

  it('não usa linguagem que faça a pessoa se sentir mal', () => {
    const e = estado({ tarefas: [atrasada('Trabalho')] });
    const texto = avaliar({ estado: e, agora: em(HOJE, '10:00') })
      .map((c) => `${c.titulo} ${c.mensagem}`).join(' ');
    expect(texto).not.toMatch(/falhou|perdeu|demais|deveria ter|esqueceu/i);
    expect(texto).toMatch(/reagendar|organizar|manter/i);
  });
});

describe('acúmulo e conflito', () => {
  it('dia cheio vira um aviso só, com o número e a oferta de ajuda', () => {
    const tarefas = Array.from({ length: 11 }, (_, i) =>
      tarefa({ titulo: `t${i}`, data: HOJE, gravidade: i < 3 ? 'critica' : undefined }));
    const c = avaliar({ estado: estado({ tarefas }), agora: em(HOJE, '10:00') })
      .filter((x) => x.tipo === 'acumulo');
    expect(c).toHaveLength(1);
    expect(c[0]?.mensagem).toContain('11 tarefas');
    expect(c[0]?.mensagem).toContain('3 delas são urgentes');
    expect(c[0]?.mensagem).toContain('organizar');
  });

  it('não destaca nada quando o destaque seria a lista inteira', () => {
    // toda tarefa com prazo hoje já pontua como "importante"; dizer
    // "11 são importantes" seria verdade inútil — e ruído, pelo §20.13
    const tarefas = Array.from({ length: 11 }, (_, i) => tarefa({ titulo: `t${i}`, data: HOJE }));
    const c = avaliar({ estado: estado({ tarefas }), agora: em(HOJE, '10:00') })
      .find((x) => x.tipo === 'acumulo');
    expect(c?.mensagem).toBe('Este dia está bastante cheio: 11 tarefas. Quer que eu ajude a organizar?');
  });

  it('avisa da sobreposição de horário', () => {
    const e = estado({
      eventos: [
        evento({ titulo: 'Aula', data: HOJE, horaInicio: '08:00', duracaoMin: 120 }),
        evento({ titulo: 'Reunião', data: HOJE, horaInicio: '09:00', duracaoMin: 60 }),
      ],
    });
    const c = avaliar({ estado: e, agora: em(HOJE, '07:00') }).filter((x) => x.tipo === 'conflito');
    expect(c).toHaveLength(1);
    expect(c[0]?.mensagem).toContain('Aula');
    expect(c[0]?.mensagem).toContain('Reunião');
  });

  it('a chave do conflito não depende da ordem do par', () => {
    const par = (a: string, b: string) =>
      estado({
        eventos: [
          evento({ id: a, data: HOJE, horaInicio: '08:00', duracaoMin: 120 }),
          evento({ id: b, data: HOJE, horaInicio: '09:00', duracaoMin: 60 }),
        ],
      });
    const k1 = avaliar({ estado: par('x', 'y'), agora: em(HOJE, '07:00') }).find((c) => c.tipo === 'conflito')?.chave;
    const k2 = avaliar({ estado: par('y', 'x'), agora: em(HOJE, '07:00') }).find((c) => c.tipo === 'conflito')?.chave;
    expect(k1).toBe(k2);
  });
});

describe('lembrete', () => {
  it('dispara quando chega a hora, e não antes', () => {
    const t = tarefa({
      titulo: 'Estudar',
      data: HOJE,
      horario: '19:00',
      lembretes: [{ id: 'l1', minutosAntes: 30, disparaEm: paraInstante(em(HOJE, '18:30')), status: 'agendado' }],
    });
    const e = estado({ tarefas: [t] });
    expect(avaliar({ estado: e, agora: em(HOJE, '18:00') }).some((c) => c.tipo === 'lembrete')).toBe(false);
    expect(avaliar({ estado: e, agora: em(HOJE, '18:30') }).some((c) => c.tipo === 'lembrete')).toBe(true);
  });

  it('concluir a tarefa cancela os lembretes dela (§20.12)', () => {
    const base = {
      titulo: 'Estudar', data: HOJE, horario: '19:00',
      lembretes: [{ id: 'l1', minutosAntes: 30, disparaEm: paraInstante(em(HOJE, '18:30')), status: 'agendado' as const }],
    };
    const aberta = estado({ tarefas: [tarefa(base)] });
    const feita = estado({ tarefas: [tarefa({ ...base, status: 'concluida' })] });
    expect(avaliar({ estado: aberta, agora: em(HOJE, '18:31') }).some((c) => c.tipo === 'lembrete')).toBe(true);
    expect(avaliar({ estado: feita, agora: em(HOJE, '18:31') }).some((c) => c.tipo === 'lembrete')).toBe(false);
  });
});

describe('aniversário (§27 do PDF)', () => {
  it('cumprimenta no dia, e só no dia', () => {
    // nascida em 22/03: o cumprimento cai em 22/03 de qualquer ano, e só nele
    const p = perfil({ nome: 'Marina', dataNascimento: '1999-03-22' });
    const e = estado({ perfil: p });
    const noDia = avaliar({ estado: e, agora: em('2026-03-22', '09:00') });
    expect(noDia[0]?.titulo).toBe('Feliz aniversário, Marina! 🎉');
    expect(avaliar({ estado: e, agora: em('2026-03-21', '09:00') })).toHaveLength(0);
  });

  it('data importante avisa nos dias de antecedência configurados', () => {
    const e = estado({
      datasImportantes: [{
        id: 'd1', titulo: 'Prova de Fisiologia', data: '2026-08-21', tipo: 'academica',
        anual: false, avisarDiasAntes: [0, 1, 7], notificar: true,
      }],
    });
    expect(avaliar({ estado: e, agora: em('2026-08-14', '09:00') })[0]?.mensagem).toBe('Em 7 dias.');
    expect(avaliar({ estado: e, agora: em('2026-08-20', '09:00') })[0]?.mensagem).toBe('É amanhã.');
    expect(avaliar({ estado: e, agora: em('2026-08-21', '09:00') })[0]?.mensagem).toBe('É hoje.');
    expect(avaliar({ estado: e, agora: em('2026-08-19', '09:00') })).toHaveLength(0);
  });
});

describe('resumo do fim do dia (§30)', () => {
  const comHorario = () => {
    const p = perfil();
    p.configNotificacoes.horaResumoDiario = '20:00';
    return p;
  };

  it('não aparece antes da hora', () => {
    const e = estado({ perfil: comHorario(), tarefas: [tarefa({ data: HOJE })] });
    expect(avaliar({ estado: e, agora: em(HOJE, '19:00') }).some((c) => c.tipo === 'resumo')).toBe(false);
  });

  it('comemora quando tudo foi feito', () => {
    const e = estado({
      perfil: comHorario(),
      tarefas: [tarefa({ data: HOJE, status: 'concluida' }), tarefa({ data: HOJE, status: 'concluida' })],
    });
    const r = avaliar({ estado: e, agora: em(HOJE, '20:30') }).find((c) => c.tipo === 'resumo');
    expect(r?.mensagem).toBe('Você concluiu todas as 2 tarefas de hoje.');
  });

  it('e conta sem drama quando sobrou', () => {
    const e = estado({
      perfil: comHorario(),
      tarefas: [tarefa({ data: HOJE, status: 'concluida' }), tarefa({ data: HOJE })],
    });
    const r = avaliar({ estado: e, agora: em(HOJE, '20:30') }).find((c) => c.tipo === 'resumo');
    expect(r?.mensagem).toBe('1 de 2 concluídas. Ficou uma para depois.');
  });
});

describe('sem duplicar — o §20.3 e o §20.13', () => {
  it('a mesma avaliação repetida não cria nada de novo', () => {
    const e = estado({ tarefas: [tarefa({ data: '2026-08-10' })] });
    const primeira = avaliar({ estado: e, agora: em(HOJE, '09:00') }).map(comId);
    const segunda = avaliar({ estado: e, agora: em(HOJE, '09:05') });
    const { criar } = mesclar(primeira, segunda, novoId);
    expect(criar).toHaveLength(0);
  });

  it('a notificação já lida também não volta', () => {
    const e = estado({ tarefas: [tarefa({ data: '2026-08-10' })] });
    const antigas = avaliar({ estado: e, agora: em(HOJE, '09:00') })
      .map(comId)
      .map((x) => ({ ...x, lidaEm: paraInstante(em(HOJE, '09:01')) }));
    const { criar } = mesclar(antigas, avaliar({ estado: e, agora: em(HOJE, '15:00') }), novoId);
    expect(criar).toHaveLength(0);
  });

  it('mas no dia seguinte o aviso de atraso volta, porque a chave leva a data', () => {
    const e = estado({ tarefas: [tarefa({ data: '2026-08-10' })] });
    const ontem = avaliar({ estado: e, agora: em('2026-08-14', '09:00') }).map(comId);
    const hoje = avaliar({ estado: e, agora: em('2026-08-15', '09:00') });
    expect(mesclar(ontem, hoje, novoId).criar).toHaveLength(1);
  });
});

describe('quando pode interromper', () => {
  const base = (over: Partial<Notificacao> = {}): Notificacao => ({
    id: 'x', tipo: 'lembrete', nivel: 'media', chave: 'k',
    titulo: 't', mensagem: 'm', agendadaPara: paraInstante(em(HOJE, '10:00')), ...over,
  });

  it('entrega quando chegou a hora', () => {
    const r = deveEntregarAgora(base(), { estado: estado(), agora: em(HOJE, '10:00') });
    expect(r.entregar).toBe(true);
  });

  it('não entrega antes da hora', () => {
    expect(deveEntregarAgora(base(), { estado: estado(), agora: em(HOJE, '09:00') }).entregar).toBe(false);
  });

  it('não entrega duas vezes', () => {
    const n = base({ entregueEm: paraInstante(em(HOJE, '10:00')) });
    expect(deveEntregarAgora(n, { estado: estado(), agora: em(HOJE, '11:00') }).entregar).toBe(false);
  });

  it('no silêncio, segura e diz quando volta (§20.9)', () => {
    const r = deveEntregarAgora(
      base({ agendadaPara: paraInstante(em(HOJE, '23:00')) }),
      { estado: estado(), agora: em(HOJE, '23:00') },
    );
    expect(r.entregar).toBe(false);
    expect(r.motivo).toBe('horário de silêncio');
    // silêncio 22:00→07:00: volta às 07:00 do dia seguinte
    expect(r.adiarPara).toBe(paraInstante(em('2026-08-15', '07:00')));
  });

  it('o que é crítico fura o silêncio', () => {
    const r = deveEntregarAgora(
      base({ nivel: 'critica', agendadaPara: paraInstante(em(HOJE, '23:00')) }),
      { estado: estado(), agora: em(HOJE, '23:00') },
    );
    expect(r.entregar).toBe(true);
  });

  it('no Modo Foco só passa o que é alto ou crítico (§20.8)', () => {
    const ctx = { estado: estado(), agora: em(HOJE, '10:00'), emModoFoco: true };
    expect(deveEntregarAgora(base({ nivel: 'baixa' }), ctx).entregar).toBe(false);
    expect(deveEntregarAgora(base({ nivel: 'media' }), ctx).entregar).toBe(false);
    expect(deveEntregarAgora(base({ nivel: 'alta' }), ctx).entregar).toBe(true);
    expect(deveEntregarAgora(base({ nivel: 'critica' }), ctx).entregar).toBe(true);
  });

  it('silenciar não é apagar: o que não tocou continua na central', () => {
    const n = base({ agendadaPara: paraInstante(em(HOJE, '23:00')) });
    expect(deveEntregarAgora(n, { estado: estado(), agora: em(HOJE, '23:00') }).entregar).toBe(false);
    expect(paraCentral([n], em(HOJE, '23:05'))).toHaveLength(1);
  });

  it('adiada não volta antes da hora', () => {
    const n = base({ adiadaPara: paraInstante(em(HOJE, '14:00')) });
    expect(deveEntregarAgora(n, { estado: estado(), agora: em(HOJE, '11:00') }).entregar).toBe(false);
    expect(deveEntregarAgora(n, { estado: estado(), agora: em(HOJE, '14:00') }).entregar).toBe(true);
  });
});

describe('a central (§20.11)', () => {
  const fazer = (chave: string, quando: Date, over: Partial<Notificacao> = {}): Notificacao => ({
    id: chave, tipo: 'lembrete', nivel: 'media', chave,
    titulo: chave, mensagem: '', agendadaPara: paraInstante(quando), ...over,
  });

  it('mostra da mais nova pra mais velha', () => {
    const lista = [
      fazer('velha', em('2026-08-12', '09:00')),
      fazer('nova', em(HOJE, '09:00')),
      fazer('media', em('2026-08-13', '09:00')),
    ];
    expect(paraCentral(lista, em(HOJE, '10:00')).map((n) => n.chave)).toEqual(['nova', 'media', 'velha']);
  });

  it('esconde o que ainda não venceu e o que foi dispensado', () => {
    const lista = [
      fazer('futura', em(HOJE, '23:00')),
      fazer('dispensada', em(HOJE, '08:00'), { dispensadaEm: paraInstante(em(HOJE, '08:01')) }),
      fazer('valida', em(HOJE, '08:00')),
    ];
    expect(paraCentral(lista, em(HOJE, '10:00')).map((n) => n.chave)).toEqual(['valida']);
  });

  it('conta só as não lidas', () => {
    const lista = [
      fazer('lida', em(HOJE, '08:00'), { lidaEm: paraInstante(em(HOJE, '08:30')) }),
      fazer('nova', em(HOJE, '09:00')),
    ];
    expect(naoLidas(lista, em(HOJE, '10:00')).map((n) => n.chave)).toEqual(['nova']);
  });

  it('agrupa em hoje, ontem e anteriores', () => {
    const lista = [
      fazer('a', em(HOJE, '09:00')),
      fazer('b', em('2026-08-13', '09:00')),
      fazer('c', em('2026-08-01', '09:00')),
    ];
    const g = agruparPorPeriodo(lista, em(HOJE, '10:00'));
    expect(g.hoje.map((n) => n.chave)).toEqual(['a']);
    expect(g.ontem.map((n) => n.chave)).toEqual(['b']);
    expect(g.anteriores.map((n) => n.chave)).toEqual(['c']);
  });

  it('adiar empurra pelo tempo escolhido, e "amanhã" cai às 8 da manhã', () => {
    const n = fazer('x', em(HOJE, '09:00'));
    expect(adiarNotificacao(n, 30, em(HOJE, '10:00')).adiadaPara).toBe(paraInstante(em(HOJE, '10:30')));
    expect(adiarNotificacao(n, null, em(HOJE, '22:00')).adiadaPara).toBe(paraInstante(em('2026-08-15', '08:00')));
  });
});

describe('lembretes que o sistema sugere (§20 e §20.1)', () => {
  it('oferece meia hora antes de algo importante com horário', () => {
    const s = sugerirLembrete({ titulo: 'Prova', data: HOJE, horario: '19:00' }, 'importante', false);
    expect(s?.minutosAntes).toBe(30);
    expect(s?.pergunta).toBe('Começa às 19:00. Quer ser lembrada às 18:30?');
  });

  it('uma hora antes quando é urgente', () => {
    const s = sugerirLembrete({ titulo: 'Prova', data: HOJE, horario: '19:00' }, 'urgente', false);
    expect(s?.pergunta).toBe('Começa às 19:00. Quer ser lembrada às 18:00?');
  });

  it('sem horário, oferece a véspera', () => {
    const s = sugerirLembrete({ titulo: 'Entregar trabalho', data: HOJE }, 'urgente', false);
    expect(s?.minutosAntes).toBe(1440);
  });

  it('cala a boca quando já tem lembrete, quando é banal, ou quando não tem data', () => {
    expect(sugerirLembrete({ titulo: 'x', data: HOJE, horario: '19:00' }, 'urgente', true)).toBeNull();
    expect(sugerirLembrete({ titulo: 'x', data: HOJE, horario: '19:00' }, 'normal', false)).toBeNull();
    expect(sugerirLembrete({ titulo: 'x' }, 'urgente', false)).toBeNull();
  });
});
