import { describe, expect, it } from 'vitest';
import { cardPose, inkTokens, loopOffset, springStep } from './motion';

describe('springStep', () => {
  it('moves toward the target and settles there', () => {
    let x = 0;
    let v = 0;
    [x, v] = springStep(x, v, 100, 1 / 60);
    expect(x).toBeGreaterThan(0);
    expect(v).toBeGreaterThan(0);
    for (let i = 0; i < 600; i++) [x, v] = springStep(x, v, 100, 1 / 60, 120, 21);
    expect(x).toBeCloseTo(100, 3);
    expect(Math.abs(v)).toBeLessThan(1e-3);
  });

  it('is at rest on the target', () => {
    expect(springStep(5, 0, 5, 0.016)).toEqual([5, 0]);
  });

  it('a stiffer spring covers more ground in the same step', () => {
    const [soft] = springStep(0, 0, 10, 0.016, 150, 17);
    const [stiff] = springStep(0, 0, 10, 0.016, 420, 34);
    expect(stiff).toBeGreaterThan(soft);
  });
});

describe('loopOffset', () => {
  it('is the plain distance near the centre', () => {
    expect(loopOffset(3, 2, 6)).toBe(1);
    expect(loopOffset(1, 2, 6)).toBe(-1);
    expect(loopOffset(2, 2, 6)).toBe(0);
  });

  it('wraps both ways into [-n/2, n/2)', () => {
    expect(loopOffset(0, 5, 6)).toBe(1); // card 0 follows card 5
    expect(loopOffset(5, 0, 6)).toBe(-1);
    expect(loopOffset(3, 0, 6)).toBe(-3);
    expect(loopOffset(0, -1, 6)).toBe(1); // positions below 0 still loop
    expect(loopOffset(2, 14.5, 6)).toBeCloseTo(-0.5);
    for (let p = -12; p <= 12; p += 0.25)
      for (let i = 0; i < 6; i++) {
        const d = loopOffset(i, p, 6);
        expect(d).toBeGreaterThanOrEqual(-3);
        expect(d).toBeLessThan(3);
      }
  });
});

describe('cardPose', () => {
  it('centre card is flat and full size', () => {
    expect(cardPose(0, 330, 236)).toEqual({ x: 0, scale: 1, rotate: 0, z: -0, opacity: 1 });
  });

  it('neighbours sit one gap out, smaller and turned by 15°', () => {
    const r = cardPose(1, 330, 236);
    expect(r.x).toBe(330);
    expect(r.scale).toBeCloseTo(0.86);
    expect(r.rotate).toBe(15);
    const l = cardPose(-1, 330, 236);
    expect(l.x).toBe(-330);
    expect(l.rotate).toBe(-15);
  });

  it('rotation and scale stop changing 2.5 cards out (15° + 5° × 1.5, 1 − .14 − .11 × 1.5)', () => {
    const p = cardPose(4, 330, 236);
    expect(p.rotate).toBe(22.5);
    expect(cardPose(2.5, 330, 236).rotate).toBe(22.5);
    expect(p.scale).toBeCloseTo(1 - 0.14 - 0.165);
    expect(p.x).toBe(330 + 236 * 3);
  });

  it('fades out beyond 2.05', () => {
    expect(cardPose(2, 1, 1).opacity).toBe(1);
    expect(cardPose(2.05, 1, 1).opacity).toBe(1);
    expect(cardPose(2.225, 1, 1).opacity).toBeCloseTo(0.5);
    expect(cardPose(3, 1, 1).opacity).toBe(0);
  });
});

describe('inkTokens', () => {
  it('keeps spaces and punctuation with the word before', () => {
    expect(inkTokens('One coffee, two.', 'en')).toEqual(['One ', 'coffee, ', 'two.']);
  });

  it('splits languages without spaces into several words', () => {
    const ja = inkTokens('小さな出費が大きな波になる', 'ja');
    expect(ja.length).toBeGreaterThan(2);
    expect(ja.join('')).toBe('小さな出費が大きな波になる');
  });
});
