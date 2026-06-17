import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { AuthState, AuthStatus } from '../../core/auth/auth';
import { useAuthGate } from '../useAuthGate';

/**
 * Testujemy REALNY hook `useAuthGate` (renderHook + act z @testing-library/react,
 * środowisko jsdom). `useAuth` mockujemy, żeby sterować statusem sesji bez
 * <AuthProvider> i bez backendu.
 */

const { useAuthMock } = vi.hoisted(() => ({ useAuthMock: vi.fn() }));

vi.mock('../../core/auth/auth', () => ({ useAuth: useAuthMock }));

/** Ustawia status sesji zwracany przez zmockowany useAuth. */
const setStatus = (status: AuthStatus) => {
  useAuthMock.mockReturnValue({ status } as AuthState);
};

describe('useAuthGate', () => {
  beforeEach(() => {
    useAuthMock.mockReset();
  });

  it('anonim: nie wykonuje akcji, otwiera modal', () => {
    setStatus('anonymous');
    const { result } = renderHook(() => useAuthGate());
    const action = vi.fn();

    act(() => result.current.requireAuth(action));

    expect(action).not.toHaveBeenCalled();
    expect(result.current.opened).toBe(true);
  });

  it('zalogowany: wykonuje akcję, nie otwiera modala', () => {
    setStatus('authenticated');
    const { result } = renderHook(() => useAuthGate());
    const action = vi.fn();

    act(() => result.current.requireAuth(action));

    expect(action).toHaveBeenCalledTimes(1);
    expect(result.current.opened).toBe(false);
  });

  it('close: zamyka otwarty modal', () => {
    setStatus('anonymous');
    const { result } = renderHook(() => useAuthGate());

    act(() => result.current.requireAuth(vi.fn()));
    expect(result.current.opened).toBe(true);

    act(() => result.current.close());
    expect(result.current.opened).toBe(false);
  });
});
