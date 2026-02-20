
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Save, Share, Clipboard, Trash2, Database, AlertTriangle, HardDrive, Plus, ArrowUp, ArrowDown, RotateCcw, Cloud, LogIn, LogOut, User, CheckCircle, Copy, X, RefreshCw, FileText } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useCategories } from '../contexts/CategoryContext';
import { useSettings } from '../contexts/SettingsContext';
import { useAuth } from '../contexts/AuthContext';
import { cloud } from '../services/cloud';
import { getAllLogs, clearAllLogs, tryPersistStorage, getStorageInfo, getMemos, getAllAttachments, importLogs, importMemos, importAttachments, saveMemo, saveAttachment, saveLog, getTrashLogs, emptyTrash, restoreLog, permanentDeleteLog, getTombstones, Tombstone, processCloudDeletions, getTrashAttachments } from '../services/db';
import ConfirmModal from './ConfirmModal';
import AuthModal from './AuthModal';
import ExportReportModal from './ExportReportModal';
import { getLocalDateStr, generateUUID } from '../utils';
import { TimeLog, Memo, MemoAttachment } from '../types';

// --- Backup Modal (Manual Fallback) ---
interface BackupModalProps {
  onClose: () => void;
  data: string;
}

const BackupModal: React.FC<BackupModalProps> = ({ onClose, data }) => {
  const { t } = useLanguage();
  const textAreaRef = useRef<HTMLTextAreaElement>(null);

  const handleCopy = () => {
    if (textAreaRef.current) {
      textAreaRef.current.select();
      try {
        navigator.clipboard.writeText(data);
      } catch(e) {}
      try {
        document.execCommand('copy');
      } catch(e) {}
      alert(t('clipboardCopySuccess'));
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in pb-safe">
        <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl animate-in zoom-in-95 flex flex-col max-h-[80vh]">
            <div className="flex justify-between items-center mb-4">
                <h3 className="font-bold text-slate-800">{t('backupModalTitle')}</h3>
                <button onClick={onClose} className="p-2 bg-gray-100 rounded-full hover:bg-gray-200"><X size={16}/></button>
            </div>
            <p className="text-xs text-gray-500 mb-2 leading-relaxed">{t('backupDesc')}</p>
            <textarea
                ref={textAreaRef}
                readOnly
                className="w-full flex-1 bg-gray-50 border border-gray-200 rounded-xl p-4 text-[10px] font-mono mb-4 outline-none focus:ring-2 focus:ring-blue-500 min-h-[200px]"
                value={data}
            />
            <button
                onClick={handleCopy}
                className="w-full py-3 bg-blue-600 text-white rounded-xl font-bold text-sm shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2"
            >
                <Copy size={16} /> {t('copyToClipboard')}
            </button>
        </div>
    </div>
  );
};

// --- Restore Modal (Paste JSON) ---
interface RestoreModalProps {
    onClose: () => void;
    onRestore: (data: any) => void;
}

const RestoreModal: React.FC<RestoreModalProps> = ({ onClose, onRestore }) => {
    const { t } = useLanguage();
    const [jsonStr, setJsonStr] = useState('');
    const [error, setError] = useState('');

    const handleImport = () => {
        try {
            const parsed = JSON.parse(jsonStr);
            onRestore(parsed);
        } catch (e) {
            setError(t('restoreError'));
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in pb-safe">
            <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl animate-in zoom-in-95">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="font-bold text-slate-800 flex items-center gap-2">
                        <Clipboard size={18} /> {t('restoreData')}
                    </h3>
                    <button onClick={onClose} className="p-2 bg-gray-100 rounded-full hover:bg-gray-200"><X size={16}/></button>
                </div>
                
                <textarea 
                    className="w-full h-40 bg-gray-50 border border-gray-200 rounded-xl p-4 text-xs font-mono mb-4 outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder={t('pasteData')}
                    value={jsonStr}
                    onChange={e => { setJsonStr(e.target.value); setError(''); }}
                />

                {error && <div className="text-red-500 text-xs font-bold mb-4 bg-red-50 p-2 rounded-lg">{error}</div>}

                <button 
                    onClick={handleImport}
                    disabled={!jsonStr}
                    className="w-full py-3 bg-slate-900 text-white rounded-xl font-bold text-sm shadow-lg disabled:opacity-50 active:scale-95 transition-all"
                >
                    {t('import')}
                </button>
            </div>
        </div>
    );
};

// --- Recycle Bin Modal ---
interface TrashModalProps {
    onClose: () => void;
}

const TrashModal: React.FC<TrashModalProps> = ({ onClose }) => {
    const { t } = useLanguage();
    const [trashLogs, setTrashLogs] = useState<TimeLog[]>([]);
    const [confirmClear, setConfirmClear] = useState(false);

    const loadTrash = async () => {
        const logs = await getTrashLogs();
        setTrashLogs(logs);
    };

    useEffect(() => {
        loadTrash();
    }, []);

    const handleRestore = async (id: string) => {
        await restoreLog(id);
        loadTrash();
    };

    const handleDelete = async (id: string) => {
        await permanentDeleteLog(id);
        loadTrash();
    };

    const handleEmpty = async () => {
        await emptyTrash();
        loadTrash();
        setConfirmClear(false);
    };

    return (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in pb-safe">
            <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl animate-in slide-in-from-bottom-10 max-h-[85dvh] flex flex-col">
                <div className="flex justify-between items-center mb-6 pb-4 border-b border-gray-50">
                    <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                        <Trash2 size={20} className="text-red-500"/> {t('recycleBin')}
                    </h3>
                    <button onClick={onClose} className="p-2 bg-gray-100 rounded-full hover:bg-gray-200 active:scale-90 transition-all"><X size={18}/></button>
                </div>

                <p className="text-xs text-gray-400 mb-4">{t('recycleBinDesc')}</p>

                <div className="flex-1 overflow-y-auto no-scrollbar space-y-3 mb-4">
                    {trashLogs.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 text-gray-300">
                             <Trash2 size={32} className="mb-2 opacity-20"/>
                             <span className="text-xs font-bold">{t('trashEmpty')}</span>
                        </div>
                    ) : (
                        trashLogs.map(log => (
                            <div key={log.id} className="bg-gray-50 p-3 rounded-2xl flex justify-between items-center border border-gray-100">
                                <div className="overflow-hidden">
                                    <div className="text-[10px] font-bold text-gray-400 mb-0.5">{log.dateStr}</div>
                                    <div className="text-xs font-bold text-slate-700 truncate">{log.title}</div>
                                    <div className="text-[10px] text-gray-400">Deleted: {new Date(log.deletedAt!).toLocaleDateString()}</div>
                                </div>
                                <div className="flex gap-2">
                                    <button 
                                        onClick={() => handleRestore(log.id)}
                                        className="p-2 bg-green-50 text-green-600 rounded-xl hover:bg-green-100 active:scale-90"
                                        title={t('restore')}
                                    >
                                        <RotateCcw size={14} />
                                    </button>
                                    <button 
                                        onClick={() => handleDelete(log.id)}
                                        className="p-2 bg-red-50 text-red-500 rounded-xl hover:bg-red-100 active:scale-90"
                                        title={t('permDelete')}
                                    >
                                        <X size={14} />
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
                </div>

                {trashLogs.length > 0 && (
                    <>
                        {confirmClear ? (
                             <div className="bg-red-50 p-4 rounded-2xl border border-red-100 animate-in fade-in">
                                 <p className="text-xs text-red-500 font-bold mb-3 text-center">{t('emptyTrashConfirm')}</p>
                                 <div className="flex gap-2">
                                     <button onClick={() => setConfirmClear(false)} className="flex-1 py-2 bg-white text-gray-500 text-xs font-bold rounded-xl border border-gray-100">{t('cancel')}</button>
                                     <button onClick={handleEmpty} className="flex-1 py-2 bg-red-500 text-white text-xs font-bold rounded-xl shadow-red-200 shadow-sm">{t('confirm')}</button>
                                 </div>
                             </div>
                        ) : (
                            <button 
                                onClick={() => setConfirmClear(true)}
                                className="w-full py-3 bg-red-50 text-red-500 rounded-xl font-bold text-sm hover:bg-red-100 active:scale-95 transition-all flex items-center justify-center gap-2"
                            >
                                <Trash2 size={16} /> {t('emptyTrash')}
                            </button>
                        )}
                    </>
                )}
            </div>
        </div>
    );
};

// --- HELPER: Hybrid Merge Logic with Tombstones ---
// Enhanced to support createdAt and deletedAt for conflict resolution
function smartMergeList<T extends { id: string, updatedAt?: number, startTime?: number, createdAt?: number, deletedAt?: number }>(
    localList: T[], 
    cloudList: T[],
    tombstones: Tombstone[]
): T[] {
    const mergedMap = new Map<string, T>();
    const tombstoneMap = new Map<string, number>();

    // Index Tombstones (Hard Deletes)
    tombstones.forEach(t => tombstoneMap.set(t.id, t.deletedAt));

    // 1. Load Local Active (and Soft Deleted if passed)
    localList.forEach(item => mergedMap.set(item.id, item));

    // CRITICAL: Robust timestamp extractor
    // We must consider the MAX of all modification timestamps.
    const getTimestamp = (item: T): number => {
        return Math.max(
            item.updatedAt || 0,
            item.deletedAt || 0,
            item.createdAt || 0,
            item.startTime || 0
        );
    };

    // 2. Process Cloud (Upsert / Conflict Resolution)
    cloudList.forEach(cloudItem => {
        const localItem = mergedMap.get(cloudItem.id);
        const tombstoneDate = tombstoneMap.get(cloudItem.id);
        const cloudTime = getTimestamp(cloudItem);

        // CHECK 1: Is it dead locally (Hard Deleted)?
        if (tombstoneDate) {
            // It's a tombstone locally.
            // If Cloud is NEWER than tombstone -> It was updated elsewhere after I deleted it -> RESURRECT
            if (cloudTime > tombstoneDate) {
                mergedMap.set(cloudItem.id, cloudItem);
            } else {
                // Cloud is OLDER. The item is dead.
                // Explicitly remove from merge map to kill zombies
                mergedMap.delete(cloudItem.id);
            }
        } 
        // CHECK 2: Is it new or conflict?
        else if (!localItem) {
            // Case A: Missing in Local & No Tombstone -> Insert (New from B)
            mergedMap.set(cloudItem.id, cloudItem);
        } else {
            // Case B: Conflict -> Compare Timestamps
            const localTime = getTimestamp(localItem);

            if (cloudTime > localTime) {
                // Cloud is newer -> Overwrite Local
                mergedMap.set(cloudItem.id, cloudItem);
            } else {
                // Local is newer or equal -> Keep Local
            }
        }
    });

    // 3. REAPER PHASE: Final Check against Tombstones for Local Ghosts
    // This fixes the issue where an item deleted on Device A (missing in Cloud List)
    // is still present on Device B (Local List) because Step 2 only iterates Cloud List.
    mergedMap.forEach((item, id) => {
        const tombstoneDate = tombstoneMap.get(id);
        if (tombstoneDate) {
            const itemTime = getTimestamp(item);
            // If the tombstone (deletion time) is NEWER than the item's last update, it should be dead.
            if (tombstoneDate > itemTime) {
                mergedMap.delete(id);
            }
        }
    });

    return Array.from(mergedMap.values());
}

// --- Main Settings Page ---

const SettingsPage: React.FC = () => {
    const { t } = useLanguage();
    const { categories, addCategory, deleteCategory, updateCategory, moveCategory, resetCategories, saveAsUserPreset, importCategories } = useCategories();
    const { minimalistMode, setMinimalistMode } = useSettings();
    const { user, logout } = useAuth();

    const [confirmAction, setConfirmAction] = useState<{title: string, desc: string, action: () => void} | null>(null);
    const [backupData, setBackupData] = useState<string | null>(null);
    const [showRestoreModal, setShowRestoreModal] = useState(false);
    const [showTrashModal, setShowTrashModal] = useState(false);
    const [showAuthModal, setShowAuthModal] = useState(false);
    const [showExportReportModal, setShowExportReportModal] = useState(false);
    const [isSyncing, setIsSyncing] = useState(false);
    const [syncStatus, setSyncStatus] = useState<string>('');
    
    const [storageInfo, setStorageInfo] = useState<{usage?: number, quota?: number, persisted: boolean} | null>(null);
    const navigate = useNavigate();

    useEffect(() => {
        const checkStorage = async () => {
            const persisted = await tryPersistStorage();
            const info = await getStorageInfo();
            if (info) {
                setStorageInfo({ ...info, persisted });
            } else {
                setStorageInfo({ persisted });
            }
        };
        checkStorage();
    }, []);

    const formatBytes = (bytes?: number) => {
        if (!bytes) return '0 MB';
        const mb = bytes / (1024 * 1024);
        if (mb > 1024) return `${(mb / 1024).toFixed(2)} GB`;
        return `${mb.toFixed(2)} MB`;
    };

    // --- CLOUD SYNC LOGIC ---

    const handleAuthError = (e: any) => {
        if (e.message === 'UNAUTHORIZED') {
            logout(true); 
            alert(t('sessionExpired'));
            setShowAuthModal(true);
        } else {
            alert(t('syncFailed') + ": " + e.message);
        }
    };

    // 1. Force Push (Dangerous - Overwrites Cloud)
    const handleSyncPush = async (force = false) => {
        if (!force && !window.confirm(t('overwriteServerConfirm'))) {
            return;
        }

        setIsSyncing(true);
        setSyncStatus(t('syncing'));
        try {
            // Gather ALL local data for push
            const logs = await getAllLogs();
            const trashLogs = await getTrashLogs();
            const memos = await getMemos(false); // Active
            const trashMemos = await getMemos(true); // Trash
            const attachments = await getAllAttachments();
            const trashAttachments = await getTrashAttachments();
            
            const tombstones = await getTombstones();
            const deleted_ids = tombstones.map(t => t.id);

            const bundle = {
                meta: { version: 2, date: Date.now() },
                logs: [...logs, ...trashLogs],
                memos: [...memos, ...trashMemos],
                memoAttachments: [...attachments, ...trashAttachments],
                categories,
                deleted_ids
            };
            
            // NOTE: We pass '0' as lastKnownTimestamp here effectively, but force=true overrides the check.
            const res = await cloud.syncPush(bundle, Date.now(), 0, true);
            
            if (res.error === 'CONFLICT') {
                const serverTime = new Date(res.serverTimestamp).toLocaleString();
                if (window.confirm(`${t('syncConflictMsg')} (Server: ${serverTime}). \n${t('overwriteServerConfirm')}`)) {
                    alert(t('pleasePullFirst'));
                }
            } else {
                alert(t('syncSuccess'));
            }
        } catch (e: any) {
            handleAuthError(e);
        } finally {
            setIsSyncing(false);
            setSyncStatus('');
        }
    };

    // 2. Force Pull (Dangerous - Overwrites Local)
    const handleSyncPull = async () => {
        setIsSyncing(true);
        setSyncStatus(t('syncing'));
        try {
            const result = await cloud.syncPull();
            
            // Improved error handling for empty/null results
            if (!result) {
                alert(t('noCloudBackup'));
                setIsSyncing(false);
                setSyncStatus('');
                return;
            }
            
            const { data, serverTimestamp } = result;
            
            if (window.confirm(`${t('restoreConfirm')} (${new Date(serverTimestamp).toLocaleString()})?`)) {
                setSyncStatus(t('restoring') || 'Restoring...'); // Feedback update
                
                await clearAllLogs();
                
                // IMPORTANT: Process deletions first to update tombstones in IndexedDB
                if (data.deleted_ids && Array.isArray(data.deleted_ids)) {
                     await processCloudDeletions(data.deleted_ids);
                }

                if (data.logs) await importLogs(data.logs);
                
                // Strict import for categories (Replace Mode)
                if (data.categories && Array.isArray(data.categories)) {
                    importCategories(data.categories);
                } else if (!data.categories) {
                    // Edge case: Cloud has no categories (e.g. empty init), but we should probably respect that if it's a full restore
                    // importCategories([]); 
                }

                if (data.memos) await importMemos(data.memos);
                if (data.memoAttachments) await importAttachments(data.memoAttachments);
                
                alert(t('restoreSuccess'));
                window.location.reload();
            }
        } catch (e) {
            console.error("Force Pull Error:", e);
            handleAuthError(e);
        } finally {
            setIsSyncing(false);
            setSyncStatus('');
        }
    };

    // 3. SMART SYNC (Pull -> Merge -> Push)
    const handleSmartSync = async () => {
        setIsSyncing(true);
        setSyncStatus(t('syncing'));
        try {
            // A. Pull Cloud Data
            const cloudResult = await cloud.syncPull();
            const lastServerTimestamp = cloudResult?.serverTimestamp || 0; // CRITICAL: Track what we saw
            
            // --- Process Cloud Tombstones First ---
            // This updates IndexedDB 'STORE_DELETED'. 
            // Crucial for the "Reaper Phase" in smartMergeList to work correctly.
            if (cloudResult && cloudResult.data && cloudResult.data.deleted_ids) {
                if (Array.isArray(cloudResult.data.deleted_ids)) {
                    await processCloudDeletions(cloudResult.data.deleted_ids);
                }
            }
            
            // B. Load Local Data & Tombstones (Post-processing)
            const localLogs = await getAllLogs();
            const localTrashLogs = await getTrashLogs();
            
            const localMemos = await getMemos(false); // Active
            const localTrashMemos = await getMemos(true); // Trash
            
            const localAttachments = await getAllAttachments(); 
            const localTrashAttachments = await getTrashAttachments();
            
            const tombstones = await getTombstones(); 

            let mergedLogs = [...localLogs, ...localTrashLogs];
            let mergedMemos = [...localMemos, ...localTrashMemos];
            let mergedAttachments = [...localAttachments, ...localTrashAttachments];
            let mergedCategories = [...categories]; // Default to current local categories

            // C. Merge if cloud data exists
            if (cloudResult && cloudResult.data) {
                setSyncStatus(t('merging'));
                const { data: cloudData } = cloudResult;

                // 1. Merge Logs
                if (cloudData.logs) {
                    mergedLogs = smartMergeList([...localLogs, ...localTrashLogs], cloudData.logs, tombstones);
                    await importLogs(mergedLogs);
                }

                // 2. Merge Memos
                if (cloudData.memos) {
                    mergedMemos = smartMergeList([...localMemos, ...localTrashMemos], cloudData.memos, tombstones);
                    await importMemos(mergedMemos);
                }

                // 3. Merge Attachments
                if (cloudData.memoAttachments) {
                     mergedAttachments = smartMergeList([...localAttachments, ...localTrashAttachments], cloudData.memoAttachments, tombstones);
                     await importAttachments(mergedAttachments);
                }

                // 4. Categories (Smart Merge: same logic as logs/memos)
                if (cloudData.categories) {
                    mergedCategories = smartMergeList(categories, cloudData.categories, tombstones);
                    mergedCategories.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
                    importCategories(mergedCategories);
                }
            }

            // D. Push Merged Data back to Cloud
            setSyncStatus(t('syncing'));
            
            // Re-fetch everything to ensure we push exactly what we have on disk after merge
            const finalLogs = await getAllLogs();
            const finalTrashLogs = await getTrashLogs();
            
            const finalMemos = await getMemos(false);
            const finalTrashMemos = await getMemos(true);
            
            const finalAttachments = await getAllAttachments();
            const finalTrashAttachments = await getTrashAttachments();

            // Include Tombstones
            const finalTombstones = await getTombstones();
            const deleted_ids = finalTombstones.map(t => t.id);
            
            const bundle = {
                meta: { version: 2, date: Date.now() },
                logs: [...finalLogs, ...finalTrashLogs],
                memos: [...finalMemos, ...finalTrashMemos],
                memoAttachments: [...finalAttachments, ...finalTrashAttachments],
                categories: mergedCategories,
                deleted_ids
            };
            
            // CRITICAL: Push with CAS check (Pass lastServerTimestamp)
            const res = await cloud.syncPush(bundle, Date.now(), lastServerTimestamp, false);
            
            if (res.error === 'CONFLICT') {
                alert(t('syncConflictMsg') + ' (Network Edge Case Detected). Please tap Sync again.');
                // User must tap again to re-pull and merge.
            } else {
                alert(t('syncSuccess'));
            }

        } catch (e: any) {
             handleAuthError(e);
        } finally {
            setIsSyncing(false);
            setSyncStatus('');
        }
    };

    // --- LOCAL DATA LOGIC ---

    const handleExportCSV = async () => {
        const logs = await getAllLogs();
        const headers = ["ID", "Date", "StartTime", "EndTime", "Duration(m)", "Units", "Category", "SubCategory", "Title", "IsWaste"];
        const csvContent = [
            headers.join(","),
            ...logs.map(l => {
                const cat = categories.find(c => c.id === l.categoryId)?.name || l.categoryId;
                const subIds = l.subCategoryIds || (l.subCategoryId ? [l.subCategoryId] : []);
                const subCatNames = subIds.map(sid => categories.find(c => c.id === sid)?.name || sid).join(";");
                const start = new Date(l.startTime).toLocaleTimeString();
                const end = new Date(l.endTime).toLocaleTimeString();
                return [l.id, l.dateStr, start, end, l.duration.toFixed(2), l.units.toFixed(2), `"${cat}"`, `"${subCatNames}"`, `"${l.title.replace(/"/g, '""')}"`, l.isWaste ? "Yes" : "No"].join(",");
            })
        ].join("\n");
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", `chronos_export_${getLocalDateStr()}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleSmartBackup = async () => {
        const logs = await getAllLogs();
        const memos = await getMemos(false);
        const attachments = await getAllAttachments();
        
        const backupBundle = {
            meta: {
                appName: "Chronos",
                version: 2,
                date: new Date().toISOString()
            },
            logs: logs,
            memos: memos,
            memoAttachments: attachments,
            categories: categories
        };
        
        const json = JSON.stringify(backupBundle, null, 2);
        
        if (navigator.share && navigator.canShare) {
            try {
                const file = new File([json], `chronos_backup_${getLocalDateStr()}.json`, { type: 'application/json' });
                const shareData = {
                    files: [file],
                    title: 'Chronos Backup',
                    text: 'Full backup data from Chronos Time Ledger'
                };
                if (navigator.canShare(shareData)) {
                    await navigator.share(shareData);
                    return; 
                }
            } catch (e) {}
        }
        setBackupData(json);
    };

    const handleRestoreImport = async (data: any) => {
        try {
            // Case 1: Legacy Array Format
            if (Array.isArray(data)) {
                 await importLogs(data);
                 alert(t('restoreSuccess'));
                 navigate('/');
                 return;
            }
            
            // Case 2: Bundle Object
            if (typeof data === 'object' && data !== null) {
                if (Array.isArray(data.logs)) await importLogs(data.logs);
                if (Array.isArray(data.categories)) importCategories(data.categories);
                if (Array.isArray(data.memos)) await importMemos(data.memos);
                if (Array.isArray(data.memoAttachments)) await importAttachments(data.memoAttachments);
                
                // Legacy Memo String (Migration)
                if (typeof data.memo === 'string' && data.memo.trim() !== '') {
                    const legacyMemo: Memo = {
                        id: generateUUID(),
                        title: 'Restored Note',
                        content: data.memo,
                        updatedAt: Date.now()
                    };
                    await saveMemo(legacyMemo);
                }
                
                setShowRestoreModal(false);
                alert(t('restoreSuccess'));
                navigate('/');
            } else {
                 throw new Error("Invalid Format");
            }
        } catch (e) {
            console.error(e);
            alert(t('restoreError'));
        }
    };

    const handleClearAll = async () => {
        await clearAllLogs();
        navigate('/'); 
    };

    return (
        <div className="p-6 max-w-md mx-auto pb-6 space-y-8 pt-safe pt-4">
            <h1 className="text-3xl font-extrabold text-slate-800">{t('settings')}</h1>
            
            {/* CLOUD SYNC CARD */}
            <div className="bg-gradient-to-br from-indigo-500 to-purple-600 p-6 rounded-3xl shadow-lg shadow-indigo-200 text-white relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full blur-2xl -translate-y-10 translate-x-10 pointer-events-none"></div>
                
                <h3 className="font-bold flex items-center gap-2 mb-4 relative z-10">
                    <Cloud size={20} className="text-indigo-100"/> {t('cloudSync')}
                </h3>

                {!user ? (
                    <div className="space-y-4 relative z-10">
                        <p className="text-xs text-indigo-100 leading-relaxed font-medium">
                            {t('cloudSyncDesc')}
                        </p>
                        <button 
                            onClick={() => setShowAuthModal(true)}
                            className="w-full py-3 bg-white text-indigo-600 rounded-xl font-bold text-sm shadow-sm active:scale-95 transition-all flex items-center justify-center gap-2"
                        >
                            <LogIn size={16} /> {t('loginOrRegister')}
                        </button>
                    </div>
                ) : (
                    <div className="space-y-4 relative z-10">
                        <div className="flex items-center gap-2 bg-white/10 p-2 rounded-xl border border-white/10">
                            <div className="w-8 h-8 rounded-full bg-white text-indigo-600 flex items-center justify-center font-bold text-xs">
                                <User size={14} />
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="text-[10px] text-indigo-200 uppercase font-bold">{t('loggedInAs')}</div>
                                <div className="text-sm font-bold truncate">{user.username}</div>
                            </div>
                        </div>

                        {/* Smart Sync Button (Primary) */}
                        <button 
                            onClick={handleSmartSync}
                            disabled={isSyncing}
                            className="w-full py-3 bg-white text-indigo-600 rounded-xl font-bold text-sm shadow-sm active:scale-95 transition-all flex items-center justify-center gap-2"
                        >
                            {isSyncing ? (
                                <>
                                    <RefreshCw size={16} className="animate-spin" /> {syncStatus}
                                </>
                            ) : (
                                <>
                                    <RefreshCw size={16} /> {t('smartSync')}
                                </>
                            )}
                        </button>
                        <p className="text-[10px] text-indigo-200 text-center -mt-2 pb-2 border-b border-white/10">{t('smartSyncDesc')}</p>

                        {/* Force Options (Secondary) */}
                        <div className="grid grid-cols-2 gap-3 opacity-80 hover:opacity-100 transition-opacity">
                             <button 
                                onClick={() => handleSyncPush(false)}
                                disabled={isSyncing}
                                className="py-2 bg-white/10 hover:bg-white/20 rounded-xl font-bold text-[10px] flex items-center justify-center gap-1 transition-all"
                             >
                                 <ArrowUp size={12} /> {t('upload')}
                             </button>
                             <button 
                                onClick={() => handleSyncPull}
                                disabled={isSyncing}
                                className="py-2 bg-white/10 hover:bg-white/20 rounded-xl font-bold text-[10px] flex items-center justify-center gap-1 transition-all"
                             >
                                 <ArrowDown size={12} /> {t('download')}
                             </button>
                        </div>
                        
                        <div className="pt-2 flex justify-between">
                            <button onClick={() => logout()} className="text-xs font-bold text-indigo-200 hover:text-white flex items-center gap-1">
                                <LogOut size={12} /> {t('logout')}
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Storage Info */}
            <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-50 rounded-full blur-2xl -translate-y-16 translate-x-10 pointer-events-none"></div>
                
                <h3 className="font-bold text-slate-800 flex items-center gap-2 mb-4 relative z-10">
                    <Database size={20} className="text-indigo-500"/> {t('storageInfo')}
                </h3>
                
                <div className="space-y-4 relative z-10">
                    <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 font-bold">{t('storageUsed')}</span>
                        <span className="font-mono font-bold text-slate-700">{storageInfo?.usage ? formatBytes(storageInfo.usage) : '...'}</span>
                    </div>
                    {storageInfo?.quota && (
                        <div className="flex justify-between items-center text-sm">
                            <span className="text-gray-500 font-bold">{t('storageQuota')}</span>
                            <span className="font-mono font-bold text-slate-700">{formatBytes(storageInfo.quota)}</span>
                        </div>
                    )}
                    
                    <div className="pt-2 border-t border-gray-50">
                        {storageInfo?.persisted ? (
                            <div className="flex items-center gap-2 text-green-600 bg-green-50 px-3 py-2 rounded-xl text-xs font-bold">
                                <HardDrive size={14} /> {t('storagePersistent')}
                            </div>
                        ) : (
                            <div className="space-y-2">
                                <div className="flex items-center gap-2 text-amber-500 bg-amber-50 px-3 py-2 rounded-xl text-xs font-bold">
                                    <AlertTriangle size={14} /> {t('storageBestEffort')}
                                </div>
                                <button 
                                    onClick={async () => {
                                        const ok = await tryPersistStorage();
                                        setStorageInfo(prev => prev ? { ...prev, persisted: ok } : null);
                                    }}
                                    className="w-full py-2 bg-slate-800 text-white rounded-lg text-xs font-bold shadow-sm active:scale-95 transition-all"
                                >
                                    {t('enablePersistence')}
                                </button>
                            </div>
                        )}
                    </div>
                    
                    <p className="text-[10px] text-gray-400 leading-relaxed bg-gray-50 p-3 rounded-xl border border-gray-100">
                        {t('dataSafetyTip')}
                    </p>
                </div>
            </div>

            <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between active:scale-[0.99] transition-transform">
                <div>
                    <h3 className="font-bold text-slate-800 mb-1">{t('minimalistMode')}</h3>
                    <p className="text-xs text-gray-400 max-w-[200px] leading-relaxed">{t('minimalistDesc')}</p>
                </div>
                <button 
                    onClick={() => setMinimalistMode(!minimalistMode)} 
                    className={`relative inline-flex h-8 w-14 items-center rounded-full transition-colors duration-300 focus:outline-none ${minimalistMode ? 'bg-blue-600' : 'bg-gray-200'}`}
                >
                    <span
                        className={`${minimalistMode ? 'translate-x-7' : 'translate-x-1'} inline-block h-6 w-6 transform rounded-full bg-white shadow-md transition-transform duration-300`}
                    />
                </button>
            </div>

            {/* Data Management Buttons */}
            <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 space-y-5">
                <h3 className="font-bold text-slate-800 flex items-center gap-2"><Save size={20} className="text-blue-500"/> Data Management</h3>
                
                {/* NEW: Export Text Report Button */}
                <button 
                    onClick={() => setShowExportReportModal(true)}
                    className="w-full py-4 rounded-2xl bg-indigo-50 text-indigo-600 font-bold flex items-center justify-center gap-2 hover:bg-indigo-100 active:scale-95 transition-all text-xs"
                >
                    <FileText size={18} /> {t('exportTextReport')}
                </button>

                <div className="grid grid-cols-2 gap-4">
                    <button onClick={handleExportCSV} className="w-full py-4 rounded-2xl bg-blue-50 text-blue-600 font-bold flex items-center justify-center gap-2 hover:bg-blue-100 active:scale-95 transition-all text-xs">
                        <Download size={18} /> {t('exportData')}
                    </button>
                    
                    <button onClick={handleSmartBackup} className="w-full py-4 rounded-2xl bg-teal-50 text-teal-600 font-bold flex items-center justify-center gap-2 hover:bg-teal-100 active:scale-95 transition-all text-xs">
                        <Share size={18} /> {t('backupData')}
                    </button>
                </div>

                <div className="grid grid-cols-2 gap-4">
                     <button 
                        onClick={() => setShowRestoreModal(true)}
                        className="w-full py-4 rounded-2xl bg-slate-100 text-slate-600 font-bold flex items-center justify-center gap-2 hover:bg-slate-200 active:scale-95 transition-all text-xs"
                    >
                        <Clipboard size={18} /> {t('restoreData')}
                    </button>

                    <button 
                        onClick={() => setShowTrashModal(true)}
                        className="w-full py-4 rounded-2xl bg-rose-50 text-rose-600 font-bold flex items-center justify-center gap-2 hover:bg-rose-100 active:scale-95 transition-all text-xs"
                    >
                        <Trash2 size={18} /> {t('recycleBin')}
                    </button>
                </div>

                <button 
                   onClick={() => {
                       saveAsUserPreset();
                       setConfirmAction({
                           title: t('presetSaved'),
                           desc: t('presetSavedDesc'),
                           action: () => {} 
                       });
                   }}
                   className="w-full py-4 rounded-2xl bg-indigo-50 text-indigo-600 font-bold flex items-center justify-center gap-2 hover:bg-indigo-100 active:scale-95 transition-all text-sm"
                >
                    <Save size={18} /> {t('setAsDefault')}
                </button>

                 <button 
                    onClick={() => setConfirmAction({
                        title: t('clearAllConfirmTitle'),
                        desc: t('clearAllConfirmDesc'),
                        action: handleClearAll
                    })}
                    className="w-full mt-4 py-4 border border-red-100 text-red-500 rounded-2xl font-bold text-sm hover:bg-red-50 active:scale-95 transition-all flex items-center justify-center gap-2"
                >
                    <AlertTriangle size={16} /> {t('clearAllData')}
                </button>
            </div>

            {/* Category Editing */}
            <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
                <div className="flex justify-between items-center mb-6">
                    <h3 className="font-bold text-slate-800">{t('editCategories')}</h3>
                    <button onClick={addCategory} className="text-blue-600 text-xs font-bold flex items-center gap-1 bg-blue-50 px-3 py-1.5 rounded-full active:scale-95 transition-all">
                        <Plus size={14}/> {t('addCategory')}
                    </button>
                </div>
                
                <div className="space-y-4">
                    {categories.map((cat, index) => (
                        <div key={cat.id} className="flex items-center gap-2 p-2 bg-gray-50/50 rounded-2xl group border border-transparent focus-within:border-blue-200 focus-within:bg-white transition-all">
                            <div className="flex flex-col gap-1">
                                <button onClick={() => moveCategory(cat.id, 'up')} disabled={index === 0} className="p-1 text-gray-400 hover:text-blue-500 disabled:opacity-20 transition-colors"><ArrowUp size={12} /></button>
                                <button onClick={() => moveCategory(cat.id, 'down')} disabled={index === categories.length - 1} className="p-1 text-gray-400 hover:text-blue-500 disabled:opacity-20 transition-colors"><ArrowDown size={12} /></button>
                            </div>
                            <input type="color" value={cat.color} onChange={(e) => updateCategory(cat.id, { color: e.target.value })} className="w-10 h-10 rounded-full border-none bg-transparent cursor-pointer shadow-sm"/>
                            <input value={cat.name} onChange={(e) => updateCategory(cat.id, { name: e.target.value })} className="flex-1 bg-transparent font-bold text-slate-700 outline-none text-sm px-2 py-2"/>
                            <button 
                                onClick={() => {
                                    if (categories.length <= 1) return;
                                    setConfirmAction({
                                        title: t('deleteCategoryTitle'),
                                        desc: t('deleteCategoryContent'),
                                        action: () => deleteCategory(cat.id)
                                    });
                                }}
                                disabled={categories.length <= 1}
                                className={`p-3 rounded-xl transition-all active:scale-90 ${categories.length <= 1 ? 'opacity-30 cursor-not-allowed text-gray-400' : 'text-gray-400 hover:text-red-500 hover:bg-red-50'}`}
                            >
                                <Trash2 size={18} />
                            </button>
                        </div>
                    ))}
                </div>

                <button 
                    onClick={() => setConfirmAction({
                        title: t('resetConfirmTitle'),
                        desc: t('resetConfirmContent'),
                        action: resetCategories
                    })}
                    className="w-full mt-8 py-4 border-2 border-dashed border-gray-200 text-gray-400 rounded-2xl font-bold text-sm hover:bg-gray-50 active:scale-95 transition-all flex items-center justify-center gap-2"
                >
                    <RotateCcw size={16} /> {t('restoreDefaults')}
                </button>
            </div>

            <ConfirmModal isOpen={!!confirmAction} onClose={() => setConfirmAction(null)} onConfirm={confirmAction?.action || (() => {})} title={confirmAction?.title || ''} description={confirmAction?.desc || ''} isDangerous={confirmAction?.title === t('deleteCategoryTitle') || confirmAction?.title === t('clearAllConfirmTitle')} />
            <AuthModal isOpen={showAuthModal} onClose={() => setShowAuthModal(false)} />
            <ExportReportModal isOpen={showExportReportModal} onClose={() => setShowExportReportModal(false)} />
            {backupData && <BackupModal onClose={() => setBackupData(null)} data={backupData} />}
            {showRestoreModal && <RestoreModal onClose={() => setShowRestoreModal(false)} onRestore={handleRestoreImport} />}
            {showTrashModal && <TrashModal onClose={() => setShowTrashModal(false)} />}
        </div>
    );
};

export default SettingsPage;
