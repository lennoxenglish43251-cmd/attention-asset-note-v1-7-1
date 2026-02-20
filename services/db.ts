
import { TimeLog, Memo, MemoAttachment } from '../types';
import { DB_NAME, DB_VERSION, STORE_LOGS, STORE_MEMOS, STORE_MEMO_ATTACHMENTS, STORE_DELETED } from '../constants';

// Simple Promise wrapper for IndexedDB
const openDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      const transaction = (event.target as IDBOpenDBRequest).transaction!;
      
      // 1. LOGS STORE
      if (!db.objectStoreNames.contains(STORE_LOGS)) {
        const store = db.createObjectStore(STORE_LOGS, { keyPath: 'id' });
        store.createIndex('dateStr', 'dateStr', { unique: false });
      } else {
        const store = transaction.objectStore(STORE_LOGS);
        if (!store.indexNames.contains('dateStr')) {
          store.createIndex('dateStr', 'dateStr', { unique: false });
        }
      }

      // 2. MEMOS STORE
      if (!db.objectStoreNames.contains(STORE_MEMOS)) {
          const mStore = db.createObjectStore(STORE_MEMOS, { keyPath: 'id' });
          mStore.createIndex('updatedAt', 'updatedAt', { unique: false });
      }

      // 3. MEMO ATTACHMENTS STORE
      if (!db.objectStoreNames.contains(STORE_MEMO_ATTACHMENTS)) {
          const aStore = db.createObjectStore(STORE_MEMO_ATTACHMENTS, { keyPath: 'id' });
          aStore.createIndex('memoId', 'memoId', { unique: false });
      }

      // 4. DELETED IDS (TOMBSTONES) - NEW
      if (!db.objectStoreNames.contains(STORE_DELETED)) {
          // Key path is the ID of the deleted item
          db.createObjectStore(STORE_DELETED, { keyPath: 'id' });
      }
    };
  });
};

// --- TOMBSTONE HELPERS ---

export interface Tombstone {
    id: string;
    deletedAt: number;
}

export const getTombstones = async (): Promise<Tombstone[]> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        if (!db.objectStoreNames.contains(STORE_DELETED)) {
            resolve([]);
            return;
        }
        const transaction = db.transaction(STORE_DELETED, 'readonly');
        const store = transaction.objectStore(STORE_DELETED);
        const request = store.getAll();
        request.onsuccess = () => resolve(request.result as Tombstone[]);
        request.onerror = () => reject(request.error);
    });
};

// NEW: Generic function to save a tombstone (used by Categories)
export const saveDeletedId = async (id: string): Promise<void> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_DELETED, 'readwrite');
        const store = transaction.objectStore(STORE_DELETED);
        // We use Date.now() to mark when it was deleted locally
        store.put({ id, deletedAt: Date.now() });
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
    });
};

// NEW: Process deletions coming from Cloud
export const processCloudDeletions = async (ids: string[]): Promise<void> => {
    if (!ids || ids.length === 0) return;
    const db = await openDB();
    
    return new Promise((resolve, reject) => {
        // Open transaction on ALL stores to ensure we kill the ID wherever it hides
        const transaction = db.transaction([STORE_LOGS, STORE_MEMOS, STORE_MEMO_ATTACHMENTS, STORE_DELETED], 'readwrite');
        
        const logStore = transaction.objectStore(STORE_LOGS);
        const memoStore = transaction.objectStore(STORE_MEMOS);
        const attStore = transaction.objectStore(STORE_MEMO_ATTACHMENTS);
        const delStore = transaction.objectStore(STORE_DELETED);

        ids.forEach(id => {
            // 1. Delete from actual data stores (Blind delete is fine, safe if not exists)
            try { logStore.delete(id); } catch(e) {}
            try { memoStore.delete(id); } catch(e) {}
            try { attStore.delete(id); } catch(e) {}

            // 2. Register in local Tombstones so we don't re-import it later
            // We use Date.now() as the local deletion time, effectively saying "It is dead as of now"
            // This prevents older versions from the cloud resurrecting it in the Merge phase
            try { delStore.put({ id, deletedAt: Date.now() }); } catch(e) {}
        });

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
    });
};

// --- LOG FUNCTIONS ---

export const saveLog = async (log: TimeLog): Promise<void> => {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_LOGS, STORE_DELETED], 'readwrite');
    const logStore = transaction.objectStore(STORE_LOGS);
    const delStore = transaction.objectStore(STORE_DELETED);

    // 1. Save Log
    logStore.put(log);
    // 2. Remove from Tombstones (Resurrection)
    delStore.delete(log.id);

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
};

