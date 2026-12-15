/**
 * Minimal chainable Supabase client mock for route tests.
 *
 * Every `from(table)` call returns a builder that records the operation and its
 * filters. When awaited (or on .single()/.maybeSingle()), it asks the table's
 * handler for a result. Handlers receive the recorded query so tests can return
 * different data for select vs insert, or assert on filters.
 */

export type QueryOp = 'select' | 'insert' | 'update' | 'upsert' | 'delete'

export type RecordedQuery = {
  table: string
  op: QueryOp
  payload?: unknown
  columns?: string
  filters: Array<{ method: string; args: unknown[] }>
  single: boolean
}

export type QueryResult = { data?: unknown; error?: { message: string; code?: string } | null; count?: number }
export type TableHandler = (query: RecordedQuery) => QueryResult

const FILTER_METHODS = ['eq', 'neq', 'in', 'not', 'is', 'gt', 'gte', 'lt', 'lte', 'order', 'limit', 'range', 'match', 'filter']

export function createQueryBuilder(table: string, handler: TableHandler | undefined, log: RecordedQuery[]) {
  const query: RecordedQuery = { table, op: 'select', filters: [], single: false }
  log.push(query)

  const resolve = (): QueryResult => {
    const result = handler ? handler(query) : { data: null, error: null }
    return { data: result.data ?? null, error: result.error ?? null, count: result.count }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const builder: any = {
    select(columns?: string) {
      // .insert(...).select() keeps the write op; a bare select() starts a read.
      if (query.op === 'select') query.columns = columns
      return builder
    },
    insert(payload: unknown) {
      query.op = 'insert'
      query.payload = payload
      return builder
    },
    update(payload: unknown) {
      query.op = 'update'
      query.payload = payload
      return builder
    },
    upsert(payload: unknown) {
      query.op = 'upsert'
      query.payload = payload
      return builder
    },
    delete() {
      query.op = 'delete'
      return builder
    },
    single() {
      query.single = true
      return Promise.resolve(resolve())
    },
    maybeSingle() {
      query.single = true
      return Promise.resolve(resolve())
    },
    then(onFulfilled: (value: QueryResult) => unknown, onRejected?: (reason: unknown) => unknown) {
      return Promise.resolve(resolve()).then(onFulfilled, onRejected)
    },
  }

  for (const method of FILTER_METHODS) {
    builder[method] = (...args: unknown[]) => {
      query.filters.push({ method, args })
      return builder
    }
  }

  return builder
}

export type StorageMock = {
  upload: jest.Mock
  download: jest.Mock
  remove: jest.Mock
  list: jest.Mock
  createSignedUrl: jest.Mock
  createSignedUploadUrl: jest.Mock
}

export function createStorageMock(overrides: Partial<StorageMock> = {}): StorageMock {
  return {
    upload: jest.fn().mockResolvedValue({ data: {}, error: null }),
    download: jest.fn().mockResolvedValue({ data: null, error: { message: 'not found' } }),
    remove: jest.fn().mockResolvedValue({ data: [], error: null }),
    list: jest.fn().mockResolvedValue({ data: [], error: null }),
    createSignedUrl: jest.fn().mockResolvedValue({ data: { signedUrl: 'https://signed.example/file' }, error: null }),
    createSignedUploadUrl: jest.fn().mockResolvedValue({
      data: { signedUrl: 'https://signed.example/upload', path: 'p', token: 't' },
      error: null,
    }),
    ...overrides,
  }
}

export function createSupabaseMock(options: {
  user?: { id: string } | null
  tables?: Record<string, TableHandler>
  rpc?: jest.Mock
  storage?: StorageMock
  authAdmin?: { deleteUser: jest.Mock }
}) {
  const log: RecordedQuery[] = []
  const storage = options.storage ?? createStorageMock()
  const client = {
    log,
    storage: { from: jest.fn(() => storage) },
    auth: {
      getUser: jest.fn().mockResolvedValue({ data: { user: options.user ?? null }, error: null }),
      admin: options.authAdmin ?? { deleteUser: jest.fn().mockResolvedValue({ error: null }) },
    },
    from: jest.fn((table: string) => createQueryBuilder(table, options.tables?.[table], log)),
    rpc: options.rpc ?? jest.fn().mockResolvedValue({ data: [], error: null }),
  }
  return client
}

/** Role table handler for the user-scoped client. */
export const roleTable = (role: 'teacher' | 'student' | null): TableHandler => () => ({
  data: role ? { role } : null,
})

export const findFilter = (query: RecordedQuery, method: string, column?: string) =>
  query.filters.find((filter) => filter.method === method && (column === undefined || filter.args[0] === column))
