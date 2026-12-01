import type { MessageDescriptor } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { match } from 'ts-pattern';

import type { TRecipientAccessAuthTypes, TRecipientActionAuthTypes } from '../types/document-auth';

const ACCESS_AUTH_ORDER: TRecipientAccessAuthTypes[] = ['ACCOUNT', 'TWO_FACTOR_AUTH', 'ACCESS_CODE'];

/**
 * The access methods a recipient actually passed, taken from the audit log
 * rather than the envelope's current settings, which the sender can change
 * after the recipient has signed.
 *
 * - Account sign-in and the access code are checked before the document is
 *   opened, so they count when the recipient's first DOCUMENT_OPENED entry
 *   recorded them.
 * - Two-factor access is checked when the recipient completes, so it counts
 *   only when a DOCUMENT_ACCESS_AUTH_2FA_VALIDATED entry exists for them.
 *
 * A recipient with neither record gets an empty list, which reads as Email.
 */
export const getSatisfiedAccessAuth = ({
  openedAccessAuth,
  hasValidatedAccess2FA,
}: {
  openedAccessAuth: TRecipientAccessAuthTypes[] | undefined;
  hasValidatedAccess2FA: boolean;
}): TRecipientAccessAuthTypes[] => {
  const satisfied = new Set<TRecipientAccessAuthTypes>(
    (openedAccessAuth ?? []).filter((method) => method !== 'TWO_FACTOR_AUTH'),
  );

  if (hasValidatedAccess2FA) {
    satisfied.add('TWO_FACTOR_AUTH');
  }

  return ACCESS_AUTH_ORDER.filter((method) => satisfied.has(method));
};

/**
 * The "Authentication Level" shown for a recipient on the signing certificate,
 * one label per method. Callers translate each label and join them.
 *
 * Field-level re-authentication wins when one was used. `EXPLICIT_NONE` means
 * the field asked for no re-authentication, so it must not hide how the
 * recipient got into the document. Pass only the access methods the recipient
 * actually satisfied (see `getSatisfiedAccessAuth`).
 */
export const getRecipientAuthLevel = ({
  actionAuthMethod,
  accessAuthMethods,
}: {
  actionAuthMethod: TRecipientActionAuthTypes | undefined;
  accessAuthMethods: TRecipientAccessAuthTypes[];
}): MessageDescriptor[] => {
  const actionAuthLevel = match(actionAuthMethod)
    .with('ACCOUNT', () => msg`Account Re-Authentication`)
    .with('TWO_FACTOR_AUTH', () => msg`Two-Factor Re-Authentication`)
    .with('PASSWORD', () => msg`Password Re-Authentication`)
    .with('PASSKEY', () => msg`Passkey Re-Authentication`)
    .with('EXPLICIT_NONE', undefined, () => null)
    .exhaustive();

  if (actionAuthLevel) {
    return [actionAuthLevel];
  }

  if (accessAuthMethods.length === 0) {
    return [msg`Email`];
  }

  return accessAuthMethods.map((method) =>
    match(method)
      .with('ACCOUNT', () => msg`Account Authentication`)
      .with('TWO_FACTOR_AUTH', () => msg`Two-Factor Authentication`)
      .with('ACCESS_CODE', () => msg`Access Code`)
      .exhaustive(),
  );
};
