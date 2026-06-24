import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Request, Response } from 'express';
import { requireAuth, requireFarmer, requireFarmerOrAdmin, requireAdmin, forbidAdmin } from '../require-auth';
import * as jwtLib from '../../lib/jwt';

const mockRes = () => {
  const res = {} as Response;
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
};

describe('requireAuth', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('brak nagłówka Authorization → 401 i nie woła next', () => {
    const req = { headers: {} } as Request;
    const res = mockRes();
    const next = vi.fn();
    requireAuth(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('niepoprawny token → 401', () => {
    vi.spyOn(jwtLib, 'verifyAccessToken').mockReturnValue(null);
    const req = { headers: { authorization: 'Bearer zepsuty' } } as unknown as Request;
    const res = mockRes();
    const next = vi.fn();
    requireAuth(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('poprawny token → ustawia req.user i woła next', () => {
    vi.spyOn(jwtLib, 'verifyAccessToken').mockReturnValue({ sub: 7, role: 'farmer' });
    const req = { headers: { authorization: 'Bearer ok' } } as unknown as Request;
    const res = mockRes();
    const next = vi.fn();
    requireAuth(req, res, next);
    expect(req.user).toEqual({ id: 7, role: 'farmer' });
    expect(next).toHaveBeenCalledOnce();
  });
});

describe('requireFarmer', () => {
  it('rola inna niż farmer → 403', () => {
    const req = { user: { id: 1, role: 'customer' } } as Request;
    const res = mockRes();
    const next = vi.fn();
    requireFarmer(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('farmer → woła next', () => {
    const req = { user: { id: 1, role: 'farmer' } } as Request;
    const res = mockRes();
    const next = vi.fn();
    requireFarmer(req, res, next);
    expect(next).toHaveBeenCalledOnce();
  });
});

describe('requireFarmerOrAdmin', () => {
  it('farmer → woła next', () => {
    const req = { user: { id: 1, role: 'farmer' } } as Request;
    const res = mockRes();
    const next = vi.fn();
    requireFarmerOrAdmin(req, res, next);
    expect(next).toHaveBeenCalledOnce();
  });

  it('admin → woła next', () => {
    const req = { user: { id: 1, role: 'admin' } } as Request;
    const res = mockRes();
    const next = vi.fn();
    requireFarmerOrAdmin(req, res, next);
    expect(next).toHaveBeenCalledOnce();
  });

  it('customer → 403 i nie woła next', () => {
    const req = { user: { id: 1, role: 'customer' } } as Request;
    const res = mockRes();
    const next = vi.fn();
    requireFarmerOrAdmin(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });
});

describe('requireAdmin', () => {
  it('rola inna niż admin → 403 i nie woła next', () => {
    const req = { user: { id: 1, role: 'farmer' } } as Request;
    const res = mockRes();
    const next = vi.fn();
    requireAdmin(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('admin → woła next', () => {
    const req = { user: { id: 1, role: 'admin' } } as Request;
    const res = mockRes();
    const next = vi.fn();
    requireAdmin(req, res, next);
    expect(next).toHaveBeenCalledOnce();
  });
});

describe('forbidAdmin', () => {
  it('admin → 403 i nie woła next', () => {
    const req = { user: { id: 1, role: 'admin' } } as Request;
    const res = mockRes();
    const next = vi.fn();
    forbidAdmin(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('customer → woła next', () => {
    const req = { user: { id: 1, role: 'customer' } } as Request;
    const res = mockRes();
    const next = vi.fn();
    forbidAdmin(req, res, next);
    expect(next).toHaveBeenCalledOnce();
  });

  it('anonim (brak req.user) → woła next', () => {
    const req = {} as Request;
    const res = mockRes();
    const next = vi.fn();
    forbidAdmin(req, res, next);
    expect(next).toHaveBeenCalledOnce();
  });
});
