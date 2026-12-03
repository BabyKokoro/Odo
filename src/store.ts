import type { State } from './types.ts';

const defaultState: State = { locale: 'id', vehicles: [], entries: [] };
let database: Promise<IDBDatabase> | undefined;

function openDatabase() {
  if (!database) {
    database = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('odo', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('local');
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          database = undefined;
        };
        resolve(db);
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('IndexedDB upgrade blocked'));
    }).catch(error => {
      database = undefined;
      throw error;
    });
  }
  return database;
}

export async function readState(): Promise<State> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction('local').objectStore('local').get('state');
    request.onsuccess = () => resolve(request.result ?? structuredClone(defaultState));
    request.onerror = () => reject(request.error);
  });
}

export async function updateState(update: (state: State) => void): Promise<State> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('local', 'readwrite');
    const store = transaction.objectStore('local');
    const request = store.get('state');
    let nextState: State;
    let reason: unknown;
    request.onsuccess = () => {
      nextState = request.result ?? structuredClone(defaultState);
      try {
        update(nextState);
        store.put(nextState, 'state');
      } catch (error) {
        reason = error;
        transaction.abort();
      }
    };
    transaction.oncomplete = () => resolve(nextState);
    transaction.onabort = () => reject(reason ?? transaction.error);
  });
}
