import { UpdateType, type Authenticator, type CrudEntry, type MutationUploader } from '@powersync/react-native';
import type { SupabaseClient } from '@supabase/supabase-js';

import { supabase } from './supabase';

/// Postgres Response codes that we cannot recover from by retrying.
const FATAL_RESPONSE_CODES = [
  // Class 22 — Data Exception
  // Examples include data type mismatch.
  new RegExp('^22...$'),
  // Class 23 — Integrity Constraint Violation.
  // Examples include NOT NULL, FOREIGN KEY and UNIQUE violations.
  new RegExp('^23...$'),
  // INSUFFICIENT PRIVILEGE - typically a row-level security violation
  new RegExp('^42501$')
];

export class Connector implements Authenticator {
  supabaseClient: SupabaseClient;
  private refreshRequired = false;

  constructor() {
    this.supabaseClient = supabase;
  }

  async resolveCredentials(): Promise<string> {
    const {
      data: { session },
      error
    } = this.refreshRequired
      ? await this.supabaseClient.auth.refreshSession()
      : await this.supabaseClient.auth.getSession();

    if (!session || error) {
      throw new Error(`Could not fetch Supabase credentials: ${error}`);
    }

    console.debug('session expires at', session.expires_at);

    this.refreshRequired = false;
    return session.access_token;
  }

  invalidateCredentials(): void {
    this.refreshRequired = true;
  }

  readonly upload: MutationUploader = async ({ database }) => {
    const transaction = await database.getNextCrudTransaction();

    if (!transaction) {
      return;
    }

    let lastOp: CrudEntry | null = null;
    try {
      // Note: If transactional consistency is important, use database functions
      // or edge functions to process the entire transaction in a single call.
      for (const op of transaction.crud) {
        lastOp = op;

        // Without a session, the Supabase client sends the anon key instead. Row-level security then skips updates and
        // deletes without an error and rejects inserts, so either way these changes would be lost. Throwing keeps them
        // in the upload queue until there is a session again.
        const { data, error } = await this.supabaseClient.auth.getSession();
        if (!data.session) {
          throw new Error(`Could not upload without a Supabase session: ${error}`);
        }

        const table = this.supabaseClient.from(op.table);
        let result: any;
        switch (op.op) {
          case UpdateType.PUT: {
            const record = { ...op.opData, id: op.id };
            result = await table.upsert(record);
            break;
          }
          case UpdateType.PATCH:
            result = await table.update(op.opData ?? {}).eq('id', op.id);
            break;
          case UpdateType.DELETE:
            result = await table.delete().eq('id', op.id);
            break;
        }

        if (result.error) {
          console.error(result.error);
          result.error.message = `Could not update Supabase. Received error: ${result.error.message}`;
          throw result.error;
        }
      }

      await transaction.complete();
    } catch (ex: any) {
      console.debug(ex);
      const isFatalPostgresError =
        typeof ex.code == 'string' && FATAL_RESPONSE_CODES.some((regex) => regex.test(ex.code));
      const isFatalHttpError = typeof ex.status === 'number' && ex.status >= 400 && ex.status < 500;

      if (isFatalPostgresError || isFatalHttpError) {
        /**
         * Instead of blocking the queue with these errors,
         * discard the (rest of the) transaction.
         *
         * Note that these errors typically indicate a bug in the application.
         * If protecting against data loss is important, save the failing records
         * elsewhere instead of discarding, and/or notify the user.
         */
        console.error('Data upload error - discarding:', lastOp, ex);
        await transaction.complete();
      } else {
        // Error may be retryable - e.g. network error or temporary server error.
        // Throwing an error here causes this call to be retried after a delay.
        throw ex;
      }
    }
  };
}
