import type { Envelope, Recipient } from '@prisma/client';

import { AppError, AppErrorCode } from '../../errors/app-error';
import { DocumentAuth } from '../../types/document-auth';
import { extractDocumentAuthMethods } from '../../utils/document-auth';
import { isRecipientAuthorized } from './is-recipient-authorized';

export type AssertRecipientAccountAccessOptions = {
  documentAuthOptions: Envelope['authOptions'];
  recipient: Pick<Recipient, 'authOptions' | 'email' | 'envelopeId' | 'token'>;
  userId?: number;
};

/**
 * Account access is otherwise only checked when the signing page loads, so a
 * request that carries the recipient's token could sign, reject or complete
 * without the recipient being signed in. Every write made with a recipient
 * token checks it again here.
 */
export const assertRecipientAccountAccess = async ({
  documentAuthOptions,
  recipient,
  userId,
}: AssertRecipientAccountAccessOptions) => {
  const { derivedRecipientAccessAuth } = extractDocumentAuthMethods({
    documentAuth: documentAuthOptions,
    recipientAuth: recipient.authOptions,
  });

  if (!derivedRecipientAccessAuth.includes(DocumentAuth.ACCOUNT)) {
    return;
  }

  const isAuthorized = await isRecipientAuthorized({
    type: 'ACCESS',
    documentAuthOptions,
    recipient,
    userId,
    authOptions: { type: DocumentAuth.ACCOUNT },
  });

  if (!isAuthorized) {
    throw new AppError(AppErrorCode.UNAUTHORIZED, {
      message: 'Sign in as the recipient to act on this document',
      statusCode: 401,
    });
  }
};
