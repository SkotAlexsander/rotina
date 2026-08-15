import { describe, it, expect } from 'vitest';
import {
  calcularPrioridade,
  ordenarPorPrioridade,
  sugestaoDePrioridade,
  PESOS,
} from '@nucleo/prioridade';
import { tarefa } from './ajudantes';

const HOJE = '2026-08-14';

describe('os três conceitos são diferentes', () => {
  it('importância alta sozinha não faz uma tarefa ser urgente', () => {
    const p = calcularPrioridade(tarefa({ importancia: 'muito_alta' }), HOJE);
    expect(p.nota).toBe(PESOS.importancia.muito_alta);
    expect(p.nivel).toBe('importante');
  });

  it('gravidade pesa mais que importância — é a pergunta que dói', () => {
    const importante = calcularPrioridade(tarefa({ importancia: 'muito_alta' }), HOJE);
    const grave = calcularPrioridade(tarefa({ gravidade: 'urgente' }), HOJE);
    expect(grave.nota).toBeGreaterThan(importante.nota);
  });

  it('prazo sozinho já move a agulha, mesmo sem importância nem gravidade', () => {
    expect(calcularPrioridade(tarefa({ data: HOJE }), HOJE).nivel).toBe('importante');
    expect(calcularPrioridade(tarefa({ data: '2026-08-13' }), HOJE).nivel).toBe('importante');
    expect(calcularPrioridade(tarefa({ data: '2026-09-30' }), HOJE).nivel).toBe('normal');
  });

  it('tarefa sem nada é normal e diz por quê', () => {
    const p = calcularPrioridade(tarefa(), HOJE);
    expect(p.nivel).toBe('normal');
    expect(p.nota).toBe(0);
    expect(p.motivo).toBe('sem prazo nem urgência definidos');
  });
});

describe('o caso do material: alta + crítica + prazo hoje', () => {
  // §16 do prompt 02: "Alta + Crítica + prazo hoje → prioridade máxima"
  it('vira urgente', () => {
    const p = calcularPrioridade(
      tarefa({ importancia: 'alta', gravidade: 'critica', data: HOJE }),
      HOJE,
    );
    expect(p.nivel).toBe('urgente');
    expect(p.nota).toBe(4 + 5 + 6);
  });

  it('o crítico de HOJE é urgente; o crítico de amanhã ainda não', () => {
    // foi este par que fez o corte de urgente descer de 12 para 11
    expect(calcularPrioridade(tarefa({ gravidade: 'critica', data: HOJE }), HOJE).nivel).toBe('urgente');
    expect(calcularPrioridade(tarefa({ gravidade: 'critica', data: '2026-08-15' }), HOJE).nivel).toBe('importante');
  });

  it('a prova de amanhã, crítica e de 2 h, também', () => {
    // o exemplo do §20.1 do prompt 04
    const p = calcularPrioridade(
      tarefa({ titulo: 'Prova', importancia: 'alta', gravidade: 'critica', data: '2026-08-15', duracaoMin: 120 }),
      HOJE,
    );
    expect(p.nivel).toBe('urgente');
    expect(p.fatores.map((f) => f.nome)).toContain('duracao');
  });
});

describe('a duração só pesa quando o prazo está perto', () => {
  it('tarefa longa que vence hoje ganha o empurrão', () => {
    const com = calcularPrioridade(tarefa({ data: HOJE, duracaoMin: 180 }), HOJE);
    const sem = calcularPrioridade(tarefa({ data: HOJE, duracaoMin: 30 }), HOJE);
    expect(com.nota - sem.nota).toBe(PESOS.tarefaLongaComPrazoCurto);
  });

  it('tarefa longa que vence daqui a um mês não ganha nada por ser longa', () => {
    const com = calcularPrioridade(tarefa({ data: '2026-09-14', duracaoMin: 180 }), HOJE);
    const sem = calcularPrioridade(tarefa({ data: '2026-09-14', duracaoMin: 30 }), HOJE);
    expect(com.nota).toBe(sem.nota);
  });

  it('tarefa longa sem data também não', () => {
    expect(calcularPrioridade(tarefa({ duracaoMin: 600 }), HOJE).nota).toBe(0);
  });
});

