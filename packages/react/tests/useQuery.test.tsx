import * as commonSdk from '@powersync/common';
import { toCompilableQuery, wrapPowerSyncWithDrizzle } from '@powersync/drizzle-driver';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { eq } from 'drizzle-orm';
import { sqliteTable, text } from 'drizzle-orm/sqlite-core';
import pDefer from 'p-defer';
import React, { useEffect } from 'react';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { PowerSyncContext } from '../src/hooks/PowerSyncContext';
import { useQuery } from '../src/hooks/watched/useQuery';
import { useWatchedQuerySubscription } from '../src/hooks/watched/useWatchedQuerySubscription';
import { QueryResult } from '../src/hooks/watched/watch-types';
import { openPowerSync } from './utils';

describe('useQuery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cleanup(); // Cleanup the DOM after each test
  });

  type WrapperArgs = { children: React.ReactNode; db: commonSdk.CommonPowerSyncDatabase };

  const baseWrapper = ({ children, db }: WrapperArgs) => (
    <PowerSyncContext.Provider value={db}>{children}</PowerSyncContext.Provider>
  );

  /**
   * Watches both the database logger (the structured record) and `console.error` (what a developer
   * actually sees, since the default logger forwards error records there).
   */
  const spyOnErrorLogs = (db: commonSdk.AbstractPowerSyncDatabase) => {
    const logger = vi.spyOn(db.logger, 'log');
    const consoleError = vi.spyOn(console, 'error');
    onTestFinished(() => {
      logger.mockRestore();
      consoleError.mockRestore();
    });
    return { logger, consoleError };
  };

  const expectLoggedError = (
    spies: ReturnType<typeof spyOnErrorLogs>,
    expectedMessage: string,
    expectedLogMessage = 'Error in watched query'
  ) => {
    const errorRecords = spies.logger.mock.calls
      .map(([record]) => record)
      .filter((record) => record.level >= commonSdk.LogLevels.error);

    expect(errorRecords.length).toBeGreaterThan(0);
    // The log has to carry the underlying error, otherwise it does not help with discovery.
    expect(
      errorRecords.some(
        (record) => record.message.includes(expectedLogMessage) && (record.error as Error)?.message == expectedMessage
      )
    ).toBe(true);
    // The issue reports an empty console, so assert on the actual developer-visible output too.
    expect(
      spies.consoleError.mock.calls.some(
        ([message, error]) =>
          typeof message == 'string' &&
          message.includes(expectedLogMessage) &&
          (error as Error)?.message == expectedMessage
      )
    ).toBe(true);
  };

  const testCases = [
    {
      mode: 'normal',
      wrapper: baseWrapper
    },
    {
      mode: 'StrictMode',
      wrapper: ({ children, db }: WrapperArgs) => <React.StrictMode>{baseWrapper({ children, db })}</React.StrictMode>
    }
  ];

  testCases.forEach(({ mode, wrapper: testWrapper }) => {
    describe(`in ${mode}`, () => {
      it('should set isLoading to true on initial load', async () => {
        const db = await openPowerSync();
        const { result } = renderHook(() => useQuery('SELECT * from lists'), {
          wrapper: ({ children }) => testWrapper({ children, db })
        });
        const currentResult = result.current;
        expect(currentResult.isLoading).toEqual(true);
      });

      it('does not leak a watched query when unmounted', async () => {
        const db = await openPowerSync();

        function countUpdateListeners() {
          let found = 0;
          db.database.iterateListeners((l) => {
            if (l.tablesUpdated) {
              found++;
            }
          });
          return found;
        }

        const baseline = countUpdateListeners();

        const { result, unmount } = renderHook(() => useQuery('SELECT * from lists'), {
          wrapper: ({ children }) => testWrapper({ children, db })
        });

        await waitFor(() => {
          expect(result.current.isLoading).toEqual(false);
        });

        // Only a single active watched query should be subscribed, even though effects
        // (and, in older/buggy versions, render-body side effects) may run twice in Strict Mode.
        await waitFor(() => {
          expect(countUpdateListeners()).toStrictEqual(baseline + 1);
        });

        unmount();

        await waitFor(() => {
          expect(countUpdateListeners()).toStrictEqual(baseline);
        });
      });

      it('should set error when error occurs and runQueryOnce flag is set', async () => {
        const db = await openPowerSync();

        const { result } = renderHook(() => useQuery('SELECT * from faketable', [], { runQueryOnce: true }), {
          wrapper: ({ children }) => testWrapper({ children, db })
        });

        await waitFor(
          async () => {
            expect(result.current.error?.message).equal('no such table: faketable');
          },
          { timeout: 500, interval: 100 }
        );
      });

      it('should set error when error occurs with watched query', async () => {
        const db = await openPowerSync();

        const { result } = renderHook(() => useQuery('SELECT * from faketable', []), {
          wrapper: ({ children }) => testWrapper({ children, db })
        });

        await waitFor(
          async () => {
            expect(result.current.error?.message).equals('no such table: faketable');
          },
          { timeout: 500, interval: 100 }
        );
      });

      it('should log the error when a watched query fails to resolve its tables', async () => {
        const db = await openPowerSync();
        const spies = spyOnErrorLogs(db);

        renderHook(() => useQuery('SELECT * from faketable', []), {
          wrapper: ({ children }) => testWrapper({ children, db })
        });

        await waitFor(async () => expectLoggedError(spies, 'no such table: faketable'), {
          timeout: 2000,
          interval: 100
        });
      });

      it('should log the error when a watched query fails while executing', async () => {
        const db = await openPowerSync();
        const spies = spyOnErrorLogs(db);

        // The tables of this query resolve successfully, the failure only happens once the query is
        // executed. This is the path a query builder such as Kysely takes when the generated SQL is
        // valid but execution fails at runtime.
        const sql = 'SELECT * from lists WHERE name = ?';
        const query: commonSdk.CompilableQuery<any> = {
          compile: () => ({ sql, parameters: ['a name'] }),
          execute: async () => {
            throw new Error('simulated execute failure');
          }
        };

        renderHook(() => useQuery(query), {
          wrapper: ({ children }) => testWrapper({ children, db })
        });

        await waitFor(async () => expectLoggedError(spies, 'simulated execute failure'), {
          timeout: 2000,
          interval: 100
        });

        renderHook(() => useQuery(query, [], { runQueryOnce: true }), {
          wrapper: ({ children }) => testWrapper({ children, db })
        });

        await waitFor(
          async () => expectLoggedError(spies, 'simulated execute failure', `Error in watched query: ${sql}`),
          {
            timeout: 2000,
            interval: 100
          }
        );
      });

      it('should log the error when a query with the runQueryOnce flag fails', async () => {
        const db = await openPowerSync();
        const spies = spyOnErrorLogs(db);

        renderHook(() => useQuery('SELECT * from faketable', [], { runQueryOnce: true }), {
          wrapper: ({ children }) => testWrapper({ children, db })
        });

        await waitFor(async () => expectLoggedError(spies, 'no such table: faketable'), {
          timeout: 2000,
          interval: 100
        });
      });

      it('should rerun the query when refresh is used', async () => {
        const db = await openPowerSync();
        const getAllSpy = vi.spyOn(db, 'getAll');

        const { result } = renderHook(() => useQuery('SELECT * from lists', [], { runQueryOnce: true }), {
          wrapper: ({ children }) => testWrapper({ children, db })
        });

        expect(result.current.isLoading).toEqual(true);

        let refresh: undefined | (() => Promise<void>);

        await waitFor(
          () => {
            const currentResult = result.current;
            refresh = currentResult.refresh;
            expect(currentResult.isLoading).toEqual(false);
            expect(getAllSpy).toHaveBeenCalledTimes(1);
          },
          { timeout: 500, interval: 100 }
        );

        // Keep the refreshed query pending so that we can observe the state while it runs.
        const pendingQuery = pDefer<void>();
        getAllSpy.mockImplementationOnce(async () => {
          await pendingQuery.promise;
          return [];
        });

        let refreshDone: Promise<void>;
        act(() => {
          refreshDone = refresh!();
        });

        // isLoading only describes the initial load, refreshing should only report isFetching.
        expect(result.current.isFetching).toEqual(true);
        expect(result.current.isLoading).toEqual(false);

        pendingQuery.resolve();
        await act(() => refreshDone);

        expect(getAllSpy).toHaveBeenCalledTimes(2);
        expect(result.current.isFetching).toEqual(false);
      });

      it('should accept compilable queries', async () => {
        const db = await openPowerSync();

        const { result } = renderHook(
          () => useQuery({ execute: () => [] as any, compile: () => ({ sql: 'SELECT * from lists', parameters: [] }) }),
          { wrapper: ({ children }) => testWrapper({ children, db }) }
        );
        const currentResult = result.current;
        expect(currentResult.isLoading).toEqual(true);
      });

      it('should react to updated queries (simple update)', async () => {
        const db = await openPowerSync();

        let updateParameters = (params: string[]): void => {};
        const newParametersPromise = new Promise<string[]>((resolve) => {
          updateParameters = resolve;
        });

        await db.execute(/* sql */ `
          INSERT INTO
            lists (id, name)
          VALUES
            (uuid (), 'first'),
            (uuid (), 'second')
        `);

        type TestEvent = {
          parameters: string[];
          hookResults: QueryResult<any>;
        };

        const hookEvents: TestEvent[] = [];

        const query = () => {
          const [parameters, setParameters] = React.useState<string[]>(['first']);

          useEffect(() => {
            // allow updating the parameters externally
            newParametersPromise.then((params) => setParameters(params));
          }, []);

          const result = useQuery('SELECT * FROM lists WHERE name = ?', parameters);
          hookEvents.push({
            parameters,
            hookResults: result
          });
          return result;
        };

        const { result } = renderHook(query, { wrapper: ({ children }) => testWrapper({ children, db }) });

        // We should only receive the first list due to the WHERE clause
        await vi.waitFor(
          () => {
            expect(result.current.data[0]?.name).toEqual('first');
          },
          { timeout: 500, interval: 100 }
        );

        // Verify that the fetching status was correlated to the parameters
        const firstResultEvent = hookEvents.find((event) => event.hookResults.data.length == 1);
        expect(firstResultEvent).toBeDefined();
        // Fetching should be false as soon as the results were made available
        expect(firstResultEvent?.hookResults.isFetching).false;

        // Now update the parameter
        updateParameters(['second']);

        // We should now only receive the second list due to the WHERE clause and updated parameter
        await vi.waitFor(
          () => {
            expect(result.current.data[0]?.name).toEqual('second');
          },
          { timeout: 500, interval: 100 }
        );

        // finds the first result where the parameters have changed
        const secondFetchingEvent = hookEvents.find((event) => event.parameters[0] == 'second');
        expect(secondFetchingEvent).toBeDefined();
        // We should immediately report that we are fetching once we detect new params
        expect(secondFetchingEvent?.hookResults.isFetching).true;
        // and why: the rows still returned belong to the previous parameters
        expect(secondFetchingEvent?.hookResults.fetchReason).toEqual('settings-changed');
        expect(secondFetchingEvent?.hookResults.data[0]?.name).toEqual('first');
        // The first load reports 'initial', settled results report no reason
        expect(hookEvents[0]?.hookResults.fetchReason).toEqual('initial');
        expect(firstResultEvent?.hookResults.fetchReason).toBeUndefined();
        expect(result.current.fetchReason).toBeUndefined();
      });

      it('should react to updated queries (many updates)', async () => {
        const db = await openPowerSync();

        await db.execute(/* sql */ `
          INSERT INTO
            lists (id, name)
          VALUES
            (uuid (), 'first'),
            (uuid (), 'second')
        `);

        type TestEvent = {
          parameters: string[];
          hookResults: QueryResult<any>;
        };

        const hookEvents: TestEvent[] = [];

        const queryObserver = new commonSdk.BaseObserver();
        const baseQuery = 'SELECT * FROM lists WHERE name = ?';
        const query = () => {
          const [query, setQuery] = React.useState({
            sql: baseQuery,
            params: ['']
          });

          useEffect(() => {
            // allow updating the parameters externally
            queryObserver.registerListener({
              queryUpdated: (query) => setQuery(query)
            });
          }, []);

          const result = useQuery(query.sql, query.params);
          hookEvents.push({
            parameters: query.params,
            hookResults: result
          });
          return result;
        };

        const { result } = renderHook(query, { wrapper: ({ children }) => testWrapper({ children, db }) });
        // let the hook render once, and immediately update the query
        queryObserver.iterateListeners((l) =>
          l.queryUpdated?.({
            sql: baseQuery,
            params: ['first']
          })
        );

        // Wait for the first result to be emitted
        await vi.waitFor(
          () => {
            expect(result.current.data[0]?.name).toEqual('first');
            expect(result.current.isFetching).false;
            expect(result.current.isLoading).false;
          },
          { timeout: 500, interval: 100 }
        );

        // We changed the params before the initial query could execute (we changed the params immediately)
        // We should not see isLoading=false for the first set of params
        expect(
          hookEvents.find((event) => event.parameters[0] == '' && event.hookResults.isLoading == false)
        ).toBeUndefined();
        // We should have an event where this was both loading and fetching
        expect(
          hookEvents.find(
            (event) =>
              event.parameters[0] == 'first' &&
              event.hookResults.isLoading == true &&
              event.hookResults.isFetching == true
          )
        ).toBeDefined();
        // We should not have any event where isLoading or isFetching is false without data being presented
        expect(
          hookEvents.find(
            (event) =>
              event.parameters[0] == 'first' &&
              (event.hookResults.isLoading || event.hookResults.isFetching) == false &&
              event.hookResults.data[0]?.name != 'first'
          )
        ).toBeUndefined();

        // Verify that the fetching status was correlated to the parameters
        const firstResultEvent = hookEvents.find((event) => event.hookResults.data.length == 1);
        expect(firstResultEvent).toBeDefined();
        // Fetching should be false as soon as the results were made available
        expect(firstResultEvent?.hookResults.isFetching).false;

        // Now update the parameter with something which will cause an error
        queryObserver.iterateListeners((l) =>
          l.queryUpdated?.({
            sql: 'select this is a broken query',
            params: ['error']
          })
        );

        // wait for the error to have been found
        await vi.waitFor(
          () => {
            expect(result.current.error).not.equal(null);
            expect(result.current.isFetching).false;
          },
          { timeout: 500, interval: 100 }
        );

        // The error should not be present before isFetching is false
        expect(
          hookEvents.find((event) => event.hookResults.error != null && event.hookResults.isFetching == true)
        ).toBeUndefined();
        // there should not be any results where the fetching status is false, but the error is not presented
        expect(
          hookEvents.find(
            (event) =>
              event.parameters[0] == 'error' &&
              event.hookResults.error == null &&
              (event.hookResults.isFetching || event.hookResults.isLoading) == false
          )
        ).toBeUndefined();

        queryObserver.iterateListeners((l) =>
          l.queryUpdated?.({
            sql: baseQuery,
            params: ['second']
          })
        );

        // We should now only receive the second list due to the WHERE clause and updated parameter
        await vi.waitFor(
          () => {
            expect(result.current.data[0]?.name).toEqual('second');
            expect(result.current.error).toBeUndefined();
            expect(result.current.isFetching).false;
            expect(result.current.isLoading).false;
          },
          { timeout: 500, interval: 100 }
        );

        const secondFetchingEvent = hookEvents.find((event) => event.parameters[0] == 'second');
        expect(secondFetchingEvent).toBeDefined();
        // We should immediately report that we are fetching once we detect new params
        expect(secondFetchingEvent?.hookResults.isFetching).true;
        // We should never have reported that fetching was false before the results were present
        expect(
          hookEvents.find(
            (event) =>
              event.parameters[0] == 'second' &&
              event.hookResults.data[0]?.name != 'second' &&
              event.hookResults.isFetching == false
          )
        ).toBeUndefined();
      });

      it('should react to updated queries (immediate updates)', async () => {
        const db = await openPowerSync();

        await db.execute(/* sql */ `
          INSERT INTO
            lists (id, name)
          VALUES
            (uuid (), 'first'),
            (uuid (), 'second'),
            (uuid (), 'third')
        `);

        type TestEvent = {
          parameters: number[];
          hookResults: QueryResult<any>;
        };

        const hookEvents: TestEvent[] = [];

        const baseQuery = 'SELECT * FROM lists LIMIT ?';

        const query = () => {
          const [query, setQuery] = React.useState({
            sql: baseQuery,
            params: [1]
          });

          // Change the params after the first render
          useEffect(() => {
            setQuery({
              sql: baseQuery,
              params: [2]
            });
          }, []);

          const result = useQuery(query.sql, query.params);
          hookEvents.push({
            parameters: query.params,
            hookResults: result
          });
          return result;
        };

        const { result } = renderHook(query, { wrapper: ({ children }) => testWrapper({ children, db }) });
        // Wait for the first result to be emitted
        await vi.waitFor(
          () => {
            expect(result.current.data.length).toEqual(2);
            expect(result.current.isFetching).false;
            expect(result.current.isLoading).false;
          },
          { timeout: 500, interval: 100 }
        );

        console.log(JSON.stringify(hookEvents));

        // We changed the params before the initial query could execute (we changed the params immediately)
        // We should not see isLoading=false for the first set of params
        expect(
          hookEvents.find(
            (event) =>
              event.parameters[0] == 1 &&
              (event.hookResults.isLoading == false || event.hookResults.isFetching == false)
          )
        ).toBeUndefined();
        // We should have an event where this was both loading and fetching
        expect(
          hookEvents.find(
            (event) =>
              event.parameters[0] == 1 && event.hookResults.isLoading == true && event.hookResults.isFetching == true
          )
        ).toBeDefined();

        // We should not have any event where isLoading or isFetching is false without data being presented
        expect(
          hookEvents.find(
            (event) =>
              event.parameters[0] == 1 &&
              (event.hookResults.isLoading || event.hookResults.isFetching) == false &&
              event.hookResults.data.length != 1
          )
        ).toBeUndefined();

        expect(
          hookEvents.find(
            (event) =>
              event.parameters[0] == 2 &&
              (event.hookResults.isLoading || event.hookResults.isFetching) == false &&
              event.hookResults.data.length != 2
          )
        ).toBeUndefined();

        expect(
          hookEvents.find(
            (event) =>
              event.parameters[0] == 2 &&
              (event.hookResults.isLoading && event.hookResults.isFetching) == false &&
              event.hookResults.data.length == 2
          )
        ).toBeDefined();
      });

      it('should execute compatible queries', async () => {
        const db = await openPowerSync();

        const query = () =>
          useQuery({
            execute: () => [{ test: 'custom' }] as any,
            compile: () => ({ sql: 'SELECT * from lists', parameters: [] })
          });
        const { result } = renderHook(query, { wrapper: ({ children }) => testWrapper({ children, db }) });

        await vi.waitFor(
          () => {
            expect(result.current.data[0]?.test).toEqual('custom');
          },
          { timeout: 500, interval: 100 }
        );
      });

      it('should react to updated queries (Explicit Drizzle DB)', async () => {
        const db = await openPowerSync();

        const lists = sqliteTable('lists', {
          id: text('id'),
          name: text('name')
        });

        const drizzleDb = wrapPowerSyncWithDrizzle(db, {
          schema: {
            lists
          }
        });

        let updateParameters = (params: string): void => {};
        const newParametersPromise = new Promise<string>((resolve) => {
          updateParameters = resolve;
        });

        await db.execute(/* sql */ `
          INSERT INTO
            lists (id, name)
          VALUES
            (uuid (), 'first'),
            (uuid (), 'second')
        `);

        const query = () => {
          const [name, setName] = React.useState<string>('first');
          const drizzleQuery = drizzleDb.select().from(lists).where(eq(lists.name, name));

          useEffect(() => {
            // allow updating the parameters externally
            newParametersPromise.then((params) => setName(params));
          }, []);

          return useQuery(toCompilableQuery(drizzleQuery));
        };

        const { result } = renderHook(query, { wrapper: ({ children }) => testWrapper({ children, db }) });

        // We should only receive the first list due to the WHERE clause
        await vi.waitFor(
          () => {
            expect(result.current.data[0]?.name).toEqual('first');
          },
          { timeout: 500, interval: 100 }
        );

        // Now update the parameter
        updateParameters('second');

        // We should now only receive the second list due to the WHERE clause and updated parameter
        await vi.waitFor(
          () => {
            expect(result.current.data[0]?.name).toEqual('second');
          },
          { timeout: 500, interval: 100 }
        );
      });

      it('should react to updated queries', async () => {
        const db = await openPowerSync();

        let updateParameters = (params: string[]): void => {};
        const newParametersPromise = new Promise<string[]>((resolve) => {
          updateParameters = resolve;
        });

        await db.execute(/* sql */ `
          INSERT INTO
            lists (id, name)
          VALUES
            (uuid (), 'first'),
            (uuid (), 'second')
        `);

        const query = () => {
          const [parameters, setParameters] = React.useState<string[]>(['first']);

          useEffect(() => {
            // allow updating the parameters externally
            newParametersPromise.then((params) => setParameters(params));
          }, []);

          const query = React.useMemo(() => {
            return {
              execute: () => db.getAll<{ name: string }>('SELECT * FROM lists WHERE name = ?', parameters),
              compile: () => ({ sql: 'SELECT * FROM lists WHERE name = ?', parameters })
            };
          }, [parameters]);

          return useQuery(query);
        };

        const { result } = renderHook(query, { wrapper: ({ children }) => testWrapper({ children, db }) });

        // We should only receive the first list due to the WHERE clause
        await vi.waitFor(
          () => {
            expect(result.current.data[0]?.name).toEqual('first');
          },
          { timeout: 500, interval: 100 }
        );

        // Now update the parameter
        updateParameters(['second']);

        // We should now only receive the second list due to the WHERE clause and updated parameter
        await vi.waitFor(
          () => {
            expect(result.current.data[0]?.name).toEqual('second');
          },
          { timeout: 500, interval: 100 }
        );
      });

      it('sohuld allow changing parameter array size', async () => {
        const db = await openPowerSync();

        let currentQuery = { sql: 'SELECT ? AS a', params: ['foo'] };
        let listeners: (() => void)[] = [];

        const query = () => {
          const current = React.useSyncExternalStore(
            (onChange) => {
              listeners.push(onChange);
              return () => listeners.splice(listeners.indexOf(onChange), 1);
            },
            () => currentQuery
          );

          return useQuery(current.sql, current.params);
        };

        const { result } = renderHook(query, { wrapper: ({ children }) => testWrapper({ children, db }) });

        await vi.waitFor(
          () => {
            expect(result.current.data).toStrictEqual([{ a: 'foo' }]);
          },
          { timeout: 500, interval: 50 }
        );

        // Now update the parameter
        act(() => {
          currentQuery = { sql: 'SELECT ? AS a, ? AS b', params: ['foo', 'bar'] };
          for (const listener of listeners) {
            listener();
          }
        });

        await vi.waitFor(
          () => {
            expect(result.current.data).toStrictEqual([{ a: 'foo', b: 'bar' }]);
          },
          { timeout: 500, interval: 50 }
        );
      });

      it('should show an error if parsing the query results in an error', async () => {
        const db = await openPowerSync();

        const { result } = renderHook(
          () =>
            useQuery({
              execute: () => [] as any,
              compile: () => {
                throw new Error('error');
              }
            }),
          { wrapper: ({ children }) => testWrapper({ children, db }) }
        );

        await waitFor(
          async () => {
            const currentResult = result.current;
            expect(currentResult.isLoading).toEqual(false);
            expect(currentResult.isFetching).toEqual(false);
            expect(currentResult.data).toEqual([]);
            expect(currentResult.error).toEqual(Error('error'));
          },
          { timeout: 500, interval: 100 }
        );
      });

      it.for([[false], [true]])(
        `should report compile errors and recover (runQueryOnce: %s)`,
        async ([runQueryOnce]) => {
          const db = await openPowerSync();
          await db.execute(`INSERT INTO lists (id, name) VALUES (uuid(), 'list')`);

          const execute = vi.fn(async () => [] as { name: string }[]);
          const failingQuery: commonSdk.CompilableQuery<{ name: string }> = {
            execute,
            compile: () => {
              throw new Error('compile failed');
            }
          };
          const validQuery: commonSdk.CompilableQuery<{ name: string }> = {
            execute: () => db.getAll<{ name: string }>('SELECT name FROM lists'),
            compile: () => ({ sql: 'SELECT name FROM lists', parameters: [] })
          };

          const { result, rerender } = renderHook(({ query }) => useQuery(query, [], { runQueryOnce }), {
            wrapper: ({ children }) => testWrapper({ children, db }),
            initialProps: { query: failingQuery }
          });

          // The error is reported synchronously, without having to wait for any query to run.
          const errorResult = result.current;
          expect(errorResult.isLoading).toEqual(false);
          expect(errorResult.isFetching).toEqual(false);
          expect(errorResult.data).toEqual([]);
          expect(errorResult.error?.message).toEqual('compile failed');

          // Re-rendering with the same failing query should keep a stable result.
          rerender({ query: failingQuery });
          expect(result.current).toBe(errorResult);
          expect(execute).not.toHaveBeenCalled();

          // Switching to a valid query should clear the error and load results.
          rerender({ query: validQuery });
          await waitFor(
            () => {
              expect(result.current.error).toBeUndefined();
              expect(result.current.isLoading).toEqual(false);
              expect(result.current.data).toEqual([{ name: 'list' }]);
            },
            { timeout: 500, interval: 100 }
          );
        }
      );

      it('should use an existing WatchedQuery instance', async () => {
        const db = await openPowerSync();

        // This query can be instantiated once and reused.
        // The query retains it's state and will not re-fetch the data unless the result changes.
        // This is useful for queries that are used in multiple components.
        const listsQuery = db
          .query<{ id: string; name: string }>({ sql: `SELECT * FROM lists`, parameters: [] })
          .differentialWatch();

        const { result } = renderHook(() => useWatchedQuerySubscription(listsQuery), {
          wrapper: ({ children }) => testWrapper({ children, db })
        });

        expect(result.current.isLoading).toEqual(true);

        await waitFor(
          async () => {
            const { current } = result;
            expect(current.isLoading).toEqual(false);
          },
          { timeout: 500, interval: 100 }
        );

        // This should trigger an update
        await db.execute('INSERT INTO lists(id, name) VALUES (uuid(), ?)', ['aname']);

        await waitFor(
          async () => {
            const { current } = result;
            expect(current.data.length).toEqual(1);
          },
          { timeout: 500, interval: 100 }
        );

        // now use the same query again, the result should be available immediately
        const { result: newResult } = renderHook(() => useWatchedQuerySubscription(listsQuery), {
          wrapper: ({ children }) => testWrapper({ children, db })
        });
        expect(newResult.current.isLoading).toEqual(false);
        expect(newResult.current.data.length).toEqual(1);
      });

      it('should be able to switch between single and watched query', async () => {
        const db = await openPowerSync();

        let changeRunOnce: React.Dispatch<React.SetStateAction<boolean>>;
        const { result } = renderHook(
          () => {
            const [runOnce, setRunOnce] = React.useState(true);
            changeRunOnce = setRunOnce;

            return useQuery('SELECT * FROM lists WHERE name = ?', ['aname'], { runQueryOnce: runOnce });
          },
          { wrapper: ({ children }) => testWrapper({ children, db }) }
        );

        // Wait for the query to run once.
        await waitFor(
          async () => {
            const { current } = result;
            expect(current.isLoading).toEqual(false);
          },
          { timeout: 500, interval: 100 }
        );

        // Then switch to watched queries.
        act(() => changeRunOnce(false));
        expect(result.current.isLoading).toBeTruthy();

        await waitFor(
          async () => {
            const { current } = result;
            expect(current.isLoading).toEqual(false);
          },
          { timeout: 500, interval: 100 }
        );

        // Because we're watching, this should trigger an update.
        await db.execute('INSERT INTO lists(id, name) VALUES (uuid(), ?)', ['aname']);
        await waitFor(
          async () => {
            const { current } = result;
            expect(current.data.length).toEqual(1);
          },
          { timeout: 500, interval: 100 }
        );
      });

      it('should emit reordered data when the sort order changes with a rowComparator', async () => {
        const db = await openPowerSync();
        await db.execute('INSERT INTO lists(id, name) VALUES (?, ?), (?, ?)', ['1', 'a', '2', 'b']);

        const { result, rerender } = renderHook(
          ({ order }) =>
            useQuery<{ id: string; name: string }>(`SELECT id, name FROM lists ORDER BY name ${order}`, [], {
              rowComparator: {
                keyBy: (item) => item.id,
                compareBy: (item) => JSON.stringify(item)
              }
            }),
          {
            wrapper: ({ children }) => testWrapper({ children, db }),
            initialProps: { order: 'ASC' }
          }
        );

        await waitFor(
          () => {
            expect(result.current.data.map((row) => row.name)).toEqual(['a', 'b']);
          },
          { timeout: 500, interval: 100 }
        );

        rerender({ order: 'DESC' });

        await waitFor(
          () => {
            expect(result.current.data.map((row) => row.name)).toEqual(['b', 'a']);
          },
          { timeout: 500, interval: 100 }
        );
      });

      it('should emit result data when query changes', async () => {
        const db = await openPowerSync();
        const { result } = renderHook(
          () =>
            useQuery('SELECT * FROM lists WHERE name = ?', ['aname'], {
              rowComparator: {
                keyBy: (item) => item.id,
                compareBy: (item) => JSON.stringify(item)
              }
            }),
          { wrapper: ({ children }) => testWrapper({ children, db }) }
        );

        expect(result.current.isLoading).toEqual(true);

        await waitFor(
          async () => {
            const { current } = result;
            expect(current.isLoading).toEqual(false);
          },
          { timeout: 500, interval: 100 }
        );

        // This should trigger an update
        await db.execute('INSERT INTO lists(id, name) VALUES (uuid(), ?)', ['aname']);

        await waitFor(
          async () => {
            const { current } = result;
            expect(current.data.length).toEqual(1);
          },
          { timeout: 500, interval: 100 }
        );

        const {
          current: { data }
        } = result;

        const deferred = pDefer();

        const baseGetAll = db.getAll;
        vi.spyOn(db, 'getAll').mockImplementation(async (sql, params) => {
          // Allow pausing this call in order to test isFetching
          await deferred.promise;
          return baseGetAll.call(db, sql, params);
        });

        // The number of calls should be incremented after we make a change
        await db.execute('INSERT INTO lists(id, name) VALUES (uuid(), ?)', ['anothername']);

        await waitFor(
          () => {
            expect(result.current.isFetching).toEqual(true);
          },
          { timeout: 500, interval: 100 }
        );

        // Allow the result to be returned
        deferred.resolve();

        // We should still read the data from the DB
        await waitFor(
          () => {
            expect(result.current.isFetching).toEqual(false);
          },
          { timeout: 500, interval: 100 }
        );

        // The data reference should be the same as the previous time
        expect(data == result.current.data).toEqual(true);
      });

      // Verifies backwards compatibility with the previous implementation (no comparison)
      it('should emit result data when data changes when not using rowComparator', async () => {
        const db = await openPowerSync();
        // Refetches after the initial load are caused by table changes here
        const refetchReasons = new Set<string | undefined>();
        const { result } = renderHook(
          () => {
            const hookResult = useQuery('SELECT * FROM lists WHERE name = ?', ['aname']);
            if (hookResult.isFetching && !hookResult.isLoading) {
              refetchReasons.add(hookResult.fetchReason);
            }
            return hookResult;
          },
          { wrapper: ({ children }) => testWrapper({ children, db }) }
        );

        expect(result.current.isLoading).toEqual(true);

        await waitFor(
          async () => {
            const { current } = result;
            expect(current.isLoading).toEqual(false);
          },
          { timeout: 500, interval: 100 }
        );

        // This should trigger an update
        await db.execute('INSERT INTO lists(id, name) VALUES (uuid(), ?)', ['aname']);

        // Keep track of the previous data reference
        let previousData = result.current.data;
        await waitFor(
          async () => {
            const { current } = result;
            expect(current.data.length).toEqual(1);
            previousData = current.data;
          },
          { timeout: 500, interval: 100 }
        );

        // This should still trigger an update since the underlying tables changed.
        await db.execute('INSERT INTO lists(id, name) VALUES (uuid(), ?)', ['noname']);

        // It's difficult to assert no update happened, but we can wait a bit
        await new Promise((resolve) => setTimeout(resolve, 1000));

        // It should be the same data array reference, no update should have happened
        expect(result.current.data == previousData).false;
        expect([...refetchReasons]).toEqual(['tables-changed']);
      });

      it('should handle dependent query parameter changes with correct state transitions', async () => {
        const db = await openPowerSync();

        await db.execute(/* sql */ `
          INSERT INTO
            lists (id, name)
          VALUES
            (uuid (), 'item1')
        `);

        // Track state transitions
        const stateTransitions: Array<{
          param: string | number;
          dataLength: number;
          isFetching: boolean;
          isLoading: boolean;
        }> = [];

        const testHook = () => {
          // First query that provides the parameter - starts with 0, then returns 1
          const { data: paramData } = useQuery('SELECT 1 as result;', []);
          const param = paramData?.[0]?.result ?? 0;

          // Second query that depends on the first query's result
          const { data, isFetching, isLoading } = useQuery('SELECT * FROM lists LIMIT ?', [param]);

          const currentState = {
            param: param,
            dataLength: data?.length || 0,
            isFetching: isFetching,
            isLoading: isLoading
          };

          stateTransitions.push(currentState);
          return currentState;
        };

        const { result } = renderHook(() => testHook(), {
          wrapper: ({ children }) => testWrapper({ children, db })
        });

        // Wait for final state
        await waitFor(
          () => {
            const { current } = result;
            expect(current.isLoading).toEqual(false);
            expect(current.isFetching).toEqual(false);
            expect(current.param).toEqual(1);
            expect(current.dataLength).toEqual(1);
          },
          { timeout: 500, interval: 100 }
        );

        // Find the first transition where param changed from 0 to 1
        const paramChangedIndex = stateTransitions.findIndex((transition) => transition.param === 1);
        expect(paramChangedIndex).toBeGreaterThan(0);

        // The very first render, before either query has had a chance to resolve.
        const initialState = stateTransitions[0];
        expect(initialState).toBeDefined();
        expect(initialState?.param).toEqual(0);
        expect(initialState?.dataLength).toEqual(0);
        expect(initialState?.isFetching).toEqual(true);
        expect(initialState?.isLoading).toEqual(true);

        // The transition where the param has changed, but the dependent query hasn't resolved yet.
        const paramChangedState = stateTransitions[paramChangedIndex];
        expect(paramChangedState).toBeDefined();
        expect(paramChangedState?.param).toEqual(1);
        expect(paramChangedState?.dataLength).toEqual(0);
        expect(paramChangedState?.isFetching).toEqual(true);

        // The final, settled state is guaranteed to be the last recorded transition, since the
        // `waitFor` above only resolves once `result.current` (the latest render) matches it.
        const finalState = stateTransitions[stateTransitions.length - 1];
        expect(finalState).toBeDefined();
        expect(finalState.param).toEqual(1);
        expect(finalState.dataLength).toEqual(1);
        expect(finalState.isFetching).toEqual(false);
        expect(finalState.isLoading).toEqual(false);
      });

      it('should forward throttleMs to the watched query', async () => {
        const db = await openPowerSync();
        const throttleMs = 1234;

        // Spy on the watched query construction to assert the option reaches it.
        // Asserting on the received option avoids depending on wall clock throttle windows.
        const baseCustomQuery = db.customQuery;
        let watchOptions: commonSdk.WatchedQueryOptions | undefined;

        vi.spyOn(db, 'customQuery').mockImplementation((query) => {
          const builder = baseCustomQuery.call(db, query);
          const baseWatch = builder.watch;

          // The hooks use the `watch` method if no rowComparator is set
          vi.spyOn(builder, 'watch').mockImplementation((buildOptions) => {
            watchOptions = buildOptions;
            return baseWatch.call(builder, buildOptions);
          });

          return builder;
        });

        renderHook(() => useQuery('SELECT * from lists', [], { throttleMs }), {
          wrapper: ({ children }) => testWrapper({ children, db })
        });

        await waitFor(
          async () => {
            expect(watchOptions?.throttleMs).toEqual(throttleMs);
          },
          { timeout: 500, interval: 100 }
        );
      });

      it('should forward throttleMs to the differential watched query', async () => {
        const db = await openPowerSync();
        const throttleMs = 1234;

        const baseCustomQuery = db.customQuery;
        let watchOptions: commonSdk.WatchedQueryOptions | undefined;

        vi.spyOn(db, 'customQuery').mockImplementation((query) => {
          const builder = baseCustomQuery.call(db, query);
          const baseDifferentialWatch = builder.differentialWatch;

          // The hooks use the `differentialWatch` method if a rowComparator is set
          vi.spyOn(builder, 'differentialWatch').mockImplementation((buildOptions) => {
            watchOptions = buildOptions;
            return baseDifferentialWatch.call(builder, buildOptions);
          });

          return builder;
        });

        renderHook(
          () =>
            useQuery('SELECT * from lists', [], {
              throttleMs,
              rowComparator: {
                keyBy: (item: { id: string }) => item.id,
                compareBy: (item: unknown) => JSON.stringify(item)
              }
            }),
          { wrapper: ({ children }) => testWrapper({ children, db }) }
        );

        await waitFor(
          async () => {
            expect(watchOptions?.throttleMs).toEqual(throttleMs);
          },
          { timeout: 500, interval: 100 }
        );
      });

      it('should only run watched query when active', async () => {
        const db = await openPowerSync();

        let calledExecute = false;
        let calledCompile = false;
        const query = {
          execute: () => {
            calledExecute = true;
            return [] as any;
          },
          compile: () => {
            calledCompile = true;
            return { sql: 'SELECT * FROM lists', parameters: [] };
          }
        };

        const { result } = renderHook(() => useQuery(query, [], { active: false }), {
          wrapper: ({ children }) => testWrapper({ children, db })
        });
        const currentResult = result.current;

        expect(currentResult.isLoading).toEqual(false);
        expect(currentResult.isFetching).toEqual(false);
        expect(currentResult.data).toEqual([]);
        expect(currentResult.error).toBeUndefined();
        expect(calledExecute).toEqual(false);
        expect(calledCompile).toEqual(false);
      });

      it('should only run differential watched query when active', async () => {
        const db = await openPowerSync();

        let calledExecute = false;
        let calledCompile = false;
        const query = {
          execute: () => {
            calledExecute = true;
            return [] as any;
          },
          compile: () => {
            calledCompile = true;
            return { sql: 'SELECT * FROM lists', parameters: [] };
          }
        };

        const { result } = renderHook(
          () =>
            useQuery(query, [], {
              active: false,
              rowComparator: {
                keyBy: (item) => item.id,
                compareBy: (item) => JSON.stringify(item)
              }
            }),
          {
            wrapper: ({ children }) => testWrapper({ children, db })
          }
        );
        const currentResult = result.current;

        expect(currentResult.isLoading).toEqual(false);
        expect(currentResult.isFetching).toEqual(false);
        expect(currentResult.data).toEqual([]);
        expect(currentResult.error).toBeUndefined();
        expect(calledExecute).toEqual(false);
        expect(calledCompile).toEqual(false);
      });

      it('should start syncing when setting active from false to true', async () => {
        const db = await openPowerSync();
        await db.execute('INSERT INTO lists(id, name) VALUES (uuid(), ?)', ['first']);

        let calledExecute = false;
        let calledCompile = false;
        const query = {
          execute: () => {
            calledExecute = true;
            return db.getAll<{ name: string }>('SELECT name FROM lists');
          },
          compile: () => {
            calledCompile = true;
            return { sql: 'SELECT name FROM lists', parameters: [] };
          }
        };

        const { result, rerender } = renderHook(({ active }) => useQuery(query, [], { active }), {
          wrapper: ({ children }) => testWrapper({ children, db }),
          initialProps: { active: false }
        });

        expect(result.current.isLoading).toEqual(false);
        expect(result.current.isFetching).toEqual(false);
        expect(result.current.data).toEqual([]);
        expect(calledExecute).toEqual(false);
        expect(calledCompile).toEqual(false);

        rerender({ active: true });

        // Activating the query should report a regular initial load.
        expect(result.current.isLoading).toEqual(true);
        expect(calledCompile).toEqual(true);

        await waitFor(
          () => {
            expect(result.current.isLoading).toEqual(false);
            expect(result.current.data.map((row) => row.name)).toEqual(['first']);
          },
          { timeout: 500, interval: 100 }
        );
        expect(calledExecute).toEqual(true);
        expect(result.current.error).toBeUndefined();

        // Once active, the query should behave like a regular watched query.
        await db.execute('INSERT INTO lists(id, name) VALUES (uuid(), ?)', ['second']);
        await waitFor(
          () => {
            expect(result.current.data.map((row) => row.name).sort()).toEqual(['first', 'second']);
          },
          { timeout: 500, interval: 100 }
        );
      });

      it('should stop watching and keep data when setting active from true to false', async () => {
        const db = await openPowerSync();
        await db.execute('INSERT INTO lists(id, name) VALUES (uuid(), ?)', ['first']);

        function countUpdateListeners() {
          let found = 0;
          db.database.iterateListeners((l) => {
            if (l.tablesUpdated) {
              found++;
            }
          });
          return found;
        }
        const baseline = countUpdateListeners();

        const { result, rerender } = renderHook(
          ({ active }) => useQuery<{ name: string }>('SELECT name FROM lists ORDER BY name', [], { active }),
          {
            wrapper: ({ children }) => testWrapper({ children, db }),
            initialProps: { active: true }
          }
        );

        await waitFor(
          () => {
            expect(result.current.data.map((row) => row.name)).toEqual(['first']);
            expect(countUpdateListeners()).toStrictEqual(baseline + 1);
          },
          { timeout: 500, interval: 100 }
        );

        rerender({ active: false });

        // The last loaded data is kept, but the query is no longer watched.
        expect(result.current.isLoading).toEqual(false);
        expect(result.current.isFetching).toEqual(false);
        expect(result.current.fetchReason).toBeUndefined();
        expect(result.current.data.map((row) => row.name)).toEqual(['first']);
        await waitFor(() => expect(countUpdateListeners()).toStrictEqual(baseline), { timeout: 500, interval: 100 });

        await db.execute('INSERT INTO lists(id, name) VALUES (uuid(), ?)', ['second']);
        await new Promise((resolve) => setTimeout(resolve, 100));
        expect(result.current.data.map((row) => row.name)).toEqual(['first']);
      });

      it('should resume from kept data when reactivating a watched query', async () => {
        const db = await openPowerSync();
        await db.execute('INSERT INTO lists(id, name) VALUES (uuid(), ?)', ['first']);

        const results: QueryResult<{ name: string }>[] = [];
        const { result, rerender } = renderHook(
          ({ active }) => {
            const result = useQuery<{ name: string }>('SELECT name FROM lists ORDER BY name', [], { active });
            results.push(result);
            return result;
          },
          {
            wrapper: ({ children }) => testWrapper({ children, db }),
            initialProps: { active: true }
          }
        );

        await waitFor(
          () => expect(result.current.data.map((row) => row.name)).toEqual(['first']),
          { timeout: 500, interval: 100 }
        );

        rerender({ active: false });
        await db.execute('INSERT INTO lists(id, name) VALUES (uuid(), ?)', ['second']);

        results.length = 0;
        rerender({ active: true });

        // Reactivating reloads in the background while still reporting the kept data.
        expect(result.current.isLoading).toEqual(false);
        expect(result.current.isFetching).toEqual(true);
        expect(result.current.fetchReason).toEqual('reactivated');
        expect(result.current.data.map((row) => row.name)).toEqual(['first']);

        await waitFor(
          () => {
            expect(result.current.isFetching).toEqual(false);
            expect(result.current.data.map((row) => row.name)).toEqual(['first', 'second']);
          },
          { timeout: 500, interval: 100 }
        );
        // There shouldn't have been a flash of an empty loading state at any point.
        expect(results.every((r) => !r.isLoading && r.data.length > 0)).toEqual(true);
      });

      it('should keep row references when reactivating a differential watched query', async () => {
        const db = await openPowerSync();
        await db.execute('INSERT INTO lists(id, name) VALUES (?, ?)', ['1', 'first']);

        const { result, rerender } = renderHook(
          ({ active }) =>
            useQuery<{ id: string; name: string }>('SELECT id, name FROM lists ORDER BY name', [], {
              active,
              rowComparator: {
                keyBy: (item) => item.id,
                compareBy: (item) => JSON.stringify(item)
              }
            }),
          {
            wrapper: ({ children }) => testWrapper({ children, db }),
            initialProps: { active: true }
          }
        );

        await waitFor(
          () => expect(result.current.data.map((row) => row.name)).toEqual(['first']),
          { timeout: 500, interval: 100 }
        );
        const firstRow = result.current.data[0];

        rerender({ active: false });
        await db.execute('INSERT INTO lists(id, name) VALUES (?, ?)', ['2', 'second']);
        rerender({ active: true });

        await waitFor(
          () => expect(result.current.data.map((row) => row.name)).toEqual(['first', 'second']),
          { timeout: 500, interval: 100 }
        );
        expect(result.current.data[0]).toBe(firstRow);
      });

      it('should rerun a runQueryOnce query from kept data when reactivating', async () => {
        const db = await openPowerSync();
        await db.execute('INSERT INTO lists(id, name) VALUES (uuid(), ?)', ['first']);

        const { result, rerender } = renderHook(
          ({ active }) =>
            useQuery<{ name: string }>('SELECT name FROM lists ORDER BY name', [], { active, runQueryOnce: true }),
          {
            wrapper: ({ children }) => testWrapper({ children, db }),
            initialProps: { active: true }
          }
        );

        await waitFor(
          () => expect(result.current.data.map((row) => row.name)).toEqual(['first']),
          { timeout: 500, interval: 100 }
        );
        expect(result.current.refresh).toBeDefined();

        rerender({ active: false });
        expect(result.current.refresh).toBeUndefined();
        expect(result.current.data.map((row) => row.name)).toEqual(['first']);

        await db.execute('INSERT INTO lists(id, name) VALUES (uuid(), ?)', ['second']);
        rerender({ active: true });

        expect(result.current.isLoading).toEqual(false);
        expect(result.current.isFetching).toEqual(true);
        expect(result.current.fetchReason).toEqual('reactivated');
        expect(result.current.data.map((row) => row.name)).toEqual(['first']);

        await waitFor(
          () => {
            expect(result.current.isFetching).toEqual(false);
            expect(result.current.data.map((row) => row.name)).toEqual(['first', 'second']);
          },
          { timeout: 500, interval: 100 }
        );
        expect(result.current.isLoading).toEqual(false);
        expect(result.current.refresh).toBeDefined();
      });

      it('should start a fresh load when reactivating with different parameters', async () => {
        const db = await openPowerSync();
        await db.execute('INSERT INTO lists(id, name) VALUES (uuid(), ?), (uuid(), ?)', ['a', 'b']);

        const { result, rerender } = renderHook(
          ({ active, name }) => useQuery<{ name: string }>('SELECT name FROM lists WHERE name = ?', [name], { active }),
          {
            wrapper: ({ children }) => testWrapper({ children, db }),
            initialProps: { active: true, name: 'a' }
          }
        );

        await waitFor(
          () => expect(result.current.data.map((row) => row.name)).toEqual(['a']),
          { timeout: 500, interval: 100 }
        );

        rerender({ active: false, name: 'a' });
        rerender({ active: true, name: 'b' });

        // The kept rows belong to a different query, so they must not be shown for this one.
        expect(result.current.isLoading).toEqual(true);
        expect(result.current.data).toEqual([]);

        await waitFor(
          () => expect(result.current.data.map((row) => row.name)).toEqual(['b']),
          { timeout: 500, interval: 100 }
        );
      });
    });
  });

  it('should error when PowerSync is not set', async () => {
    const { result } = renderHook(() => useQuery('SELECT * from lists'));
    const currentResult = result.current;
    expect(currentResult.error).toEqual(Error('PowerSync not configured.'));
    expect(currentResult.isLoading).toEqual(false);
    expect(currentResult.data).toEqual([]);
  });
});
