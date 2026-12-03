import { describe, expect, it } from 'vitest';

import { getRecipientAuthLevel, getSatisfiedAccessAuth } from './recipient-auth-level';

const labels = (args: Parameters<typeof getRecipientAuthLevel>[0]) =>
  getRecipientAuthLevel(args).map((descriptor) => descriptor.message);

describe('getRecipientAuthLevel', () => {
  it('shows the access method when the field asked for no re-authentication', () => {
    expect(labels({ actionAuthMethod: 'EXPLICIT_NONE', accessAuthMethods: ['ACCESS_CODE'] })).toEqual(['Access Code']);
    expect(labels({ actionAuthMethod: 'EXPLICIT_NONE', accessAuthMethods: ['ACCOUNT'] })).toEqual([
      'Account Authentication',
    ]);
    expect(labels({ actionAuthMethod: 'EXPLICIT_NONE', accessAuthMethods: ['TWO_FACTOR_AUTH'] })).toEqual([
      'Two-Factor Authentication',
    ]);
  });

  it('shows every access method the recipient passed', () => {
    expect(labels({ actionAuthMethod: undefined, accessAuthMethods: ['ACCOUNT', 'ACCESS_CODE'] })).toEqual([
      'Account Authentication',
      'Access Code',
    ]);
  });

  it('shows Email when neither the field nor the access step authenticated', () => {
    expect(labels({ actionAuthMethod: 'EXPLICIT_NONE', accessAuthMethods: [] })).toEqual(['Email']);
    expect(labels({ actionAuthMethod: undefined, accessAuthMethods: [] })).toEqual(['Email']);
  });

  it('shows field re-authentication over the access method', () => {
    expect(labels({ actionAuthMethod: 'PASSKEY', accessAuthMethods: ['ACCESS_CODE'] })).toEqual([
      'Passkey Re-Authentication',
    ]);
    expect(labels({ actionAuthMethod: 'ACCOUNT', accessAuthMethods: [] })).toEqual(['Account Re-Authentication']);
    expect(labels({ actionAuthMethod: 'TWO_FACTOR_AUTH', accessAuthMethods: ['ACCOUNT'] })).toEqual([
      'Two-Factor Re-Authentication',
    ]);
    expect(labels({ actionAuthMethod: 'PASSWORD', accessAuthMethods: [] })).toEqual(['Password Re-Authentication']);
  });
});

describe('getSatisfiedAccessAuth', () => {
  it('counts account and access code only when the open recorded them', () => {
    expect(
      getSatisfiedAccessAuth({ openedAccessAuth: ['ACCESS_CODE', 'ACCOUNT'], hasValidatedAccess2FA: false }),
    ).toEqual(['ACCOUNT', 'ACCESS_CODE']);
  });

  it('does not count a requirement added after the recipient opened the document', () => {
    expect(getSatisfiedAccessAuth({ openedAccessAuth: [], hasValidatedAccess2FA: false })).toEqual([]);
    expect(getSatisfiedAccessAuth({ openedAccessAuth: undefined, hasValidatedAccess2FA: false })).toEqual([]);
  });

  it('lists each method once, in a fixed order', () => {
    expect(
      getSatisfiedAccessAuth({
        openedAccessAuth: ['ACCESS_CODE', 'TWO_FACTOR_AUTH', 'ACCOUNT', 'ACCESS_CODE'],
        hasValidatedAccess2FA: true,
      }),
    ).toEqual(['ACCOUNT', 'TWO_FACTOR_AUTH', 'ACCESS_CODE']);
  });

  it('counts two-factor access only when it was validated', () => {
    expect(getSatisfiedAccessAuth({ openedAccessAuth: ['TWO_FACTOR_AUTH'], hasValidatedAccess2FA: false })).toEqual([]);
    expect(getSatisfiedAccessAuth({ openedAccessAuth: [], hasValidatedAccess2FA: true })).toEqual(['TWO_FACTOR_AUTH']);
  });
});