export const getLogsByDate = async (dateStr: string): Promise<TimeLog[]> => {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_LOGS, 'readonly');
    const store = transaction.objectStore(STORE_LOGS);
    
    if (!store.indexNames.contains('dateStr')) {
        const request = store.getAll();
        request.onsuccess = () => {
             const all = request.result as TimeLog[];
             const filtered = all.filter(l => l && l.dateStr === dateStr && !l.deletedAt)
                                 .sort((a, b) => b.startTime - a.startTime);
             resolve(filtered);
        };
        request.onerror = () => reject(request.error);
        return;
    }

    const index = store.index('dateStr');
    const request = index.getAll(IDBKeyRange.only(dateStr));
    
    request.onsuccess = () => {
      const results = (request.result as TimeLog[])
        .filter(l => l && !l.deletedAt)
        .sort((a, b) => b.startTime - a.startTime);
      resolve(results);
    };
    request.onerror = () => reject(request.error);
  });
};

export const getLogsByDateRange = async (startDate: string, endDate: string): Promise<TimeLog[]> => {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_LOGS, 'readonly');
    const store = transaction.objectStore(STORE_LOGS);
    
    if (!store.indexNames.contains('dateStr')) {
         const request = store.getAll();
         request.onsuccess = () => {
             const all = request.result as TimeLog[];
             const filtered = all.filter(l => l && l.dateStr >= startDate && l.dateStr <= endDate && !l.deletedAt);
             resolve(filtered);
         };
         request.onerror = () => reject(request.error);
         return;
    }

    const index = store.index('dateStr');
    const range = IDBKeyRange.bound(startDate, endDate);
    const request = index.getAll(range);
    
    request.onsuccess = () => {
      const results = (request.result as TimeLog[]).filter(l => l && !l.deletedAt);
      resolve(results);
    };
    request.onerror = () => reject(request.error);
  });
};

export const getAllLogs = async (): Promise<TimeLog[]> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_LOGS, 'readonly');
      const store = transaction.objectStore(STORE_LOGS);
      const request = store.getAll();
      request.onsuccess = () => {
          const results = (request.result as TimeLog[]).filter(l => l && !l.deletedAt);
          resolve(results);
      };
      request.onerror = () => reject(request.error);
    });
};

export const deleteLog = async (id: string): Promise<void> => {
    // Soft delete (just mark deletedAt), no tombstone yet (still in main DB)
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_LOGS, 'readwrite');
        const store = transaction.objectStore(STORE_LOGS);
        const getRequest = store.get(id);
        
        getRequest.onsuccess = () => {
            const log = getRequest.result as TimeLog;
            if (log) {
                const now = Date.now();
                log.deletedAt = now;
                // CRITICAL FIX: Update updatedAt so sync knows this is a "new" change
                log.updatedAt = now;
                const updateRequest = store.put(log);
                updateRequest.onsuccess = () => resolve();
                updateRequest.onerror = () => reject(updateRequest.error);
            } else {
                resolve(); 
            }
        };
        getRequest.onerror = () => reject(getRequest.error);
    });
};

// --- MEMO FUNCTIONS ---

export const getMemos = async (includeDeleted = false): Promise<Memo[]> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_MEMOS, 'readonly');
        const store = transaction.objectStore(STORE_MEMOS);
        const index = store.index('updatedAt');
        const request = index.getAll(); 
        
        request.onsuccess = () => {
            let res = request.result as Memo[];
            res = res.sort((a,b) => b.updatedAt - a.updatedAt);
            if (!includeDeleted) {
                res = res.filter(m => m && !m.isDeleted);
            } else {
                res = res.filter(m => m && m.isDeleted);
            }
            resolve(res);
        };
        request.onerror = () => reject(request.error);
    });
};

export const saveMemo = async (memo: Memo): Promise<void> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_MEMOS, STORE_DELETED], 'readwrite');
        const store = transaction.objectStore(STORE_MEMOS);
        const delStore = transaction.objectStore(STORE_DELETED);
        
        store.put(memo);
        delStore.delete(memo.id); // Resurrection

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
    });
};

export const deleteMemo = async (id: string): Promise<void> => {
    // Soft Delete
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_MEMOS, 'readwrite');
        const store = transaction.objectStore(STORE_MEMOS);
        const getRequest = store.get(id);
        getRequest.onsuccess = () => {
            const memo = getRequest.result as Memo;
            if (memo) {
                memo.isDeleted = true;
                // CRITICAL FIX: Update timestamp
                memo.updatedAt = Date.now();
                store.put(memo);
            }
            resolve();
        };
        getRequest.onerror = () => reject(getRequest.error);
    });
};

export const restoreMemo = async (id: string): Promise<void> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_MEMOS, 'readwrite');
        const store = transaction.objectStore(STORE_MEMOS);
        const getRequest = store.get(id);
        getRequest.onsuccess = () => {
            const memo = getRequest.result as Memo;
            if (memo) {
                memo.isDeleted = false;
                // Update timestamp on restore too
                memo.updatedAt = Date.now();
                store.put(memo);
            }
            resolve();
        };
        getRequest.onerror = () => reject(getRequest.error);
    });
};

