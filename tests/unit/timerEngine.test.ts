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
    expect(timer.resolveTimeout('r1:5', false).accepted).toBe(false);

    clock.advance(4_000);
    const timeoutRes = timer.resolveTimeout('r1:5');
    expect(timeoutRes).toEqual({
      accepted: true,
      responseTimeMs: 9_000,
    });

    expect(timer.resolveAnswer('r1:5').reason).toBe('locked');
    expect(timer.resolveTimeout('r1:5').accepted).toBe(false);
  });

  it('pausa, congela o tempo restante, bloqueia resposta/timeout e retoma com precisão', () => {
    const clock = createMockClock(1000);
    const timer = createQuestionTimer(clock);

    timer.startQuestion('r1:2', 10_000);
    clock.advance(3200);
    expect(timer.getRemainingMs('r1:2')).toBe(6800);

    const pauseRes = timer.pause('r1:2');
    expect(pauseRes).toEqual({ paused: true, remainingMs: 6800 });
    expect(timer.isPaused()).toBe(true);

    // Tempo avança 1 minuto durante pausa: restante congela e resposta/timeout ficam bloqueados
    clock.advance(60_000);
    expect(timer.getRemainingMs('r1:2')).toBe(6800);
    expect(timer.resolveAnswer('r1:2')).toEqual({
      accepted: false,
      reason: 'locked',
      responseTimeMs: 0,
      withinTimeLimit: false,
    });
    expect(timer.resolveTimeout('r1:2', true)).toEqual({
      accepted: false,
      responseTimeMs: 0,
    });

    const resumeRes = timer.resume('r1:2');
    expect(resumeRes.resumed).toBe(true);
    expect(resumeRes.remainingMs).toBe(6800);
    expect(timer.isPaused()).toBe(false);

    clock.advance(1800);
    expect(timer.getRemainingMs('r1:2')).toBe(5000);

    const answerRes = timer.resolveAnswer('r1:2');
    expect(answerRes).toEqual({
      accepted: true,
      reason: 'ok',
      responseTimeMs: 5000, // 3200ms + 1800ms (exclui totalmente os 60s de pausa)
      withinTimeLimit: true,
    });
  });

  it('invalida corretamente ao desmontar ou reiniciar pergunta', () => {
    const clock = createMockClock(100);
    const timer = createQuestionTimer(clock);

    timer.startQuestion('r1:0', 10_000);
    timer.invalidate();

    expect(timer.isPaused()).toBe(false);
    expect(timer.getRemainingMs('r1:0')).toBe(0);
    expect(timer.resolveAnswer('r1:0').reason).toBe('locked');
  });

  it('suporta múltiplas pausas e retomadas na mesma pergunta acumulando apenas o tempo ativo', () => {
    const clock = createMockClock(0);
    const timer = createQuestionTimer(clock);

    timer.startQuestion('r1:3', 8_000);
    clock.advance(2_100);
    const p1 = timer.pause('r1:3');
    expect(p1).toEqual({ paused: true, remainingMs: 5_900 });

    clock.advance(15_000);
    expect(timer.getRemainingMs('r1:3')).toBe(5_900);
    expect(timer.resume('r1:3').remainingMs).toBe(5_900);

    clock.advance(1_400);
    const p2 = timer.pause('r1:3');
    expect(p2).toEqual({ paused: true, remainingMs: 4_500 });

    clock.advance(45_000);
    expect(timer.getRemainingMs('r1:3')).toBe(4_500);
    expect(timer.resume('r1:3').remainingMs).toBe(4_500);

    clock.advance(1_500);
    const resolved = timer.resolveAnswer('r1:3');
    expect(resolved).toEqual({
      accepted: true,
      reason: 'ok',
      responseTimeMs: 5_000, // 2100 + 1400 + 1500 = 5000ms
      withinTimeLimit: true,
    });
  });
});
