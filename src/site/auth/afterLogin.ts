import { buildPath, matchUrl } from '../router/routes';

export type LoginRole = 'customer' | 'owner';
/** `status` of `POST /r/auth/otp/verify` (restaurant contract). */
export type OwnerStatus = 'pending' | 'needs_docs' | 'rejected' | 'active';

/** What the server said about the account that has just proven its number. */
export type LoginResult =
  | { role: 'customer'; isNewUser: boolean; hasName: boolean; hasRestaurant?: boolean }
  /** No `status`: the number has no restaurant. */
  | { role: 'owner'; status: OwnerStatus | undefined };

const isPanel = (url: string) => !!matchUrl(url)?.name.startsWith('panel');

/**
 * Where a successful code leads (KAN-143). The role the visitor picked only says which sign-in was used;
 * what they may open comes from the server's answer. `after` must already be validated (`safeAfter`).
 */
export function afterLogin(result: LoginResult, after: string | null): string {
  if (result.role === 'owner') {
    if (result.status !== 'active') return buildPath('noowner');
    return after && isPanel(after) ? after : buildPath('panel');
  }
  // The number also owns a restaurant: ask which side to continue on (contract note 46).
  if (result.hasRestaurant) return buildPath('rolemis');
  const target = after && !isPanel(after) ? after : null;
  if (result.isNewUser || !result.hasName) return buildPath('setup', {}, { after: target ?? undefined });
  return target ?? buildPath('home');
}
