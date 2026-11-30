import type { MessageDescriptor } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { match } from 'ts-pattern';

import type { TRecipientAccessAuthTypes, TRecipientActionAuthTypes } from '../types/document-auth';

/**
 * The "Authentication Level" shown for a recipient on the signing certificate.
 *
 * Field-level re-authentication wins when one was used. `EXPLICIT_NONE` means
 * the field asked for no re-authentication, so it must not hide how the
 * recipient got into the document (account, 2FA or access code).
 */
export const getRecipientAuthLevel = ({
  actionAuthMethod,
  accessAuthMethod,
}: {
  actionAuthMethod: TRecipientActionAuthTypes | undefined;
  accessAuthMethod: TRecipientAccessAuthTypes | undefined;
}): MessageDescriptor => {
  const actionAuthLevel = match(actionAuthMethod)
    .with('ACCOUNT', () => msg`Account Re-Authentication`)
    .with('TWO_FACTOR_AUTH', () => msg`Two-Factor Re-Authentication`)
    .with('PASSWORD', () => msg`Password Re-Authentication`)
    .with('PASSKEY', () => msg`Passkey Re-Authentication`)
    .with('EXPLICIT_NONE', undefined, () => null)
    .exhaustive();

  if (actionAuthLevel) {
    return actionAuthLevel;
  }

  return match(accessAuthMethod)
    .with('ACCOUNT', () => msg`Account Authentication`)
    .with('TWO_FACTOR_AUTH', () => msg`Two-Factor Authentication`)
    .with('ACCESS_CODE', () => msg`Access Code`)
    .with(undefined, () => msg`Email`)
    .exhaustive();
};
