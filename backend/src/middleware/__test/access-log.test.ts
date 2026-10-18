import { describe, it, expect } from 'vitest';
import { isPrivateLogPath } from '../access-log';

describe('access log: ścieżki bez IP', () => {
  it('analityka nie zapisuje IP ani user-agenta; inne ścieżki — tak', () => {
    expect(isPrivateLogPath('/api/analytics/events')).toBe(true);
    expect(isPrivateLogPath('/api/analytics')).toBe(true);
    expect(isPrivateLogPath('/api/analyticsX')).toBe(false);
    expect(isPrivateLogPath('/api/auth/login')).toBe(false);
  });
});
