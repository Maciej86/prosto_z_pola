import { describe, expect, it, vi } from 'vitest';
import type { Request, Response, NextFunction } from 'express';
import { optionalAuth } from '../require-auth';

const run = (authorization?: string) => {
  const req = { headers: authorization ? { authorization } : {} } as unknown as Request;
  const res = {} as Response;
  const next = vi.fn() as unknown as NextFunction;
  optionalAuth(req, res, next);
  return { req, next };
};

describe('optionalAuth', () => {
  it('brak nagłówka → next() i brak req.user', () => {
    const { req, next } = run();
    expect(next).toHaveBeenCalledOnce();
    expect(req.user).toBeUndefined();
  });

  it('niepoprawny token → next() i brak req.user (nie blokuje)', () => {
    const { req, next } = run('Bearer smieci');
    expect(next).toHaveBeenCalledOnce();
    expect(req.user).toBeUndefined();
  });
});
