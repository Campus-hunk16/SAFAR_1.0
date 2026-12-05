import { describe, expect, it } from 'vitest';
import { isStrongPassword, isValidEmail } from './validation';
import { formatDateRange, formatINR, greeting, inclusiveDays, initials } from './format';

describe('validation', () => {
  it('matches the server password policy', () => {
    expect(isStrongPassword('Wander2026')).toBe(true);
    expect(isStrongPassword('wander2026')).toBe(false);
    expect(isStrongPassword('WANDER2026')).toBe(false);
    expect(isStrongPassword('WanderLust')).toBe(false);
    expect(isStrongPassword('Ab1')).toBe(false);
  });

  it('validates emails', () => {
    expect(isValidEmail('asha@example.com')).toBe(true);
    expect(isValidEmail('asha@example')).toBe(false);
    expect(isValidEmail('not-an-email')).toBe(false);
  });
});

describe('format', () => {
  it('formats INR with Indian digit grouping', () => {
    expect(formatINR(8000)).toBe('₹8,000');
    expect(formatINR('125000.50', true)).toBe('₹1,25,000.50');
    expect(formatINR('abc')).toBe('—');
    // Paise are never silently rounded away.
    expect(formatINR('2850.50')).toBe('₹2,850.50');
    expect(formatINR(9149.5)).toBe('₹9,149.50');
    expect(formatINR('12000.00')).toBe('₹12,000');
  });

  it('formats date-only ranges without timezone shifts', () => {
    expect(formatDateRange('2030-01-05', '2030-01-07')).toBe('5 – 7 Jan 2030');
    expect(formatDateRange('2030-01-28', '2030-02-02')).toBe('28 Jan – 2 Feb 2030');
    expect(formatDateRange('2030-12-30', '2031-01-02')).toBe('30 Dec 2030 – 2 Jan 2031');
    expect(formatDateRange('2030-01-05', null)).toBe('5 Jan 2030');
    expect(formatDateRange(null, null)).toBeNull();
  });

  it('counts trip days inclusively, across months and DST-free', () => {
    expect(inclusiveDays('2030-01-05', '2030-01-07')).toBe(3);
    expect(inclusiveDays('2030-01-05', '2030-01-05')).toBe(1);
    expect(inclusiveDays('2030-12-30', '2031-01-02')).toBe(4);
    expect(inclusiveDays('2030-03-25', '2030-04-02')).toBe(9);
  });

  it('greets by time of day', () => {
    expect(greeting(new Date(2030, 0, 1, 8))).toBe('Good morning');
    expect(greeting(new Date(2030, 0, 1, 14))).toBe('Good afternoon');
    expect(greeting(new Date(2030, 0, 1, 20))).toBe('Good evening');
  });

  it('builds initials', () => {
    expect(initials('Asha Traveller')).toBe('AT');
    expect(initials('Shivi')).toBe('S');
  });
});
