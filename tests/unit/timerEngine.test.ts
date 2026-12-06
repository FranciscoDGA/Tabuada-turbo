import { describe, expect, it } from 'vitest';
import { createQuestionTimer } from '../../src/core/timerEngine';
import type { Clock } from '../../src/core/types';

function createMockClock(initialMs: number = 1000): Clock & {
  set: (ms: number) => void;
  advance: (deltaMs: number) => void;
} {
  let current = initialMs;
  return {
    now: () => current,
    set: (ms: number) => {
      current = ms;
    },
    advance: (deltaMs: number) => {
      current += deltaMs;
    },
  };
}

describe('Motor Definitivo de Cronômetro (timerEngine)', () => {
  it('mede o tempo real pelo relógio monotônico e aceita resposta dentro do prazo', () => {
    const clock = createMockClock(1000);
    const timer = createQuestionTimer(clock);

    timer.startQuestion('r1:0', 10_000);
    clock.advance(2450);

    expect(timer.getRemainingMs('r1:0')).toBe(7550);
    const res = timer.resolveAnswer('r1:0');
    expect(res).toEqual({
      accepted: true,
      reason: 'ok',
      responseTimeMs: 2450,
      withinTimeLimit: true,
    });
  });

  it('aceita resposta exatamente no limite e rejeita 1ms após o limite', () => {
    const clock = createMockClock(500);
    const timer = createQuestionTimer(clock);

    // Nível 1: exatamente 10.000ms
    timer.startQuestion('r1:0', 10_000);
    clock.advance(10_000);
    const exactN1 = timer.resolveAnswer('r1:0');
    expect(exactN1.accepted).toBe(true);
    expect(exactN1.withinTimeLimit).toBe(true);
    expect(exactN1.responseTimeMs).toBe(10_000);

    // Nível 4: exatamente 7.000ms
    timer.startQuestion('r1:1', 7_000);
    clock.advance(7_000);
    const exactN4 = timer.resolveAnswer('r1:1');
    expect(exactN4.accepted).toBe(true);
    expect(exactN4.withinTimeLimit).toBe(true);
    expect(exactN4.responseTimeMs).toBe(7_000);

    // Nível 4: 7.001ms (1ms depois do limite) -> expirada
    timer.startQuestion('r1:2', 7_000);
    clock.advance(7_001);
    const lateN4 = timer.resolveAnswer('r1:2');
    expect(lateN4).toEqual({
      accepted: false,
      reason: 'expired',
      responseTimeMs: 7_000,
      withinTimeLimit: false,
    });
  });

  it('bloqueia respostas duplicadas e evita corrida entre resposta e timeout', () => {
    const clock = createMockClock(0);
    const timer = createQuestionTimer(clock);

    timer.startQuestion('r1:0', 8_000);
    clock.advance(1200);

    const first = timer.resolveAnswer('r1:0');
    const duplicate = timer.resolveAnswer('r1:0');
    const racingTimeout = timer.resolveTimeout('r1:0', true);

    expect(first.accepted).toBe(true);
    expect(duplicate).toEqual({
      accepted: false,
      reason: 'locked',
      responseTimeMs: 0,
      withinTimeLimit: false,
    });
    expect(racingTimeout).toEqual({
      accepted: false,
      responseTimeMs: 0,
    });
  });

  it('resolve timeout uma única vez e bloqueia resposta posterior', () => {
    const clock = createMockClock(100);
    const timer = createQuestionTimer(clock);

    timer.startQuestion('r1:5', 9_000);
    clock.advance(5_000);
    // Timeout precoce sem force não pode disparar antes do deadline
    expect(timer.resolveTimeout('r1:5', false).accepted).toBe(false);

    clock.advance(4_000);
    const timeoutRes = timer.resolveTimeout('r1:5');
    expect(timeoutRes).toEqual({
      accepted: true,
      responseTimeMs: 9_000,
    });

    // Tentativa de resposta após timeout é travada
    expect(timer.resolveAnswer('r1:5').reason).toBe('locked');
    expect(timer.resolveTimeout('r1:5').accepted).toBe(false);
  });

  it('invalida corretamente ao desmontar ou reiniciar pergunta', () => {
    const clock = createMockClock(100);
    const timer = createQuestionTimer(clock);

    timer.startQuestion('r1:0', 10_000);
    timer.invalidate();

    expect(timer.getRemainingMs('r1:0')).toBe(0);
    expect(timer.resolveAnswer('r1:0').reason).toBe('locked');
  });
});