export const permanentDeleteMemo = async (id: string): Promise<void> => {
    // Hard delete memo AND its attachments AND create tombstone
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_MEMOS, STORE_MEMO_ATTACHMENTS, STORE_DELETED], 'readwrite');
        const mStore = transaction.objectStore(STORE_MEMOS);
        const aStore = transaction.objectStore(STORE_MEMO_ATTACHMENTS);
        const dStore = transaction.objectStore(STORE_DELETED);
        
        // 1. Get memo to find attachments
        const getReq = mStore.get(id);
        getReq.onsuccess = () => {
             const memo = getReq.result as Memo;
             if (memo && memo.attachmentIds) {
                 memo.attachmentIds.forEach(attId => {
                     try { aStore.delete(attId); } catch(e) {}
                     try { dStore.put({ id: attId, deletedAt: Date.now() }); } catch(e) {}
                 });
             }
             mStore.delete(id);
             dStore.put({ id: id, deletedAt: Date.now() });
        };
        
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
    });
};

export const importMemos = async (memos: Memo[]): Promise<void> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_MEMOS, 'readwrite');
        const store = transaction.objectStore(STORE_MEMOS);
        
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);

        memos.forEach(m => {
            if (m) store.put(m);
        });
    });
};

// --- ATTACHMENT FUNCTIONS ---

export const getMemoAttachments = async (memoId: string): Promise<MemoAttachment[]> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_MEMO_ATTACHMENTS, 'readonly');
        const store = transaction.objectStore(STORE_MEMO_ATTACHMENTS);
        const index = store.index('memoId');
        const request = index.getAll(IDBKeyRange.only(memoId));
        request.onsuccess = () => {
            // Filter out soft-deleted attachments
            const all = request.result as MemoAttachment[];
            resolve(all.filter(a => a && !a.deletedAt));
        };
        request.onerror = () => reject(request.error);
    });
};

export const getAllAttachments = async (): Promise<MemoAttachment[]> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_MEMO_ATTACHMENTS, 'readonly');
        const store = transaction.objectStore(STORE_MEMO_ATTACHMENTS);
        const request = store.getAll();
        request.onsuccess = () => {
            // Return only active attachments for backup
            const all = request.result as MemoAttachment[];
            resolve(all.filter(a => a && !a.deletedAt));
        };
        request.onerror = () => reject(request.error);
    });
};

export const getTrashAttachments = async (): Promise<MemoAttachment[]> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_MEMO_ATTACHMENTS, 'readonly');
        const store = transaction.objectStore(STORE_MEMO_ATTACHMENTS);
        const request = store.getAll();
        request.onsuccess = () => {
            const all = request.result as MemoAttachment[];
            // Only return deleted ones
            resolve(all.filter(a => a && a.deletedAt));
        };
        request.onerror = () => reject(request.error);
    });
};

export const saveAttachment = async (att: MemoAttachment): Promise<void> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_MEMO_ATTACHMENTS, STORE_DELETED], 'readwrite');
        const store = transaction.objectStore(STORE_MEMO_ATTACHMENTS);
        const dStore = transaction.objectStore(STORE_DELETED);
        
        store.put(att);
        dStore.delete(att.id); // Resurrection

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
    });
};

export const softDeleteAttachment = async (id: string): Promise<void> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_MEMO_ATTACHMENTS, 'readwrite');
        const store = transaction.objectStore(STORE_MEMO_ATTACHMENTS);
        const getRequest = store.get(id);
        getRequest.onsuccess = () => {
            const att = getRequest.result as MemoAttachment;
            if (att) {
                att.deletedAt = Date.now();
                store.put(att);
            }
            resolve();
        };
        getRequest.onerror = () => reject(getRequest.error);
    });
};

export const restoreAttachment = async (id: string): Promise<void> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_MEMO_ATTACHMENTS, STORE_MEMOS], 'readwrite');
        const aStore = transaction.objectStore(STORE_MEMO_ATTACHMENTS);
        const mStore = transaction.objectStore(STORE_MEMOS);
        
        const getReq = aStore.get(id);
        getReq.onsuccess = () => {
            const att = getReq.result as MemoAttachment;
            if (att) {
                delete att.deletedAt;
                aStore.put(att);

                if (att.memoId) {
                    const mReq = mStore.get(att.memoId);
                    mReq.onsuccess = () => {
                        const memo = mReq.result as Memo;
                        if (memo) {
                            if (!memo.attachmentIds) memo.attachmentIds = [];
                            if (!memo.attachmentIds.includes(att.id)) {
                                memo.attachmentIds.push(att.id);
                                mStore.put(memo);
                            }
                        }
                    };
                }
            }
        };
        
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
    });
};

