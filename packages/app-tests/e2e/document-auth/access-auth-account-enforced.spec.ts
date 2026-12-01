import { NEXT_PUBLIC_WEBAPP_URL } from '@documenso/lib/constants/app';
import { createDocumentAuthOptions } from '@documenso/lib/utils/document-auth';
import { mapSecondaryIdToDocumentId } from '@documenso/lib/utils/envelope';
import { prisma } from '@documenso/prisma';
import { seedPendingDocumentWithFullFields } from '@documenso/prisma/seed/documents';
import { seedUser } from '@documenso/prisma/seed/users';
import { expect, type Page, test } from '@playwright/test';
import { FieldType, SigningStatus } from '@prisma/client';

import { apiSignin, WEBAPP_ORIGIN_HEADERS } from '../fixtures/authentication';

const WEBAPP_BASE_URL = NEXT_PUBLIC_WEBAPP_URL();

const trpcMutation = async (page: Page, procedure: string, input: Record<string, unknown>) =>
  await page.context().request.post(`${WEBAPP_BASE_URL}/api/trpc/${procedure}`, {
    headers: WEBAPP_ORIGIN_HEADERS,
    data: { json: input },
  });

const seedAccountAccessDocument = async ({ internalVersion = 1 }: { internalVersion?: number } = {}) => {
  const { user: owner, team } = await seedUser();
  const { user: signer } = await seedUser();

  const { document, recipients } = await seedPendingDocumentWithFullFields({
    owner,
    teamId: team.id,
    recipients: [signer],
    fields: [FieldType.TEXT],
    updateDocumentOptions: {
      internalVersion,
      authOptions: createDocumentAuthOptions({
        globalAccessAuth: ['ACCOUNT'],
        globalActionAuth: [],
      }),
    },
  });

  const [recipient] = recipients;

  return {
    signer,
    recipient,
    field: recipient.fields[0],
    documentId: mapSecondaryIdToDocumentId(document.secondaryId),
  };
};

const expectNothingRecorded = async (recipientId: number, fieldId: number) => {
  const recipient = await prisma.recipient.findUniqueOrThrow({ where: { id: recipientId } });
  const field = await prisma.field.findUniqueOrThrow({ where: { id: fieldId } });

  expect(recipient.signingStatus).toBe(SigningStatus.NOT_SIGNED);
  expect(field.inserted).toBe(false);
};

test('[DOCUMENT_AUTH]: account access is enforced on signing requests without a session', async ({ page }) => {
  const { recipient, field, documentId } = await seedAccountAccessDocument();

  const sign = await trpcMutation(page, 'field.signFieldWithToken', {
    token: recipient.token,
    fieldId: field.id,
    value: 'forged',
  });
  expect(sign.status()).toBe(401);

  const complete = await trpcMutation(page, 'recipient.completeDocumentWithToken', {
    token: recipient.token,
    documentId,
  });
  expect(complete.status()).toBe(401);

  const reject = await trpcMutation(page, 'recipient.rejectDocumentWithToken', {
    token: recipient.token,
    documentId,
    reason: 'forged',
  });
  expect(reject.status()).toBe(401);

  await expectNothingRecorded(recipient.id, field.id);
});

test('[DOCUMENT_AUTH]: account access is enforced when clearing a signed field without a session', async ({ page }) => {
  const { recipient, field } = await seedAccountAccessDocument();

  await prisma.field.update({ where: { id: field.id }, data: { inserted: true, customText: 'signed' } });

  const remove = await trpcMutation(page, 'field.removeSignedFieldWithToken', {
    token: recipient.token,
    fieldId: field.id,
  });
  expect(remove.status()).toBe(401);

  const fieldAfter = await prisma.field.findUniqueOrThrow({ where: { id: field.id } });
  expect(fieldAfter.inserted).toBe(true);
});

test('[DOCUMENT_AUTH]: account access is enforced on v2 envelope field signing', async ({ page }) => {
  const { signer, recipient, field } = await seedAccountAccessDocument({ internalVersion: 2 });

  const forged = await trpcMutation(page, 'envelope.field.sign', {
    token: recipient.token,
    fieldId: field.id,
    fieldValue: { type: FieldType.TEXT, value: 'forged' },
  });
  expect(forged.status()).toBe(401);

  await expectNothingRecorded(recipient.id, field.id);

  await apiSignin({ page, email: signer.email });

  const signed = await trpcMutation(page, 'envelope.field.sign', {
    token: recipient.token,
    fieldId: field.id,
    fieldValue: { type: FieldType.TEXT, value: 'signed by the recipient' },
  });
  expect(signed.status()).toBe(200);
});

test('[DOCUMENT_AUTH]: account access rejects signing requests from another account', async ({ page }) => {
  const { recipient, field, documentId } = await seedAccountAccessDocument();
  const { user: otherUser } = await seedUser();

  await apiSignin({ page, email: otherUser.email });

  const sign = await trpcMutation(page, 'field.signFieldWithToken', {
    token: recipient.token,
    fieldId: field.id,
    value: 'forged',
  });
  expect(sign.status()).toBe(401);

  const complete = await trpcMutation(page, 'recipient.completeDocumentWithToken', {
    token: recipient.token,
    documentId,
  });
  expect(complete.status()).toBe(401);

  const reject = await trpcMutation(page, 'recipient.rejectDocumentWithToken', {
    token: recipient.token,
    documentId,
    reason: 'forged',
  });
  expect(reject.status()).toBe(401);

  await expectNothingRecorded(recipient.id, field.id);
});

test('[DOCUMENT_AUTH]: account access allows signing requests from the recipient', async ({ page }) => {
  const { signer, recipient, field } = await seedAccountAccessDocument();

  await apiSignin({ page, email: signer.email });

  const sign = await trpcMutation(page, 'field.signFieldWithToken', {
    token: recipient.token,
    fieldId: field.id,
    value: 'signed by the recipient',
  });
  expect(sign.status()).toBe(200);

  const remove = await trpcMutation(page, 'field.removeSignedFieldWithToken', {
    token: recipient.token,
    fieldId: field.id,
  });
  expect(remove.status()).toBe(200);
});

test('[DOCUMENT_AUTH]: account access is enforced on qualified-signature (CSC) completion without a session', async ({
  page,
}) => {
  const { recipient, documentId } = await seedAccountAccessDocument();

  await prisma.envelope.update({ where: { id: recipient.envelopeId }, data: { signatureLevel: 'AES' } });

  const complete = await trpcMutation(page, 'recipient.completeDocumentWithToken', {
    token: recipient.token,
    documentId,
  });
  expect(complete.status()).toBe(401);

  const cscSign = await trpcMutation(page, 'enterprise.csc.signEnvelope', {
    recipientToken: recipient.token,
    sessionId: 'forged-session',
  });
  expect(cscSign.status()).toBe(401);

  const cscRequests = await prisma.documentAuditLog.count({
    where: { envelopeId: recipient.envelopeId, type: 'DOCUMENT_RECIPIENT_CSC_SIGN_REQUESTED' },
  });
  expect(cscRequests).toBe(0);
});
