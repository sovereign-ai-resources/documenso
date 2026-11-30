import { describe, expect, it } from 'vitest';

import { getRecipientAuthLevel } from './recipient-auth-level';

const label = (args: Parameters<typeof getRecipientAuthLevel>[0]) => getRecipientAuthLevel(args).message;

describe('getRecipientAuthLevel', () => {
  it('shows the access method when the field asked for no re-authentication', () => {
    expect(label({ actionAuthMethod: 'EXPLICIT_NONE', accessAuthMethod: 'ACCESS_CODE' })).toBe('Access Code');
    expect(label({ actionAuthMethod: 'EXPLICIT_NONE', accessAuthMethod: 'ACCOUNT' })).toBe('Account Authentication');
    expect(label({ actionAuthMethod: 'EXPLICIT_NONE', accessAuthMethod: 'TWO_FACTOR_AUTH' })).toBe(
      'Two-Factor Authentication',
    );
  });

  it('shows Email when neither the field nor the access step authenticated', () => {
    expect(label({ actionAuthMethod: 'EXPLICIT_NONE', accessAuthMethod: undefined })).toBe('Email');
    expect(label({ actionAuthMethod: undefined, accessAuthMethod: undefined })).toBe('Email');
  });

  it('shows field re-authentication over the access method', () => {
    expect(label({ actionAuthMethod: 'PASSKEY', accessAuthMethod: 'ACCESS_CODE' })).toBe('Passkey Re-Authentication');
    expect(label({ actionAuthMethod: 'PASSWORD', accessAuthMethod: undefined })).toBe('Password Re-Authentication');
  });

  it('shows the access method when no field recorded security', () => {
    expect(label({ actionAuthMethod: undefined, accessAuthMethod: 'ACCESS_CODE' })).toBe('Access Code');
  });
});
