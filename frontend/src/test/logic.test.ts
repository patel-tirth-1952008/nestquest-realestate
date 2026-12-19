import { describe, expect, it, vi } from 'vitest';
import { availableSlots, emi, firstBookableDate, formatPriceShort, TIME_SLOTS } from '../lib/format';
import { api, SESSION_EXPIRED_EVENT, tokenStore } from '../lib/api';

// 2026-12-19 at 15:10 IST = 09:40 UTC
const at = (hhmmIst: string, date = '2026-12-19') => new Date(`${date}T${hhmmIst}:00+05:30`).getTime();

describe('bookable visit slots', () => {
  it('drops slots less than 1 hour away on today', () => {
    const slots = availableSlots('2026-12-19', at('15:10'));
    expect(slots[0]).toBe('16:30');
    expect(slots.includes('16:00')).toBe(false);
  });
  it('offers every slot on other days', () => {
    expect(availableSlots('2026-12-20', at('15:10'))).toEqual(TIME_SLOTS);
  });
  it('moves the first bookable date to tomorrow late in the evening', () => {
    expect(availableSlots('2026-12-19', at('19:55'))).toEqual([]);
    expect(firstBookableDate(at('19:55'))).toBe('2026-12-20');
    expect(firstBookableDate(at('09:00'))).toBe('2026-12-19');
  });
});

describe('EMI and prices', () => {
  it('matches the standard reducing-balance formula', () => {
    expect(Math.round(emi(5_000_000, 8.5, 20))).toBe(43391);
    expect(emi(1_200_000, 0, 10)).toBe(10_000);
  });
  it('picks the unit after rounding', () => {
    expect(formatPriceShort(9_999_999)).toBe('₹1 Cr');
    expect(formatPriceShort(99_999)).toBe('₹1 L');
  });
});

describe('session handling', () => {
  const reply = (status: number, data: unknown) =>
    api.get('/x', { adapter: async (config) => Promise.reject(Object.assign(new Error('fail'), { isAxiosError: true, config, response: { status, data, headers: {}, config, statusText: '' } })) }).catch(() => {});

  it('logs out only when the server says the session expired', async () => {
    const onExpired = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    tokenStore.set('t');
    await reply(401, { error: 'Your current password is incorrect.' });
    await reply(400, { error: 'Your current password is incorrect.' });
    expect(onExpired).not.toHaveBeenCalled();
    expect(tokenStore.get()).toBe('t');
    await reply(401, { error: 'expired', code: 'SESSION_EXPIRED' });
    expect(onExpired).toHaveBeenCalledOnce();
    expect(tokenStore.get()).toBeNull();
    window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  });
});