export const permanentDeleteAttachment = async (id: string): Promise<void> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_MEMO_ATTACHMENTS, STORE_DELETED], 'readwrite');
        const store = transaction.objectStore(STORE_MEMO_ATTACHMENTS);
        const dStore = transaction.objectStore(STORE_DELETED);
        
        store.delete(id);
        dStore.put({ id, deletedAt: Date.now() });

        transaction.oncomplete = () => resolve();
    });
};

export const importAttachments = async (attachments: MemoAttachment[]): Promise<void> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_MEMO_ATTACHMENTS, 'readwrite');
        const store = transaction.objectStore(STORE_MEMO_ATTACHMENTS);
        
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);

        attachments.forEach(a => {
            if (a) store.put(a);
        });
    });
};

export const compressImage = async (file: File, maxWidth = 1024, quality = 0.7): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = (event) => {
            const img = new Image();
            img.src = event.target?.result as string;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;
                
                if (width > maxWidth) {
                    height = Math.round((height * maxWidth) / width);
                    width = maxWidth;
                }
                
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx?.drawImage(img, 0, 0, width, height);
                
                // Compress
                const dataUrl = canvas.toDataURL('image/jpeg', quality);
                resolve(dataUrl);
            };
            img.onerror = (err) => reject(err);
        };
        reader.onerror = (err) => reject(err);
    });
};


// --- Recycle Bin Functions (Logs) ---

export const getTrashLogs = async (): Promise<TimeLog[]> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_LOGS, 'readonly');
        const store = transaction.objectStore(STORE_LOGS);
        const request = store.getAll();
        request.onsuccess = () => {
            const all = request.result as TimeLog[];
            const deleted = all.filter(l => l && l.deletedAt).sort((a, b) => (b.deletedAt || 0) - (a.deletedAt || 0));
            resolve(deleted);
        };
        request.onerror = () => reject(request.error);
    });
};

export const restoreLog = async (id: string): Promise<void> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_LOGS, STORE_DELETED], 'readwrite');
        const store = transaction.objectStore(STORE_LOGS);
        const dStore = transaction.objectStore(STORE_DELETED);
        
        const getRequest = store.get(id);
        
        getRequest.onsuccess = () => {
            const log = getRequest.result as TimeLog;
            if (log) {
                delete log.deletedAt;
                // CRITICAL FIX: Restore is an update action
                log.updatedAt = Date.now(); 
                store.put(log);
                dStore.delete(id); // Resurrection
                resolve();
            } else {
                resolve();
            }
        };
        getRequest.onerror = () => reject(getRequest.error);
    });
};

export const permanentDeleteLog = async (id: string): Promise<void> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_LOGS, STORE_DELETED], 'readwrite');
        const store = transaction.objectStore(STORE_LOGS);
        const dStore = transaction.objectStore(STORE_DELETED);

        store.delete(id);
        dStore.put({ id, deletedAt: Date.now() });

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
    });
};

export const emptyTrash = async (): Promise<void> => {
    const db = await openDB();
    const logs = await getTrashLogs();
    
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_LOGS, STORE_DELETED], 'readwrite');
        const store = transaction.objectStore(STORE_LOGS);
        const dStore = transaction.objectStore(STORE_DELETED);
        
        logs.forEach(log => {
             store.delete(log.id);
             dStore.put({ id: log.id, deletedAt: Date.now() });
        });
        
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
    });
};

export const importLogs = async (logs: TimeLog[]): Promise<number> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_LOGS, STORE_DELETED], 'readwrite');
        const store = transaction.objectStore(STORE_LOGS);
        const dStore = transaction.objectStore(STORE_DELETED);
        let count = 0;

        transaction.oncomplete = () => resolve(count);
        transaction.onerror = () => reject(transaction.error);

        logs.forEach(log => {
            if (log && log.id && log.dateStr && log.duration >= 0) {
                store.put(log);
                dStore.delete(log.id); // Resurrection check on import
                count++;
            }
        });
    });
};

export const clearAllLogs = async (): Promise<void> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_LOGS, 'readwrite');
        const store = transaction.objectStore(STORE_LOGS);
        store.clear();
        resolve();
    });
};

export const tryPersistStorage = async (): Promise<boolean> => {
  if (navigator.storage && navigator.storage.persist) {
    const isPersisted = await navigator.storage.persisted();
    if (isPersisted) return true;
    return await navigator.storage.persist();
  }
  return false;
};

export const getStorageInfo = async () => {
  if (navigator.storage && navigator.storage.estimate) {
    try {
        const { usage, quota } = await navigator.storage.estimate();
        return { usage, quota };
    } catch (e) {
        console.warn("Storage estimate failed", e);
        return null;
    }
  }
  return null;
};
