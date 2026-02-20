import React, { useState, useEffect, useRef } from 'react';
import { X, Save, Plus, StickyNote, Trash2, Camera, ChevronLeft, MoreVertical, RotateCcw, AlertTriangle, Image as ImageIcon, ZoomIn, Grid, Mic, Square, Headphones, PlayCircle } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { getMemos, saveMemo, deleteMemo, restoreMemo, permanentDeleteMemo, saveAttachment, getMemoAttachments, compressImage, softDeleteAttachment, getTrashAttachments, restoreAttachment, permanentDeleteAttachment } from '../services/db';
import { Memo, MemoAttachment } from '../types';
import { generateUUID } from '../utils';

interface MemoWidgetProps {
    isOpen: boolean;
    onClose: () => void;
}

const STORAGE_KEY_LEGACY = 'chronos_user_memo';

type ViewMode = 'list' | 'edit' | 'trash';
type TrashTab = 'memos' | 'images';

// Helper: Blob to Base64
const blobToBase64 = (blob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
};

const MemoWidget: React.FC<MemoWidgetProps> = ({ isOpen, onClose }) => {
    const { t } = useLanguage();
    
    // View State
    const [mode, setMode] = useState<ViewMode>('list');
    const [trashTab, setTrashTab] = useState<TrashTab>('memos');
    
    // Data Lists
    const [memos, setMemos] = useState<Memo[]>([]);
    const [trashMemos, setTrashMemos] = useState<Memo[]>([]);
    const [trashImages, setTrashImages] = useState<MemoAttachment[]>([]);
    
    // Editor State
    const [currentMemo, setCurrentMemo] = useState<Memo | null>(null);
    const [attachments, setAttachments] = useState<MemoAttachment[]>([]);
    const [deletedAttachmentIds, setDeletedAttachmentIds] = useState<string[]>([]);
    const [isDirty, setIsDirty] = useState(false);
    
    // Recording State
    const [isRecording, setIsRecording] = useState(false);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);
    
    // Preview State
    const [previewItem, setPreviewItem] = useState<{data: string, type: string} | null>(null);
    
    // UI Refs
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

    // --- Data Loading ---

    const loadMemos = async () => {
        const data = await getMemos(false); // Active memos
        setMemos(data);
    };

    const loadTrash = async () => {
        const memosData = await getMemos(true); // Deleted memos
        setTrashMemos(memosData);
        
        const imagesData = await getTrashAttachments();
        setTrashImages(imagesData);
    };

    useEffect(() => {
        if (isOpen) {
            // Check legacy migration
            const legacy = localStorage.getItem(STORAGE_KEY_LEGACY);
            if (legacy) {
                // Migrate to new system
                const newMemo: Memo = {
                    id: generateUUID(),
                    title: 'Migrated Memo',
                    content: legacy,
                    updatedAt: Date.now()
                };
                saveMemo(newMemo).then(() => {
                    localStorage.removeItem(STORAGE_KEY_LEGACY);
                    loadMemos();
                });
            } else {
                loadMemos();
            }
        }
    }, [isOpen]);

    useEffect(() => {
        if (mode === 'trash') loadTrash();
        else loadMemos();
    }, [mode]);

    // --- Actions ---

    const handleCreate = () => {
        const newMemo: Memo = {
            id: generateUUID(),
            title: '',
            content: '',
            updatedAt: Date.now()
        };
        setCurrentMemo(newMemo);
        setAttachments([]);
        setDeletedAttachmentIds([]);
        setMode('edit');
        setIsDirty(false);
    };

    const handleEdit = async (memo: Memo) => {
        setCurrentMemo(memo);
        // Load attachments
        const atts = await getMemoAttachments(memo.id);
        setAttachments(atts);
        setDeletedAttachmentIds([]);
        setMode('edit');
        setIsDirty(false);
    };

    const handleSave = async () => {
        if (!currentMemo) return;
        
        // 1. Process Attachment Deletions (Soft Delete in DB)
        for (const delId of deletedAttachmentIds) {
            await softDeleteAttachment(delId);
        }

        const toSave = {
            ...currentMemo,
            title: currentMemo.title || t('untitledMemo'),
            updatedAt: Date.now(),
            attachmentIds: attachments.map(a => a.id)
        };

        await saveMemo(toSave);
        setIsDirty(false);
        setMode('list');
        loadMemos();
    };

    const handleDelete = async () => {
        if (!currentMemo) return;
        await deleteMemo(currentMemo.id);
        setMode('list');
        loadMemos();
    };

    const handleSoftDeleteFromList = async (id: string) => {
        await deleteMemo(id);
        loadMemos();
    };

    // --- Attachment Logic (Images) ---

    const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!e.target.files || !e.target.files[0] || !currentMemo) return;
        const file = e.target.files[0];
        
        try {
            // Compress
            const base64 = await compressImage(file);
            const newAtt: MemoAttachment = {
                id: generateUUID(),
                memoId: currentMemo.id,
                data: base64,
                type: file.type,
                createdAt: Date.now()
            };
            
            await saveAttachment(newAtt);
            setAttachments(prev => [...prev, newAtt]);
            setIsDirty(true);
        } catch (err) {
            console.error("Image upload failed", err);
            alert("Image processing failed.");
        }
        
        // Reset input
        e.target.value = '';
    };

    // --- Audio Logic ---

    const startRecording = async () => {
        if (!currentMemo) return;
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            
            // Safari preferred mimeType check
            let mimeType = 'audio/webm';
            if (MediaRecorder.isTypeSupported('audio/mp4')) {
                mimeType = 'audio/mp4';
            } else if (MediaRecorder.isTypeSupported('audio/aac')) {
                mimeType = 'audio/aac';
            }

            const recorder = new MediaRecorder(stream, { mimeType });
            audioChunksRef.current = [];

            recorder.ondataavailable = (e) => {
                if (e.data.size > 0) {
                    audioChunksRef.current.push(e.data);
                }
            };

            recorder.onstop = async () => {
                const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });
                const base64Audio = await blobToBase64(audioBlob);
                
                const newAtt: MemoAttachment = {
                    id: generateUUID(),
                    memoId: currentMemo.id,
                    data: base64Audio,
                    type: mimeType,
                    createdAt: Date.now()
                };

                await saveAttachment(newAtt);
                setAttachments(prev => [...prev, newAtt]);
                setIsDirty(true);
                
                // Stop all tracks to release mic
                stream.getTracks().forEach(track => track.stop());
            };

            mediaRecorderRef.current = recorder;
            recorder.start();
            setIsRecording(true);
        } catch (err) {
            console.error("Mic error:", err);
            alert("Unable to access microphone. Please check permissions.");
        }
    };

    const stopRecording = () => {
        if (mediaRecorderRef.current && isRecording) {
            mediaRecorderRef.current.stop();
            setIsRecording(false);
        }
    };

    const removeAttachment = (id: string) => {
        // Mark for deletion but don't delete from DB yet (wait for save)
        setAttachments(prev => prev.filter(a => a.id !== id));
        setDeletedAttachmentIds(prev => [...prev, id]);
        setIsDirty(true);
    };

    // --- Trash Logic ---
    
    const handleRestoreMemo = async (id: string) => {
        await restoreMemo(id);
        loadTrash();
    };
    
    const handleRestoreImage = async (id: string) => {
        await restoreAttachment(id);
        loadTrash();
        alert(t('imageRestored'));
    };

    const handlePermDeleteMemo = async (id: string) => {
        await permanentDeleteMemo(id);
        loadTrash();
        setConfirmDeleteId(null);
    };

    const handlePermDeleteImage = async (id: string) => {
        await permanentDeleteAttachment(id);
        loadTrash();
        setConfirmDeleteId(null);
    };


    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in pb-safe">
            <div className="bg-white w-[94%] max-w-lg rounded-3xl shadow-2xl animate-in slide-in-from-bottom-10 h-[80dvh] flex flex-col overflow-hidden relative">
                
                {/* --- HEADER --- */}
                <div className="flex justify-between items-center p-4 border-b border-gray-100 flex-shrink-0 bg-white z-20">
                    <div className="flex items-center gap-2">
                        {mode !== 'list' && (
                            <button onClick={() => setMode('list')} className="p-1.5 hover:bg-gray-100 rounded-full transition-colors mr-1">
                                <ChevronLeft size={20} className="text-slate-600"/>
                            </button>
                        )}
                        <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                            {mode === 'trash' ? (
                                <><Trash2 size={20} className="text-red-500" /> {t('recycleBin')}</>
                            ) : (
                                <><StickyNote size={20} className="text-amber-500" /> {t('memoPad')}</>
                            )}
                        </h2>
                    </div>
                    
                    <div className="flex items-center gap-2">
                        {mode === 'list' && (
                            <button 
                                onClick={() => setMode('trash')} 
                                className="p-2 text-gray-400 hover:text-slate-600 hover:bg-gray-100 rounded-full transition-colors"
                            >
                                <Trash2 size={18} />
                            </button>
                        )}
                        <button onClick={onClose} className="p-2 bg-gray-100 rounded-full hover:bg-gray-200 active:scale-90 transition-all">
                            <X size={18} />
                        </button>
                    </div>
                </div>

                {/* --- LIST VIEW --- */}
                {mode === 'list' && (
                    <div className="flex-1 overflow-y-auto p-4 space-y-3 no-scrollbar">
                        {memos.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-64 text-gray-300">
                                <StickyNote size={48} className="opacity-20 mb-3"/>
                                <p className="text-sm font-bold">{t('memoEmpty')}</p>
                            </div>
                        ) : (
                            memos.map(memo => (
                                <div 
                                    key={memo.id} 
                                    onClick={() => handleEdit(memo)}
                                    className="bg-yellow-50/30 border border-yellow-100/50 p-4 rounded-2xl active:scale-[0.99] transition-all cursor-pointer hover:shadow-sm relative group"
                                >
                                    <div className="flex justify-between items-start mb-1">
                                        <div className="flex items-center gap-2 pr-6">
                                            <h3 className="font-bold text-slate-800 truncate">{memo.title || t('untitledMemo')}</h3>
                                            {memo.attachmentIds && memo.attachmentIds.length > 0 && (
                                                <ImageIcon size={12} className="text-slate-400" />
                                            )}
                                        </div>
                                        <span className="text-[10px] text-gray-400 font-mono whitespace-nowrap">
                                            {new Date(memo.updatedAt).toLocaleDateString()}
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                                        {memo.content || t('noContent')}
                                    </p>
                                    
                                    <button 
                                        onClick={(e) => { e.stopPropagation(); handleSoftDeleteFromList(memo.id); }}
                                        className="absolute top-3 right-3 p-1.5 text-gray-300 hover:text-red-400 hover:bg-red-50 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                </div>
                            ))
                        )}
                        
                        {/* FAB */}
                        <div className="absolute bottom-6 right-6">
                            <button 
                                onClick={handleCreate}
                                className="w-14 h-14 bg-amber-500 text-white rounded-full shadow-xl shadow-amber-200 flex items-center justify-center active:scale-90 transition-transform hover:bg-amber-600"
                            >
                                <Plus size={24} strokeWidth={3} />
                            </button>
                        </div>
                    </div>
                )}

                {/* --- EDITOR VIEW --- */}
                {mode === 'edit' && currentMemo && (
                    <div className="flex-1 flex flex-col h-full overflow-hidden bg-gray-50/30 relative">
                        {/* Title Input */}
                        <input 
                            className="w-full px-6 py-4 text-lg font-bold bg-transparent outline-none placeholder-gray-300 border-b border-transparent focus:border-gray-100 transition-colors"
                            placeholder={t('memoTitlePlaceholder')}
                            value={currentMemo.title}
                            onChange={e => {
                                setCurrentMemo({...currentMemo, title: e.target.value});
                                setIsDirty(true);
                            }}
                        />
                        
                        {/* Content Area */}
                        <textarea 
                            className="flex-1 w-full px-6 py-4 bg-transparent outline-none resize-none text-sm leading-relaxed text-slate-700 placeholder-gray-300 no-scrollbar"
                            placeholder={t('memoPlaceholder')}
                            value={currentMemo.content}
                            onChange={e => {
                                setCurrentMemo({...currentMemo, content: e.target.value});
                                setIsDirty(true);
                            }}
                        />

                        {/* Attachments Grid */}
                        {attachments.length > 0 && (
                            <div className="px-6 py-3 flex gap-3 overflow-x-auto no-scrollbar min-h-[90px] border-t border-gray-100/50 bg-white/50 backdrop-blur-sm">
                                {attachments.map(att => (
                                    <div key={att.id} className="relative group shrink-0 w-16 h-16 rounded-xl overflow-hidden border border-gray-200 shadow-sm bg-white">
                                        {att.type.startsWith('audio/') ? (
                                            <div 
                                                className="w-full h-full bg-slate-100 flex items-center justify-center cursor-pointer hover:bg-slate-200 transition-colors"
                                                onClick={() => setPreviewItem({data: att.data, type: att.type})}
                                            >
                                                <Headphones size={24} className="text-slate-400" />
                                            </div>
                                        ) : (
                                            <img 
                                                src={att.data} 
                                                alt="att" 
                                                className="w-full h-full object-cover cursor-zoom-in hover:opacity-90 transition-opacity"
                                                onClick={() => setPreviewItem({data: att.data, type: att.type})}
                                            />
                                        )}
                                        
                                        <button 
                                            onClick={() => removeAttachment(att.id)}
                                            className="absolute top-0.5 right-0.5 p-1 bg-black/50 hover:bg-red-500 rounded-full text-white backdrop-blur-sm transition-colors"
                                        >
                                            <X size={10} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Toolbar */}
                        <div className="bg-white border-t border-gray-100 p-4 flex justify-between items-center flex-shrink-0 pb-safe shadow-[0_-5px_20px_rgba(0,0,0,0.02)] z-10">
                            <div className="flex gap-2">
                                {/* Camera Button */}
                                <button 
                                    onClick={() => fileInputRef.current?.click()}
                                    className="p-3 bg-indigo-50 text-indigo-500 rounded-xl hover:bg-indigo-100 active:scale-95 transition-all"
                                >
                                    <Camera size={18} />
                                </button>
                                <input 
                                    type="file" 
                                    ref={fileInputRef} 
                                    className="hidden" 
                                    accept="image/*"
                                    onChange={handleFileSelect}
                                />

                                {/* Mic Button (New) */}
                                <button 
                                    onClick={isRecording ? stopRecording : startRecording}
                                    className={`p-3 rounded-xl active:scale-95 transition-all flex items-center justify-center ${
                                        isRecording 
                                        ? 'bg-red-50 text-red-500 animate-pulse ring-2 ring-red-100' 
                                        : 'bg-indigo-50 text-indigo-500 hover:bg-indigo-100'
                                    }`}
                                >
                                    {isRecording ? <Square size={18} fill="currentColor" /> : <Mic size={18} />}
                                </button>

                                <button 
                                    onClick={handleDelete}
                                    className="p-3 bg-red-50 text-red-500 rounded-xl hover:bg-red-100 active:scale-95 transition-all"
                                >
                                    <Trash2 size={18} />
                                </button>
                            </div>
                            
                            <button 
                                onClick={handleSave}
                                disabled={!isDirty}
                                className="px-6 py-3 bg-slate-900 text-white font-bold rounded-xl shadow-lg active:scale-95 transition-all disabled:opacity-50 disabled:shadow-none"
                            >
                                {t('save')}
                            </button>
                        </div>
                    </div>
                )}

                {/* --- TRASH VIEW --- */}
                {mode === 'trash' && (
                    <div className="flex-1 flex flex-col h-full overflow-hidden">
                        {/* Trash Tabs */}
                        <div className="p-4 flex gap-2 border-b border-gray-50">
                            <button 
                                onClick={() => setTrashTab('memos')}
                                className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${trashTab === 'memos' ? 'bg-red-50 text-red-600' : 'bg-gray-50 text-gray-400'}`}
                            >
                                {t('trashNotes')}
                            </button>
                            <button 
                                onClick={() => setTrashTab('images')}
                                className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${trashTab === 'images' ? 'bg-red-50 text-red-600' : 'bg-gray-50 text-gray-400'}`}
                            >
                                {t('trashImages')}
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-4 space-y-3 no-scrollbar">
                            {trashTab === 'memos' ? (
                                trashMemos.length === 0 ? (
                                    <div className="text-center py-10 text-gray-300 text-sm font-bold">{t('trashEmpty')}</div>
                                ) : (
                                    trashMemos.map(memo => (
                                        <div key={memo.id} className="bg-gray-50 p-4 rounded-2xl border border-gray-100 flex justify-between items-center">
                                            <div className="overflow-hidden pr-4">
                                                <div className="font-bold text-slate-700 truncate">{memo.title || t('untitledMemo')}</div>
                                                <div className="text-[10px] text-gray-400">Deleted: {new Date(memo.updatedAt).toLocaleDateString()}</div>
                                            </div>
                                            <div className="flex gap-2 shrink-0">
                                                <button 
                                                    onClick={() => handleRestoreMemo(memo.id)}
                                                    className="p-2 bg-green-50 text-green-600 rounded-xl hover:bg-green-100 active:scale-90"
                                                >
                                                    <RotateCcw size={16} />
                                                </button>
                                                <button 
                                                    onClick={() => setConfirmDeleteId(memo.id)}
                                                    className="p-2 bg-red-50 text-red-500 rounded-xl hover:bg-red-100 active:scale-90"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        </div>
                                    ))
                                )
                            ) : (
                                // IMAGES TRASH (includes audio technically)
                                trashImages.length === 0 ? (
                                    <div className="text-center py-10 text-gray-300 text-sm font-bold">{t('trashEmpty')}</div>
                                ) : (
                                    <div className="grid grid-cols-3 gap-3">
                                        {trashImages.map(img => (
                                            <div key={img.id} className="relative group rounded-xl overflow-hidden aspect-square border border-gray-100 shadow-sm bg-gray-50">
                                                {img.type.startsWith('audio/') ? (
                                                    <div 
                                                        className="w-full h-full bg-slate-100 flex items-center justify-center cursor-pointer"
                                                        onClick={() => setPreviewItem({data: img.data, type: img.type})}
                                                    >
                                                        <Headphones size={24} className="text-slate-400" />
                                                    </div>
                                                ) : (
                                                    <img src={img.data} className="w-full h-full object-cover" onClick={() => setPreviewItem({data: img.data, type: img.type})} />
                                                )}
                                                
                                                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2">
                                                     <button 
                                                        onClick={() => handleRestoreImage(img.id)}
                                                        className="p-1.5 bg-green-500 text-white rounded-full hover:scale-110 transition-transform"
                                                    >
                                                        <RotateCcw size={14} />
                                                    </button>
                                                    <button 
                                                        onClick={() => setConfirmDeleteId(img.id)}
                                                        className="p-1.5 bg-red-500 text-white rounded-full hover:scale-110 transition-transform"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )
                            )}
                        </div>
                    </div>
                )}
                
                {/* --- CONFIRM DELETE MODAL --- */}
                {confirmDeleteId && (
                     <div className="absolute bottom-6 left-4 right-4 bg-red-50 p-4 rounded-2xl border border-red-100 shadow-xl animate-in fade-in slide-in-from-bottom-5 z-30">
                         <div className="flex items-center gap-2 text-red-500 font-bold text-xs mb-3 justify-center">
                             <AlertTriangle size={14} /> {t('irreversible')}
                         </div>
                         <div className="flex gap-2">
                             <button onClick={() => setConfirmDeleteId(null)} className="flex-1 py-2 bg-white text-gray-500 text-xs font-bold rounded-xl border border-gray-100">{t('cancel')}</button>
                             <button 
                                onClick={() => trashTab === 'memos' ? handlePermDeleteMemo(confirmDeleteId) : handlePermDeleteImage(confirmDeleteId)} 
                                className="flex-1 py-2 bg-red-500 text-white text-xs font-bold rounded-xl shadow-sm"
                             >
                                 {t('confirm')}
                             </button>
                         </div>
                     </div>
                )}
                
                {/* --- MEDIA PREVIEW OVERLAY (Image & Audio) --- */}
                {previewItem && (
                    <div 
                        className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-sm flex items-center justify-center animate-in fade-in duration-200"
                        onClick={() => setPreviewItem(null)}
                    >
                        <button 
                            className="absolute top-4 right-4 p-3 bg-white/10 rounded-full text-white hover:bg-white/20 transition-colors"
                        >
                            <X size={24} />
                        </button>
                        
                        {previewItem.type.startsWith('audio/') ? (
                             <div 
                                className="bg-white p-8 rounded-3xl w-[90%] max-w-sm flex flex-col items-center gap-4 animate-in zoom-in-95"
                                onClick={(e) => e.stopPropagation()}
                             >
                                 <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center text-slate-400">
                                     <Headphones size={32} />
                                 </div>
                                 <h3 className="text-slate-700 font-bold text-sm">Voice Note</h3>
                                 <audio controls src={previewItem.data} className="w-full" autoPlay />
                             </div>
                        ) : (
                            <img 
                                src={previewItem.data} 
                                alt="Preview" 
                                className="max-w-full max-h-[90dvh] object-contain p-4 animate-in zoom-in-95 duration-300"
                                onClick={(e) => e.stopPropagation()} 
                            />
                        )}
                    </div>
                )}

            </div>
        </div>
    );
};

export default MemoWidget;