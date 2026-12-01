import { executeTspSign } from '@documenso/ee/server-only/signing/csc/execute-tsp-sign';
import { AppError, AppErrorCode } from '@documenso/lib/errors/app-error';
import { assertRecipientAccountAccess } from '@documenso/lib/server-only/document/assert-recipient-account-access';
import { prisma } from '@documenso/prisma';

import { procedure } from '../trpc';
import { ZCscSignEnvelopeRequestSchema, ZCscSignEnvelopeResponseSchema } from './csc-sign-envelope.types';

/**
 * Internal mutation that drives the CSC TSP sign-time pipeline.
 *
 * `executeTspSign` does the heavy lifting (capture → batched signHash →
 * embed → tx). This route wraps it in a 15s `Promise.race` so an unresponsive
 * TSP surfaces as `CSC_TSP_TIMEOUT` instead of hanging the request. The
 * idle-timer is a soft cap on TSP round-trip latency; the underlying tx
 * keeps running on the server until it completes or errors.
 */

const SIGN_TIMEOUT_MS = 15_000;

export const cscSignEnvelopeRoute = procedure
  .input(ZCscSignEnvelopeRequestSchema)
  .output(ZCscSignEnvelopeResponseSchema)
  .mutation(async ({ input, ctx }) => {
    const recipient = await prisma.recipient.findFirst({
      where: { token: input.recipientToken },
      select: {
        authOptions: true,
        email: true,
        envelopeId: true,
        token: true,
        envelope: { select: { authOptions: true } },
      },
    });

    // executeTspSign (packages/ee) checks the recipient token only. Enforce
    // Require-account access here so the CSC path matches the SES paths.
    if (recipient) {
      await assertRecipientAccountAccess({
        documentAuthOptions: recipient.envelope.authOptions,
        recipient,
        userId: ctx.user?.id,
      });
    }

    const result = await Promise.race([
      executeTspSign({
        sessionId: input.sessionId,
        recipientToken: input.recipientToken,
        requestMetadata: ctx.metadata.requestMetadata,
      }),
      new Promise<never>((_, reject) =>
        setTimeout(
          () =>
            reject(
              new AppError(AppErrorCode.CSC_TSP_TIMEOUT, {
                message: 'CSC TSP did not respond within 15s.',
              }),
            ),
          SIGN_TIMEOUT_MS,
        ),
      ),
    ]);

    return result;
  });
