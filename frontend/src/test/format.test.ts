import { describe, expect, it } from 'vitest';
import { formatINR, formatPriceShort, formatArea, istToIso, slotLabel, TIME_SLOTS, bhkLabel, amenityLabel } from '../lib/format';
import { API_URL, imageUrl } from '../lib/api';
import { safeNext } from '../pages/Login';

describe('Indian formatting', () => {
  it('uses lakh/crore grouping and short forms', () => {
    expect(formatINR(12500000)).toBe('₹1,25,00,000');
    expect(formatPriceShort(12500000)).toBe('₹1.25 Cr');
    expect(formatPriceShort(8500000)).toBe('₹85 L');
    expect(formatPriceShort(45000)).toBe('₹45 K');
    expect(formatArea(43560)).toBe('43,560 sq ft');
  });

  it('labels homes by BHK but not plots', () => {
    expect(bhkLabel(3, 'apartment')).toBe('3 BHK Apartment');
    expect(bhkLabel(0, 'plot')).toBe('Plot / Land');
    expect(amenityLabel('power-backup')).toBe('Power Backup');
  });
});

describe('viewing slots', () => {
  it('runs 9:00 AM to 7:00 PM IST in 30-minute steps', () => {
    expect(TIME_SLOTS[0]).toBe('09:00');
    expect(TIME_SLOTS.at(-1)).toBe('19:00');
    expect(slotLabel('13:30')).toBe('1:30 PM');
    expect(slotLabel('09:00')).toBe('9:00 AM');
  });

  it('converts an IST date + time to the right UTC instant', () => {
    expect(istToIso('2026-12-20', '11:00')).toBe('2026-12-20T05:30:00.000Z');
  });
});

describe('image URLs', () => {
  it('adds CDN resize parameters', () => {
    expect(imageUrl('https://ik.imagekit.io/demo/p/a.jpg', 400)).toBe('https://ik.imagekit.io/demo/p/a.jpg?tr=w-400%2Cq-80%2Cf-auto');
    expect(imageUrl('https://images.unsplash.com/photo-1?w=1600&q=80', 640)).toContain('w=640');
    expect(imageUrl('/uploads/x.png')).toBe(`${API_URL}/uploads/x.png`);
    expect(imageUrl(null)).toBe('');
  });
});

describe('login redirect', () => {
  it('only allows same-site relative paths (no open redirect)', () => {
    expect(safeNext('/dashboard?tab=visits')).toBe('/dashboard?tab=visits');
    expect(safeNext('https://evil.example')).toBe('/dashboard');
    expect(safeNext('//evil.example')).toBe('/dashboard');
    expect(safeNext(null)).toBe('/dashboard');
  });
});