describe('a sugestão explica o motivo', () => {
  it('junta os dois fatores que mais pesaram', () => {
    const p = calcularPrioridade(
      tarefa({ data: '2026-08-15', gravidade: 'critica', importancia: 'media' }),
      HOJE,
    );
    expect(p.motivo).toBe('é crítica e vence amanhã');
  });

  it('a frase pronta sai no formato do §8 do PDF', () => {
    const frase = sugestaoDePrioridade(
      tarefa({ data: '2026-08-15', gravidade: 'critica' }),
      HOJE,
    );
    expect(frase).toBe('Esta tarefa parece importante porque é crítica e vence amanhã.');
  });

  it('não sugere nada quando a sugestão seria "normal" — o app não fala à toa', () => {
    expect(sugestaoDePrioridade(tarefa(), HOJE)).toBeNull();
    expect(sugestaoDePrioridade(tarefa({ data: '2026-12-01' }), HOJE)).toBeNull();
  });
});

describe('a pessoa tem a palavra final (§43 do prompt 04)', () => {
  it('a escolha manual vence a sugestão', () => {
    const t = tarefa({ importancia: 'muito_alta', gravidade: 'urgente', data: HOJE, prioridadeManual: 'normal' });
    const p = calcularPrioridade(t, HOJE);
    expect(p.nivel).toBe('normal');
    expect(p.definidaPelaPessoa).toBe(true);
  });

  it('mas a sugestão continua disponível, para o app poder oferecer de volta', () => {
    const t = tarefa({ importancia: 'muito_alta', gravidade: 'urgente', data: HOJE, prioridadeManual: 'normal' });
    expect(calcularPrioridade(t, HOJE).sugestao).toBe('urgente');
  });

  it('e o app para de sugerir depois que ela decidiu', () => {
    const t = tarefa({ data: HOJE, gravidade: 'critica', prioridadeManual: 'normal' });
    expect(sugestaoDePrioridade(t, HOJE)).toBeNull();
  });
});

describe('a prioridade muda com o passar dos dias — sem ninguém recalcular nada', () => {
  it('a mesma tarefa sobe de normal a urgente conforme o prazo chega', () => {
    const t = tarefa({ data: '2026-08-20', importancia: 'alta', gravidade: 'critica' });
    expect(calcularPrioridade(t, '2026-08-01').nivel).toBe('importante'); // longe
    expect(calcularPrioridade(t, '2026-08-19').nivel).toBe('urgente'); // véspera
    expect(calcularPrioridade(t, '2026-08-25').nivel).toBe('urgente'); // atrasada
  });
});

describe('ordenação da lista', () => {
  it('urgente vem antes de importante, que vem antes de normal', () => {
    const normal = tarefa({ titulo: 'normal' });
    const urgente = tarefa({ titulo: 'urgente', data: HOJE, gravidade: 'urgente' });
    const importante = tarefa({ titulo: 'importante', importancia: 'muito_alta' });
    const ordenada = ordenarPorPrioridade([normal, importante, urgente], HOJE);
    expect(ordenada.map((t) => t.titulo)).toEqual(['urgente', 'importante', 'normal']);
  });

  it('empatou na prioridade, quem tem horário vem primeiro, e mais cedo antes', () => {
    const semHora = tarefa({ titulo: 'sem hora', data: HOJE });
    const tarde = tarefa({ titulo: '16h', data: HOJE, horario: '16:00' });
    const cedo = tarefa({ titulo: '08h', data: HOJE, horario: '08:00' });
    const ordenada = ordenarPorPrioridade([semHora, tarde, cedo], HOJE);
    expect(ordenada.map((t) => t.titulo)).toEqual(['08h', '16h', 'sem hora']);
  });

  it('a ordenação é estável: mesma entrada, mesma saída', () => {
    const lista = [
      tarefa({ id: 'a', titulo: 'a', criadaEm: '2026-08-01T09:00:00.000Z' }),
      tarefa({ id: 'b', titulo: 'b', criadaEm: '2026-08-01T10:00:00.000Z' }),
      tarefa({ id: 'c', titulo: 'c', criadaEm: '2026-08-01T11:00:00.000Z' }),
    ];
    const uma = ordenarPorPrioridade(lista, HOJE).map((t) => t.id);
    const outra = ordenarPorPrioridade([...lista].reverse(), HOJE).map((t) => t.id);
    expect(uma).toEqual(['a', 'b', 'c']);
    expect(outra).toEqual(['a', 'b', 'c']);
  });

  it('não altera o vetor recebido', () => {
    const lista = [tarefa({ titulo: 'x' }), tarefa({ titulo: 'y', data: HOJE, gravidade: 'urgente' })];
    const copia = [...lista];
    ordenarPorPrioridade(lista, HOJE);
    expect(lista).toEqual(copia);
  });
});
