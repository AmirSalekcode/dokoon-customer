import { act } from '@testing-library/react';
import { IDLE_MS, onServerSignedOut, signIn, startIdleTimer, useAdminSession } from './session';

const ME = { id: 'a1', name: 'امیر', email: 'a@b.ir', role: 'super' as const, city: null };

describe('admin session', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useAdminSession.setState({ status: 'signedOut', me: null });
  });
  afterEach(() => vi.useRealTimers());

  it('ends after 15 minutes without activity', () => {
    const stop = startIdleTimer(() => Promise.resolve());
    act(() => signIn(ME));
    vi.advanceTimersByTime(IDLE_MS - 1000);
    expect(useAdminSession.getState().status).toBe('signedIn');
    vi.advanceTimersByTime(1000);
    expect(useAdminSession.getState()).toMatchObject({ status: 'expired', me: null });
    stop();
  });

  it('activity restarts the 15 minutes', () => {
    const stop = startIdleTimer(() => Promise.resolve());
    act(() => signIn(ME));
    vi.advanceTimersByTime(IDLE_MS - 1000);
    window.dispatchEvent(new Event('keydown'));
    vi.advanceTimersByTime(IDLE_MS - 1000);
    expect(useAdminSession.getState().status).toBe('signedIn');
    vi.advanceTimersByTime(1000);
    expect(useAdminSession.getState().status).toBe('expired');
    stop();
  });

  it('tells the server the session ended', () => {
    const logout = vi.fn(() => Promise.resolve());
    const stop = startIdleTimer(logout);
    act(() => signIn(ME));
    vi.advanceTimersByTime(IDLE_MS);
    expect(logout).toHaveBeenCalledOnce();
    stop();
  });

  it('a server sign-out expires a live session but leaves a guest signed out', () => {
    onServerSignedOut();
    expect(useAdminSession.getState().status).toBe('signedOut');
    signIn(ME);
    onServerSignedOut();
    expect(useAdminSession.getState().status).toBe('expired');
  });
});
