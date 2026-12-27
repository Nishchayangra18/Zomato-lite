import "server-only";
import { neon } from "@neondatabase/serverless";

export type Row = Record<string, unknown>;
export type Statement = [text: string, params?: unknown[]];

export interface Db {
  query<T = Row>(text: string, params?: unknown[]): Promise<T[]>;
  /** Runs the statements in order in one transaction and returns the rows of each. */
  transaction(statements: Statement[]): Promise<Row[][]>;
}

function neonDb(url: string): Db {
  const sql = neon(url);
  return {
    query: async <T,>(text: string, params: unknown[] = []) => (await sql.query(text, params)) as T[],
    transaction: async (statements) =>
      (await sql.transaction(statements.map(([text, params = []]) => sql.query(text, params)))) as Row[][],
  };
}

const store = globalThis as unknown as { __db?: Promise<Db> };

async function connect(): Promise<Db> {
  // A throwaway in-memory Postgres for development and tests. Never used on Vercel.
  if (process.env.LOCAL_DB && !process.env.VERCEL) return (await import("./local-db")).localDb();
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return neonDb(url);
}

export function db(): Promise<Db> {
  store.__db ??= connect().catch((error) => {
    store.__db = undefined;
    throw error;
  });
  return store.__db;
}
