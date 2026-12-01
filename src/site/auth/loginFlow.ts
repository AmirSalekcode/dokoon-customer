import { create } from 'zustand';
import type { LoginRole } from './afterLogin';

/** A code that has been sent and is waiting to be typed in. */
export interface PendingCode {
  role: LoginRole;
  phone: string;
  /** Validated target page, if the visitor was heading somewhere. */
  after: string | null;
  codeLength: number;
  /** When another code may be asked for (epoch ms): a deadline, as background tabs throttle timers. */
  resendAt: number;
}

interface LoginFlow {
  /** The role picked on the login page; null = not picked yet. */
  role: LoginRole | null;
  phone: string;
  terms: boolean;
  pending: PendingCode | null;
}

const fresh = (): LoginFlow => ({ role: null, phone: '', terms: false, pending: null });

/**
 * What the login and code pages share. Memory only: the phone number is neither stored nor put in the
 * URL, so a reload on the code page starts again at the number.
 */
export const useLoginFlow = create<LoginFlow>(fresh);

export const resetLoginFlow = () => useLoginFlow.setState(fresh());
