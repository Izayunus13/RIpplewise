import { describe, expect, it } from 'vitest';
import { computeNextTickAt, inQuietHours, localHM, nextDue, nextLocalTime } from './schedule';

const at = (iso: string) => Date.parse(iso);

describe('schedule', () => {
  it('nextLocalTime: same day, next day, and across spring-forward DST', () => {
    const ny = 'America/New_York';
    expect(nextLocalTime('20:00', at('2026-06-01T12:00:00Z'), ny)).toBe(at('2026-06-02T00:00:00Z')); // 20:00 EDT
    expect(nextLocalTime('08:00', at('2026-06-01T13:00:00Z'), ny)).toBe(at('2026-06-02T12:00:00Z')); // past → tomorrow
    // 2026-03-08: 02:00 EST → 03:00 EDT. 20:00 that evening is UTC−4.
    expect(nextLocalTime('20:00', at('2026-03-08T04:00:00Z'), ny)).toBe(at('2026-03-09T00:00:00Z'));
    // 02:30 does not exist that day: lands after `now`, within the same local day.
    const gap = nextLocalTime('02:30', at('2026-03-08T05:00:00Z'), ny);
    expect(gap).toBeGreaterThan(at('2026-03-08T05:00:00Z'));
    expect(gap).toBeLessThanOrEqual(at('2026-03-08T08:00:00Z'));
  });

  it('nextLocalTime across fall-back DST stays at the wall time', () => {
    const be = 'Europe/Berlin'; // 2026-10-25 03:00 CEST → 02:00 CET
    expect(nextLocalTime('00:05', at('2026-10-25T12:00:00Z'), be)).toBe(at('2026-10-25T23:05:00Z'));
    expect(localHM(nextLocalTime('20:00', at('2026-10-24T20:00:00Z'), be), be)).toBe('20:00');
  });

  it('computeNextTickAt picks the earlier of 00:05 and the reminder time', () => {
    const tz = 'Asia/Jakarta'; // UTC+7, no DST
    const now = at('2026-12-07T05:00:00Z'); // 12:00 local
    expect(computeNextTickAt({ timezone: tz, notify: { enabled: true, dailyTime: '20:00' } }, now)).toBe(at('2026-12-07T13:00:00Z'));
    expect(computeNextTickAt({ timezone: tz, notify: { enabled: false, dailyTime: '20:00' } }, now)).toBe(at('2026-12-07T17:05:00Z'));
    expect(computeNextTickAt({ timezone: 'Asia/Kolkata' }, at('2026-12-07T18:30:00Z'))).toBe(at('2026-12-07T18:35:00Z')); // :30 offset
  });

  it('quiet hours wrap midnight; equal bounds mean none', () => {
    expect(inQuietHours('23:00', '22:00', '07:00')).toBe(true);
    expect(inQuietHours('06:59', '22:00', '07:00')).toBe(true);
    expect(inQuietHours('07:00', '22:00', '07:00')).toBe(false);
    expect(inQuietHours('20:00', '22:00', '07:00')).toBe(false);
    expect(inQuietHours('13:00', '12:00', '14:00')).toBe(true);
    expect(inQuietHours('13:00', '00:00', '00:00')).toBe(false);
  });

  it('nextDue: monthly day 31 clamps to February, weekly and yearly', () => {
    const tz = 'Asia/Jakarta';
    expect(nextDue({ freq: 'monthly', day: 31 }, at('2027-01-31T10:00:00Z'), tz)).toBe(at('2027-02-27T17:00:00Z')); // Feb 28 local
    expect(nextDue({ freq: 'monthly', day: 5 }, at('2026-12-04T17:00:00Z'), tz)).toBe(at('2027-01-04T17:00:00Z')); // due today → next month
    expect(nextDue({ freq: 'weekly', weekday: 1 }, at('2026-12-07T05:00:00Z'), tz)).toBe(at('2026-12-13T17:00:00Z')); // Mon → next Mon
    expect(nextDue({ freq: 'yearly', month: 2, day: 29 }, at('2027-03-01T00:00:00Z'), tz)).toBe(at('2028-02-28T17:00:00Z'));
  });
});
