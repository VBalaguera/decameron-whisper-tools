import type { StoredItem } from './queue'

const DATABASE = 'decameron'
const STORE = 'queue'

let opening: Promise<IDBDatabase> | null = null

const open = () => {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  return opening
}

const run = async <T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void) => {
  const database = await open()
  return new Promise<T | undefined>((resolve, reject) => {
    const transaction = database.transaction(STORE, mode)
    const request = work(transaction.objectStore(STORE))
    transaction.oncomplete = () => resolve(request ? request.result : undefined)
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}

export const readItems = async (): Promise<StoredItem[]> => {
  return (await run<StoredItem[]>('readonly', (store) => store.getAll())) ?? []
}

export const writeItems = async (save: StoredItem[], remove: number[]) => {
  await run('readwrite', (store) => {
    save.forEach((item) => store.put(item))
    remove.forEach((id) => store.delete(id))
  })
}
