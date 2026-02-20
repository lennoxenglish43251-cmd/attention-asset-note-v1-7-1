
import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, StopCircle, Plus, Zap, Power, Flag, Tag, Check, Battery, BatteryCharging, BatteryWarning, History, Clock, Target, Circle, Wind, CornerDownLeft, X as XIcon } from 'lucide-react';
import { TimeLog, EnergyLevel, FocusPurity, TimerSession } from '../types';
import { UNIT_MINUTES } from '../constants';
import { saveLog } from '../services/db';
import { useLanguage } from '../contexts/LanguageContext';
import { useTimer } from '../contexts/TimerContext';
import { useCategories } from '../contexts/CategoryContext';
import { useSettings } from '../contexts/SettingsContext';
import { getLocalDateStr, generateUUID } from '../utils';

interface TimerWidgetProps {
  onLogSaved: () => void;
  onManualAdd: () => void;
}

const TimerWidget: React.FC<TimerWidgetProps> = ({ onLogSaved, onManualAdd }) => {
  const { t } = useLanguage();
  const { categories } = useCategories();
  const { minimalistMode } = useSettings();
  
  const {
    sessions,
    activeSessionId,
    activeSession,
    createSession,
    switchSession,
    closeSession,
    start, 
    pause, 
    setTitle, 
    setCategory, 
    toggleSubCategory,
    addMarker,
    updateMarker,
    getCurrentDuration,
    repeatSession
  } = useTimer();

  const [showSaveSheet, setShowSaveSheet] = useState(false);
  const [isEditTitleMode, setIsEditTitleMode] = useState(false);
  const [isParallelSetup, setIsParallelSetup] = useState(false); 
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [showInterruptCategoryPicker, setShowInterruptCategoryPicker] = useState(false);
  const [continueDirectionDraft, setContinueDirectionDraft] = useState<TimeLog | null>(null);

  // Parallel Retro State (New)
  const [isParallelRetroMode, setIsParallelRetroMode] = useState(false);
  const [parallelRetroTime, setParallelRetroTime] = useState('');

  // Adjustment States for End Time
  const [adjStartTime, setAdjStartTime] = useState('');
  const [adjEndTime, setAdjEndTime] = useState('');

  const markersEndRef = useRef<HTMLDivElement>(null);
  const saveSheetInputRef = useRef<HTMLTextAreaElement>(null);
  
  const [energy, setEnergy] = useState<EnergyLevel | undefined>(undefined);
  const [purity, setPurity] = useState<FocusPurity | undefined>(undefined);
  const [subAllocations, setSubAllocations] = useState<Record<string, string>>({});

  // Retroactive Start States (Main Idle)
  const [isRetroMode, setIsRetroMode] = useState(false);
  const [retroTime, setRetroTime] = useState('');
  const retroInputRef = useRef<HTMLInputElement>(null);

  const [, setTick] = useState(0);

  const isRunning = activeSession?.isRunning || false;
  const currentMs = activeSessionId ? getCurrentDuration(activeSessionId) : 0;
  
  const currentTitle = activeSession?.title || '';
  const currentCategoryId = activeSession?.categoryId || categories[0]?.id;
  const currentSubIds = activeSession?.subCategoryIds || [];
  const currentMarkers = activeSession?.markers || [];
  const currentSessionStart = activeSession?.sessionStartTime;

  useEffect(() => {
    const interval = window.setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
      if (currentMarkers.length > 0 && markersEndRef.current) {
          markersEndRef.current.scrollIntoView({ behavior: 'smooth' });
      }
  }, [currentMarkers.length]);

  const toHHMM = (d: Date) => {
      return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
  };

  // --- Main Start Logic ---
  const handleQuickStart = (catId?: string, customTime?: number) => {
    setEnergy(undefined);
    setPurity(undefined);
    setSubAllocations({});
    
    let targetCatId = catId;
    if (!targetCatId) {
        if (minimalistMode) {
            const undefinedCat = categories.find(c => c.id === 'c_undefined');
            if (undefinedCat) targetCatId = undefinedCat.id;
        } 
        if (!targetCatId && categories.length > 0) {
            targetCatId = categories[0].id;
        }
    }

    if (targetCatId) {
        createSession(targetCatId, customTime);
        setContinueDirectionDraft(null);
        setIsRetroMode(false);
        setRetroTime('');
    }
  };

  // --- Parallel Start Logic (with Retro support) ---
  const handleParallelStart = (catId: string) => {
      let customTime: number | undefined = undefined;

      if (isParallelRetroMode && parallelRetroTime) {
          const [h, m] = parallelRetroTime.split(':').map(Number);
          const now = new Date();
          const targetDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0);
          
          // Handle day crossover if user picks time later than now (assume yesterday? No, just keep today for simplicity or clamp)
          // For simplicity in this widget, we assume "Time Travel" is always earlier today.
          customTime = targetDate.getTime();
      }

      createSession(catId, customTime);
      setContinueDirectionDraft(null);
      
      // Cleanup
      setIsParallelSetup(false);
      setIsParallelRetroMode(false);
      setParallelRetroTime('');
  };

  const handleStopClick = async () => {
    if (isRunning) {
        pause();
    }
    
    if (minimalistMode) {
        await handleSaveFinal(true);
    } else {
        const now = new Date();
        const totalMs = getCurrentDuration(activeSessionId);
        const startD = new Date(now.getTime() - totalMs);
        
        setAdjStartTime(toHHMM(startD));
        setAdjEndTime(toHHMM(now));

        setShowSaveSheet(true);
    }
  };

  const saveSessionDirectly = async (sessionId: string, closeAfterSave = true) => {
    const session = sessions[sessionId];
    if (!session) return false;

    let totalMs = getCurrentDuration(sessionId);
    if (totalMs < 0) totalMs = 0;

    const finalEndTime = Date.now();
    const finalStartTime = session.sessionStartTime || (finalEndTime - totalMs);
    const durationMins = totalMs / 1000 / 60;

    if (durationMins < 0.1) {
      if (closeAfterSave) closeSession(sessionId);
      return false;
    }

    const sessionCat = categories.find(c => c.id === session.categoryId);
    const isWaste = sessionCat?.type === 'WASTE';

    const newLog: TimeLog = {
      id: generateUUID(),
      title: session.title || sessionCat?.name || t('uncategorized'),
      categoryId: session.categoryId,
      subCategoryIds: session.subCategoryIds || [],
      subCategoryDurations: {},
      startTime: finalStartTime,
      endTime: finalEndTime,
      duration: durationMins,
      units: durationMins / UNIT_MINUTES,
      isWaste: isWaste,
      dateStr: getLocalDateStr(new Date(finalStartTime)),
      markers: session.markers,
      updatedAt: Date.now()
    };

    await saveLog(newLog);
    window.dispatchEvent(new Event('chronos-log-saved'));
    if (closeAfterSave) closeSession(sessionId);
    onLogSaved();
    return true;
  };

  const handleInterrupt = async () => {
    if (!activeSessionId || !activeSession) return;

    const resumeDraft: TimeLog = {
      id: generateUUID(),
      title: activeSession.title,
      categoryId: activeSession.categoryId,
      subCategoryIds: activeSession.subCategoryIds,
      startTime: Date.now(),
      endTime: Date.now(),
      duration: 0,
      units: 0,
      isWaste: false,
      dateStr: getLocalDateStr(new Date()),
      markers: []
    };

    await saveSessionDirectly(activeSessionId);
    setContinueDirectionDraft(resumeDraft);
    setShowInterruptCategoryPicker(true);
  };

  const handleContinueDirection = async () => {
    if (!activeSessionId || !continueDirectionDraft) return;
    await saveSessionDirectly(activeSessionId);
    repeatSession(continueDirectionDraft);
    setContinueDirectionDraft(null);
  };

  const handleAllocationChange = (id: string, val: string) => {
      setSubAllocations(prev => ({ ...prev, [id]: val }));
  };

  const handleSaveFinal = async (skipUIUpdate = false) => {
    if (!activeSessionId || !activeSession) return;

    let totalMs = getCurrentDuration(activeSessionId);
    if (totalMs < 0) totalMs = 0; 

    const now = new Date();
    let finalStartTime = currentSessionStart || (now.getTime() - totalMs);
    let finalEndTime = now.getTime();

    if (!skipUIUpdate && showSaveSheet && adjStartTime && adjEndTime) {
        const [sh, sm] = adjStartTime.split(':').map(Number);
        const [eh, em] = adjEndTime.split(':').map(Number);
        
        const sDate = new Date(finalStartTime); 
        sDate.setHours(sh, sm, 0, 0);
        
        const eDate = new Date(finalEndTime); 
        eDate.setHours(eh, em, 0, 0);
        
        if (eDate.getTime() < sDate.getTime()) {
             eDate.setDate(eDate.getDate() + 1);
        }
        
        finalStartTime = sDate.getTime();
        finalEndTime = eDate.getTime();
        totalMs = finalEndTime - finalStartTime;
    }

    const durationMins = totalMs / 1000 / 60;
    
    if (durationMins < 0.1) {
        closeSession(activeSessionId); 
        setShowSaveSheet(false);
        return;
    }

    const currentCatDef = categories.find(c => c.id === currentCategoryId);
    const isWaste = currentCatDef?.type === 'WASTE';

    const finalAllocations: Record<string, number> = {};
    Object.entries(subAllocations).forEach(([k, v]) => {
        const num = parseFloat(v as string);
        if (!isNaN(num) && num > 0) {
            finalAllocations[k] = num;
        }
    });

    const newLog: TimeLog = {
      id: generateUUID(),
      title: currentTitle || currentCatDef?.name || t('uncategorized'),
      categoryId: currentCategoryId,
      subCategoryIds: currentSubIds || [],
      subCategoryDurations: finalAllocations,
      startTime: finalStartTime,
      endTime: finalEndTime,
      duration: durationMins,
      units: durationMins / UNIT_MINUTES,
      isWaste: isWaste,
      dateStr: getLocalDateStr(new Date(finalStartTime)),
      markers: currentMarkers,
      energyLevel: energy,
      purity: purity,
      updatedAt: Date.now() // Add timestamp for Smart Sync
    };

    await saveLog(newLog);
    window.dispatchEvent(new Event('chronos-log-saved'));

    closeSession(activeSessionId); 
    
    setEnergy(undefined);
    setPurity(undefined);
    setSubAllocations({});
    setContinueDirectionDraft(null);
    if (!skipUIUpdate) setShowSaveSheet(false);
    onLogSaved();
  };

  // --- Retroactive Logic (Main) ---
  const handleRetroTimeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      setRetroTime(e.target.value);
  };

  const handleRetroStart = (catId: string) => {
      if (!retroTime) {
          handleQuickStart(catId);
          return;
      }
      const [h, m] = retroTime.split(':').map(Number);
      const now = new Date();
      const targetDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0);
      let finalTime = targetDate.getTime();
      handleQuickStart(catId, finalTime);
  };

  const formatTime = (ms: number) => {
    const isNegative = ms < 0;
    const absMs = Math.abs(ms);
    const totalSeconds = Math.floor(absMs / 1000);
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    return `${isNegative ? '-' : ''}${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const getAdjustedDurationDisplay = () => {
      if (!adjStartTime || !adjEndTime) return formatTime(currentMs);
      const [sh, sm] = adjStartTime.split(':').map(Number);
      const [eh, em] = adjEndTime.split(':').map(Number);
      const startMs = sh * 60 + sm;
      let endMs = eh * 60 + em;
      if (endMs < startMs) endMs += 24 * 60; 
      const diffMins = endMs - startMs;
      return formatTime(diffMins * 60 * 1000);
  };

  const activeCat = categories.find(c => c.id === currentCategoryId);
  const defaultMinCat = categories.find(c => c.id === 'c_undefined') || categories[0];
  const isIdle = !activeSession || (!activeSession.isRunning && activeSession.accumulated === 0);

  const otherSessions = (Object.values(sessions) as TimerSession[])
    .filter(s => s.id !== activeSessionId)
    .sort((a, b) => (a.startTime || 0) - (b.startTime || 0)); 

  return (
    <>
      <div className="bg-white rounded-[2rem] shadow-[0_10px_40px_-10px_rgba(0,0,0,0.05)] border border-gray-100 overflow-hidden relative transition-all duration-300">
        
        {/* --- Category Picker Overlay (Active Session) --- */}
        {showCategoryPicker && (
            <div className="absolute inset-0 z-40 bg-white/95 backdrop-blur-md flex flex-col p-6 animate-in fade-in">
                <div className="flex justify-between items-center mb-6">
                     <h3 className="font-bold text-slate-700 flex items-center gap-2">
                         <Tag size={18} /> {t('category')}
                     </h3>
                     <button onClick={() => setShowCategoryPicker(false)} className="p-2 bg-gray-100 rounded-full hover:bg-gray-200"><XIcon size={18}/></button>
                </div>
                <div className="grid grid-cols-3 gap-3 overflow-y-auto pb-safe no-scrollbar">
                     {categories.map(cat => (
                        <button
                           key={cat.id}
                           onClick={() => { setCategory(cat.id); setShowCategoryPicker(false); }}
                           className={`flex flex-col items-center justify-center p-3 rounded-2xl active:scale-95 transition-all aspect-square border ${currentCategoryId === cat.id ? 'border-blue-500 bg-blue-50' : 'border-transparent hover:border-gray-200 bg-gray-50'}`}
                        >
                           <div className="w-3.5 h-3.5 rounded-full mb-2 shadow-sm" style={{ backgroundColor: cat.color }} />
                           {/* Fixed height text container for alignment */}
                           <div className="h-[26px] w-full flex items-center justify-center">
                               <span className="text-[10px] font-bold text-slate-600 text-center leading-tight line-clamp-2">
                                 {cat.name}
                               </span>
                           </div>
                        </button>
                     ))}
                </div>
            </div>
        )}

        {/* --- Parallel Setup Overlay (With Retro Support) --- */}
        {isParallelSetup && (
            <div className="absolute inset-0 z-40 bg-white flex flex-col p-6 animate-in fade-in">
                <div className="flex justify-between items-center mb-4">
                     <h3 className="font-bold text-slate-700 flex items-center gap-2">
                         <Plus size={18} /> {t('quickStart')}
                     </h3>
                     <button onClick={() => setIsParallelSetup(false)} className="p-2 bg-gray-100 rounded-full hover:bg-gray-200"><XIcon size={18}/></button>
                </div>

                {/* Parallel Time Travel Toggle */}
                <div className="bg-gray-50 p-3 rounded-2xl border border-gray-100 mb-4 transition-all">
                    <button 
                         onClick={() => setIsParallelRetroMode(!isParallelRetroMode)}
                         className={`w-full flex items-center justify-between text-xs font-bold transition-colors ${isParallelRetroMode ? 'text-indigo-600' : 'text-gray-400'}`}
                    >
                        <div className="flex items-center gap-2">
                            <History size={14} /> {t('startFromPast')}
                        </div>
                        <div className={`w-8 h-4 rounded-full relative transition-colors ${isParallelRetroMode ? 'bg-indigo-50' : 'bg-gray-200'}`}>
                            <div className={`absolute top-0.5 w-3 h-3 bg-white rounded-full transition-all shadow-sm ${isParallelRetroMode ? 'left-4' : 'left-0.5'}`}></div>
                        </div>
                    </button>

                    {isParallelRetroMode && (
                        <div className="mt-3 animate-in slide-in-from-top-2">
                             <input 
                                 type="time" 
                                 value={parallelRetroTime}
                                 onChange={(e) => setParallelRetroTime(e.target.value)}
                                 className="w-full bg-white border border-indigo-100 rounded-xl px-3 py-2 text-lg font-bold text-slate-700 outline-none focus:border-indigo-300 text-center"
                             />
                        </div>
                    )}
                </div>

                <div className="grid grid-cols-3 gap-3 overflow-y-auto pb-safe no-scrollbar">
                     {categories.map(cat => (
                        <button
                           key={cat.id}
                           onClick={() => handleParallelStart(cat.id)}
                           className={`flex flex-col items-center justify-center p-3 rounded-2xl active:scale-95 transition-all aspect-square border hover:border-gray-200 bg-gray-50 active:bg-gray-100 ${isParallelRetroMode ? 'border-indigo-200 bg-indigo-50/50' : 'border-transparent'}`}
                        >
                           <div className="w-3.5 h-3.5 rounded-full mb-2 shadow-sm" style={{ backgroundColor: cat.color }} />
                           {/* Fixed height text container for alignment */}
                           <div className="h-[26px] w-full flex items-center justify-center">
                               <span className="text-[10px] font-bold text-slate-600 text-center leading-tight line-clamp-2">
                                 {cat.name}
                               </span>
                           </div>
                        </button>
                     ))}
                </div>
            </div>
        )}

        {showInterruptCategoryPicker && (
            <div className="absolute inset-0 z-40 bg-white/95 backdrop-blur-md flex flex-col p-6 animate-in fade-in">
                <div className="flex justify-between items-center mb-6">
                     <h3 className="font-bold text-slate-700 flex items-center gap-2">
                         <Power size={18} /> {t('interruptAndSwitch')}
                     </h3>
                     <button onClick={() => setShowInterruptCategoryPicker(false)} className="p-2 bg-gray-100 rounded-full hover:bg-gray-200"><XIcon size={18}/></button>
                </div>
                <div className="grid grid-cols-3 gap-3 overflow-y-auto pb-safe no-scrollbar">
                     {categories.map(cat => (
                        <button
                           key={cat.id}
                           onClick={() => {
                             createSession(cat.id);
                             setShowInterruptCategoryPicker(false);
                           }}
                           className="flex flex-col items-center justify-center p-3 rounded-2xl active:scale-95 transition-all aspect-square border border-transparent hover:border-gray-200 bg-gray-50"
                        >
                           <div className="w-3.5 h-3.5 rounded-full mb-2 shadow-sm" style={{ backgroundColor: cat.color }} />
                           <div className="h-[26px] w-full flex items-center justify-center">
                               <span className="text-[10px] font-bold text-slate-600 text-center leading-tight line-clamp-2">{cat.name}</span>
                           </div>
                        </button>
                     ))}
                </div>
            </div>
        )}

        {isIdle ? (
          // --- IDLE VIEW ---
          <div className="p-6">
             <div className="text-center mb-6">
                <h2 className="text-slate-400 text-xs font-bold uppercase tracking-widest mb-1 opacity-60">
                    {isRetroMode && retroTime ? `${t('startFromPast')} ${retroTime}` : t('start')}
                </h2>
                <div className="text-4xl font-mono font-bold text-slate-200 tracking-tighter">00:00:00</div>
             </div>
             
             {isRetroMode && (
                 <div className="mb-6 flex justify-center animate-in fade-in zoom-in-95">
                     <div className="bg-indigo-50 p-2 rounded-2xl border border-indigo-100 flex items-center gap-2">
                         <input 
                             ref={retroInputRef}
                             type="time" 
                             className="bg-white px-3 py-2 rounded-xl text-lg font-bold text-indigo-600 outline-none border border-indigo-100 shadow-sm"
                             value={retroTime}
                             onChange={handleRetroTimeChange}
                         />
                         <button 
                             onClick={() => setIsRetroMode(false)}
                             className="p-2 text-indigo-400 hover:text-indigo-600"
                         >
                             <Clock size={16} />
                         </button>
                     </div>
                 </div>
             )}

             {minimalistMode ? (
                 <div className="flex flex-col items-center py-4">
                    <button 
                        onClick={() => isRetroMode ? handleRetroStart(defaultMinCat.id) : handleQuickStart()}
                        className="group relative w-full max-w-[240px] aspect-square rounded-[2.5rem] bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-2xl shadow-blue-200 flex flex-col items-center justify-center gap-4 active:scale-95 transition-all hover:shadow-blue-300 overflow-hidden mb-6"
                    >
                        <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -translate-y-8 translate-x-8 blur-2xl group-hover:scale-110 transition-transform duration-700"></div>
                        <div className="relative p-5 bg-white/20 rounded-full backdrop-blur-sm border border-white/10 group-active:scale-90 transition-transform">
                             <Power size={40} strokeWidth={2.5} className="drop-shadow-sm" />
                        </div>
                        <span className="text-xl font-bold tracking-tight relative z-10">{t('focusNow')}</span>
                    </button>
                    
                    <div className="flex flex-col items-center gap-2 mb-4">
                        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                            {t('minimalistModeActive')}
                        </div>
                    </div>

                    <div className="flex gap-4">
                        <button 
                           onClick={() => setIsRetroMode(!isRetroMode)}
                           className={`text-slate-400 font-bold flex items-center gap-1.5 hover:text-indigo-500 transition-colors text-xs py-2 px-3 active:opacity-60 rounded-lg ${isRetroMode ? 'bg-indigo-50 text-indigo-600' : ''}`}
                         >
                           <History size={14} /> {t('startFromPast')}
                         </button>
                        <button 
                           onClick={onManualAdd}
                           className="text-slate-400 font-bold flex items-center gap-1.5 hover:text-slate-600 transition-colors text-xs py-2 px-3 active:opacity-60"
                         >
                           <Plus size={14} /> {t('manualAdd')}
                         </button>
                    </div>
                 </div>
             ) : (
                 <>
                     {!isRetroMode && (
                         <button 
                            onClick={() => handleQuickStart()}
                            className="w-full mb-6 py-5 rounded-3xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold text-lg shadow-xl shadow-blue-200 flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
                         >
                            <Zap fill="currentColor" size={20} /> {t('quickStart')}
                         </button>
                     )}

                     {isRetroMode && (
                        <div className="text-center text-xs text-indigo-500 font-bold mb-3 animate-pulse">
                            {t('selectCategoryToStart')}
                        </div>
                     )}

                     <div className="grid grid-cols-3 gap-3 mb-6">
                        {categories.map(cat => (
                           <button
                              key={cat.id}
                              onClick={() => isRetroMode ? handleRetroStart(cat.id) : handleQuickStart(cat.id)}
                              className={`flex flex-col items-center justify-center p-3 rounded-2xl active:scale-95 transition-all aspect-square border hover:border-gray-200 touch-manipulation ${isRetroMode ? 'bg-indigo-50 border-indigo-200 shadow-sm' : 'bg-gray-50 border-transparent active:bg-gray-100'}`}
                           >
                              <div className="w-3.5 h-3.5 rounded-full mb-2 shadow-sm" style={{ backgroundColor: cat.color }} />
                              {/* Fixed height text container for alignment: Enforces 2-line height even for 1-line text */}
                              <div className="h-[26px] w-full flex items-center justify-center">
                                  <span className="text-[10px] font-bold text-slate-600 text-center leading-tight line-clamp-2">
                                    {cat.name}
                                  </span>
                              </div>
                           </button>
                        ))}
                     </div>

                     <div className="flex gap-3">
                         <button 
                           onClick={() => setIsRetroMode(!isRetroMode)}
                           className={`flex-1 py-4 rounded-2xl border-2 border-dashed font-bold flex items-center justify-center gap-2 hover:bg-gray-50 active:scale-[0.98] transition-all text-xs ${isRetroMode ? 'border-indigo-300 text-indigo-600 bg-indigo-50' : 'border-gray-100 text-gray-400'}`}
                         >
                           <Clock size={16} /> {isRetroMode ? t('cancel') : t('startFromPast')}
                         </button>

                         <button 
                           onClick={onManualAdd}
                           className="flex-1 py-4 rounded-2xl border-2 border-dashed border-gray-100 text-gray-400 font-bold flex items-center justify-center gap-2 hover:bg-gray-50 active:scale-[0.98] transition-all text-xs"
                         >
                           <Plus size={16} /> {t('manualAdd')}
                         </button>
                     </div>
                 </>
             )}
          </div>
        ) : (
          // --- ACTIVE VIEW ---
          <div className="p-8 flex flex-col items-center justify-center min-h-[360px] relative" style={{ backgroundColor: isRunning ? `${activeCat?.color}08` : '#fff' }}>
             
             {/* New Timer Button (Parallel) */}
             <div className="absolute top-4 left-4">
                 <button 
                    onClick={() => setIsParallelSetup(true)} 
                    className="p-3 bg-white rounded-full shadow-sm border border-gray-100 text-gray-400 hover:text-blue-500 active:scale-90 transition-all"
                    title="New Parallel Timer"
                 >
                     <Plus size={18} />
                 </button>
             </div>

             <div className="absolute top-4 right-4">
                 <button
                    onClick={handleInterrupt}
                    className="p-3 rounded-full bg-amber-400 text-white shadow-lg shadow-amber-200 hover:bg-amber-500 active:scale-90 transition-all"
                    title={t('interruptAndSwitch')}
                 >
                    <Pause fill="currentColor" size={18} />
                 </button>
             </div>

             <div className="mb-8 w-full text-center relative px-2">
                <button 
                  onClick={() => setShowCategoryPicker(true)}
                  className="mx-auto flex items-center justify-center gap-2 px-5 py-2 rounded-full bg-white shadow-sm border border-gray-100 mb-4 active:scale-95 transition-transform"
                >
                   <div className="w-2.5 h-2.5 rounded-full shadow-[0_0_8px_rgba(0,0,0,0.2)]" style={{ backgroundColor: activeCat?.color }} />
                   <span className="font-bold text-slate-700 text-sm tracking-tight">
                      {activeCat?.name}
                   </span>
                </button>

                {!isEditTitleMode ? (
                    <div 
                      onClick={() => setIsEditTitleMode(true)}
                      className="text-xl text-slate-700 font-bold min-h-[32px] cursor-text border-b border-transparent hover:border-gray-200 active:opacity-60 transition-all inline-block px-4 py-1 w-full break-words whitespace-pre-wrap leading-snug"
                    >
                      {currentTitle || t('placeholder')}
                    </div>
                ) : (
                    <textarea 
                      autoFocus
                      onBlur={() => setIsEditTitleMode(false)}
                      className="text-xl text-center font-bold bg-transparent border-b-2 border-blue-500 outline-none w-full text-slate-800 py-1 resize-none leading-snug"
                      value={currentTitle}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder={t('placeholder')}
                      autoComplete="off"
                      rows={2}
                      onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                              e.preventDefault();
                              e.currentTarget.blur();
                          }
                      }}
                    />
                )}
             </div>

             <div className="mb-12 text-center relative">
               <div className="text-7xl font-mono font-bold tracking-tighter text-slate-800 tabular-nums leading-none">
                 {formatTime(currentMs)}
               </div>
               {isRunning && (
                  <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-green-50 text-green-600 px-2 py-0.5 rounded-full border border-green-100">
                     <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></div>
                     <span className="text-[10px] font-bold uppercase tracking-widest">{t('live')}</span>
                  </div>
               )}
               {currentSessionStart && (
                  <div className="absolute -top-5 left-1/2 -translate-x-1/2 text-slate-300 text-[10px] font-mono whitespace-nowrap bg-white/50 px-2 rounded-full">
                     {new Date(currentSessionStart).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})} start
                  </div>
               )}
             </div>

             {currentMarkers.length > 0 && (
                 <div className="w-full max-h-24 overflow-y-auto mb-8 px-4 no-scrollbar border-t border-b border-gray-100 py-3 bg-white/50">
                     <div className="flex flex-col gap-2.5">
                         {currentMarkers.map((marker, idx) => (
                             <div key={idx} className="flex items-center gap-3 text-xs">
                                 <span className="font-mono text-slate-400 bg-slate-50 px-1 rounded">{formatTime(marker.relativeTime)}</span>
                                 <div className="w-1.5 h-1.5 rounded-full bg-blue-400 shrink-0"></div>
                                 <input 
                                     className="bg-transparent outline-none flex-1 text-slate-600 placeholder-gray-300 font-medium"
                                     value={marker.label}
                                     onChange={(e) => updateMarker(idx, e.target.value)}
                                     placeholder={t('markerName')}
                                 />
                             </div>
                         ))}
                         <div ref={markersEndRef} />
                     </div>
                 </div>
             )}

             <div className="grid grid-cols-[56px_96px_56px] items-center justify-center gap-6">
                <button 
                  onClick={addMarker}
                  className="w-14 h-14 rounded-full bg-indigo-50 text-indigo-500 flex items-center justify-center hover:bg-indigo-100 active:scale-90 transition-all border border-indigo-100"
                >
                  <Flag size={20} fill="currentColor" />
                </button>

                {isRunning ? (
                    <button 
                      onClick={pause}
                      className="w-24 h-24 rounded-[2rem] bg-amber-400 text-white flex items-center justify-center shadow-xl shadow-amber-200 active:scale-90 transition-all animate-in zoom-in"
                    >
                      <Pause fill="currentColor" size={36} />
                    </button>
                ) : (
                    <button 
                      onClick={() => start()}
                      className="w-24 h-24 rounded-[2rem] bg-green-500 text-white flex items-center justify-center shadow-xl shadow-green-200 active:scale-90 transition-all animate-in zoom-in"
                    >
                      <Play fill="currentColor" size={36} className="ml-1" />
                    </button>
                )}

                <button 
                  onClick={handleStopClick}
                  className={`w-14 h-14 rounded-full border-2 text-red-500 flex items-center justify-center shadow-sm active:scale-90 transition-all ${minimalistMode ? 'border-red-500 bg-red-50' : 'border-red-100 bg-white'}`}
                >
                  <StopCircle size={24} fill={minimalistMode ? "currentColor" : "none"} />
                </button>
             </div>

             {continueDirectionDraft && isRunning && (
                <div className="w-full mt-6 px-3">
                    <div className="bg-white border border-gray-100 rounded-2xl p-3 shadow-sm flex items-center justify-between gap-3">
                        <div className="min-w-0 flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-xl shadow-sm flex items-center justify-center" style={{ backgroundColor: `${categories.find(c => c.id === continueDirectionDraft.categoryId)?.color || '#94a3b8'}22` }}>
                                <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: categories.find(c => c.id === continueDirectionDraft.categoryId)?.color || '#94a3b8' }} />
                            </div>
                            <div className="min-w-0">
                                <div className="text-[10px] font-bold text-gray-400 uppercase leading-none mb-1">{t('previousDirection')}</div>
                                <div className="text-xs font-bold text-slate-700 truncate">
                                    {categories.find(c => c.id === continueDirectionDraft.categoryId)?.name || t('uncategorized')}
                                </div>
                            </div>
                        </div>
                        <button
                          onClick={handleContinueDirection}
                          className="shrink-0 px-3 py-2 rounded-xl bg-blue-500 text-white font-bold text-xs flex items-center gap-1.5 active:scale-95 transition-all"
                        >
                          <CornerDownLeft size={13} />
                          <span>{t('continuePreviousDirection')}</span>
                        </button>
                    </div>
                </div>
             )}

             {/* --- PARALLEL SESSIONS LIST --- */}
             {otherSessions.length > 0 && (
                <div className="w-full mt-8 flex flex-col gap-2 animate-in slide-in-from-bottom-2 px-2">
                    <h4 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest pl-1 mb-1">{t('live')}</h4>
                    {otherSessions.map(s => {
                        const c = categories.find(cat => cat.id === s.categoryId);
                        const dur = getCurrentDuration(s.id); 
                        return (
                            <div 
                                key={s.id} 
                                onClick={() => switchSession(s.id)} 
                                className="bg-white border border-gray-100 p-3 rounded-2xl shadow-sm flex justify-between items-center active:scale-95 transition-all cursor-pointer hover:shadow-md"
                            >
                                <div className="flex items-center gap-3">
                                    <div className={`w-2 h-2 rounded-full ${s.isRunning ? 'bg-green-500 animate-pulse' : 'bg-amber-400'}`}></div>
                                    <div className="flex flex-col">
                                        <div className="font-bold text-slate-700 text-xs flex items-center gap-2">
                                            <span style={{color: c?.color}}>{c?.name}</span>
                                            <span className="text-gray-300">|</span>
                                            <span className="text-gray-500 truncate max-w-[100px]">{s.title || t('placeholder')}</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="font-mono font-bold text-slate-800 text-sm">{formatTime(dur)}</div>
                            </div>
                        )
                    })}
                </div>
             )}

             <div className="mt-8 w-full max-w-[280px]">
                 <button
                    onClick={onManualAdd}
                    className="w-full py-3 rounded-2xl border-2 border-dashed border-indigo-200 text-indigo-500 font-bold text-xs flex items-center justify-center gap-2 hover:bg-indigo-50 active:scale-95 transition-all group"
                 >
                     <div className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center group-hover:bg-indigo-200">
                         <Plus size={12} strokeWidth={3} />
                     </div>
                     <span>{t('addWhileRunning')}</span>
                 </button>
             </div>
             
             {minimalistMode && (
                 <div className="mt-6 text-[10px] text-gray-300 font-bold uppercase tracking-widest">
                    {t('stopToSave')}
                 </div>
             )}
          </div>
        )}
      </div>

      {showSaveSheet && !minimalistMode && activeSession && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in pb-safe overflow-hidden">
            <div className="bg-white w-[calc(100vw-32px)] max-w-sm rounded-3xl p-6 shadow-2xl animate-in slide-in-from-bottom-10 max-h-[90dvh] flex flex-col overflow-hidden">
               <div className="flex justify-between items-center mb-4 flex-shrink-0 border-b border-gray-50 pb-3">
                   <h3 className="text-2xl font-black text-slate-800 text-center">{t('finishSession')}</h3>
               </div>
               
               <div className="flex-1 overflow-y-auto no-scrollbar space-y-6 pb-2 overflow-x-hidden">
                      {/* Category Selection - Refactored for better text wrap, added p-1 to grid container */}
                      <div>
                         <label className="block text-xs font-bold text-gray-400 uppercase mb-3 ml-1">{t('category')}</label>
                         <div className="grid grid-cols-3 gap-2 p-1">
                            {categories.map(cat => (
                               <button
                                 key={cat.id}
                                 onClick={() => setCategory(cat.id)}
                                 className={`p-2 rounded-2xl text-[10px] font-bold transition-all shadow-sm active:scale-95 flex items-center justify-center text-center leading-tight min-h-[48px] h-auto break-words whitespace-normal ${currentCategoryId === cat.id ? 'ring-2 ring-offset-1 ring-blue-500 text-white' : 'bg-gray-50 text-gray-500 border border-gray-100'}`}
                                 style={{ backgroundColor: currentCategoryId === cat.id ? cat.color : undefined }}
                               >
                                 {cat.name}
                               </button>
                            ))}
                         </div>
                      </div>

                      {/* Sub Tags - Refactored to Flex Wrap */}
                      <div>
                          <label className="block text-xs font-bold text-gray-400 uppercase mb-2 flex items-center gap-1 ml-1">
                              <Tag size={12}/> {t('subCategory')}
                          </label>
                          <div className="flex flex-wrap gap-2 mb-4">
                                {categories.map(cat => {
                                    const isSelected = currentSubIds.includes(cat.id);
                                    return (
                                        <button 
                                            key={cat.id} 
                                            onClick={() => toggleSubCategory(cat.id)} 
                                            className={`px-3 py-2 rounded-xl text-[10px] font-bold border transition-all active:scale-95 flex items-center gap-1.5 h-auto whitespace-normal text-left max-w-full break-words leading-tight ${
                                                isSelected 
                                                ? 'bg-indigo-50 border-indigo-200 text-indigo-600 shadow-sm ring-1 ring-indigo-200' 
                                                : 'bg-white border-gray-100 text-gray-400'
                                            }`}
                                        >
                                            {isSelected && <Check size={10} className="shrink-0" />}
                                            <span>{cat.name}</span>
                                        </button>
                                    );
                                })}
                           </div>
                           
                           {currentSubIds.length > 0 && (
                               <div className="bg-gray-50/80 rounded-xl p-3 border border-gray-100 animate-in fade-in">
                                   <div className="text-[10px] font-bold text-gray-400 uppercase mb-2 tracking-wide">{t('timeAllocation')}</div>
                                   <div className="space-y-2">
                                       {currentSubIds.map(id => {
                                           const cat = categories.find(c => c.id === id);
                                           return (
                                               <div key={id} className="flex justify-between items-center bg-white p-2 rounded-lg border border-gray-100">
                                                   <span className="text-xs font-bold text-slate-600 truncate mr-2 flex-1">{cat?.name}</span>
                                                   <input 
                                                       type="number"
                                                       placeholder="min"
                                                       className="w-16 bg-gray-50 rounded-md px-2 py-1 text-xs font-mono text-right outline-none focus:ring-1 focus:ring-blue-300"
                                                       value={subAllocations[id] || ''}
                                                       onChange={(e) => handleAllocationChange(id, e.target.value)}
                                                   />
                                               </div>
                                           )
                                       })}
                                   </div>
                               </div>
                           )}
                      </div>
                      
                      {/* Energy & Purity Row */}
                      <div className="space-y-4">
                        <div>
                            <label className="text-xs font-bold text-gray-400 uppercase flex items-center gap-1 pl-1 mb-2">
                                <Battery size={12}/> {t('energy')}
                            </label>
                            <div className="flex gap-2">
                                    <button 
                                        onClick={() => setEnergy(energy === 'high' ? undefined : 'high')}
                                        className={`flex-1 py-3 rounded-xl border flex flex-col items-center gap-1 transition-all active:scale-95 ${
                                            energy === 'high' 
                                            ? 'bg-green-50 border-green-200 text-green-600 shadow-sm' 
                                            : 'bg-white border-gray-100 text-gray-400'
                                        }`}
                                    >
                                        <BatteryCharging size={16} />
                                        <span className="text-[10px] font-bold">{t('energyHigh')}</span>
                                    </button>
                                    
                                    <button 
                                        onClick={() => setEnergy(energy === 'normal' ? undefined : 'normal')}
                                        className={`flex-1 py-3 rounded-xl border flex flex-col items-center gap-1 transition-all active:scale-95 ${
                                            energy === 'normal' 
                                            ? 'bg-blue-50 border-blue-200 text-blue-600 shadow-sm' 
                                            : 'bg-white border-gray-100 text-gray-400'
                                        }`}
                                    >
                                        <Battery size={16} />
                                        <span className="text-[10px] font-bold">{t('energyNormal')}</span>
                                    </button>

                                    <button 
                                        onClick={() => setEnergy(energy === 'low' ? undefined : 'low')}
                                        className={`flex-1 py-3 rounded-xl border flex flex-col items-center gap-1 transition-all active:scale-95 ${
                                            energy === 'low' 
                                            ? 'bg-amber-50 border-amber-200 text-amber-600 shadow-sm' 
                                            : 'bg-white border-gray-100 text-gray-400'
                                        }`}
                                    >
                                        <BatteryWarning size={16} />
                                        <span className="text-[10px] font-bold">{t('energyLow')}</span>
                                    </button>
                            </div>
                        </div>

                        <div>
                            <label className="text-xs font-bold text-gray-400 uppercase flex items-center gap-1 pl-1 mb-2">
                                <Target size={12}/> {t('purity')}
                            </label>
                            <div className="flex gap-2">
                                    <button 
                                        onClick={() => setPurity(purity === 'high' ? undefined : 'high')}
                                        className={`flex-1 py-3 rounded-xl border flex flex-col items-center gap-1 transition-all active:scale-95 ${
                                            purity === 'high' 
                                            ? 'bg-purple-50 border-purple-200 text-purple-600 shadow-sm' 
                                            : 'bg-white border-gray-100 text-gray-400'
                                        }`}
                                    >
                                        <Target size={16} />
                                        <span className="text-[10px] font-bold">{t('purityHigh')}</span>
                                    </button>
                                    
                                    <button 
                                        onClick={() => setPurity(purity === 'normal' ? undefined : 'normal')}
                                        className={`flex-1 py-3 rounded-xl border flex flex-col items-center gap-1 transition-all active:scale-95 ${
                                            purity === 'normal' 
                                            ? 'bg-indigo-50 border-indigo-200 text-indigo-600 shadow-sm' 
                                            : 'bg-white border-gray-100 text-gray-400'
                                        }`}
                                    >
                                        <Circle size={16} />
                                        <span className="text-[10px] font-bold">{t('purityNormal')}</span>
                                    </button>

                                    <button 
                                        onClick={() => setPurity(purity === 'low' ? undefined : 'low')}
                                        className={`flex-1 py-3 rounded-xl border flex flex-col items-center gap-1 transition-all active:scale-95 ${
                                            purity === 'low' 
                                            ? 'bg-slate-50 border-slate-200 text-slate-500 shadow-sm' 
                                            : 'bg-white border-gray-100 text-gray-400'
                                        }`}
                                    >
                                        <Wind size={16} />
                                        <span className="text-[10px] font-bold">{t('purityLow')}</span>
                                    </button>
                            </div>
                        </div>
                      </div>

                      <div>
                         <label className="block text-xs font-bold text-gray-400 uppercase mb-2 ml-1">{t('whatDidYouDo')}</label>
                         <textarea 
                           ref={saveSheetInputRef}
                           className="w-full p-4 bg-gray-50 rounded-2xl font-bold text-sm outline-none focus:ring-2 focus:ring-blue-500 transition-all resize-none leading-snug border border-transparent focus:border-blue-100"
                           value={currentTitle}
                           onChange={(e) => setTitle(e.target.value)}
                           placeholder={t('placeholder')}
                           autoComplete="off"
                           rows={3}
                         />
                      </div>

                      {currentMarkers.length > 0 && (
                          <div className="bg-blue-50/50 border border-blue-100 p-4 rounded-2xl">
                              <label className="text-xs font-bold text-blue-400 uppercase flex items-center gap-1 mb-2">
                                  <Flag size={12} /> {t('markers')}
                              </label>
                              <div className="max-h-32 overflow-y-auto space-y-2">
                                  {currentMarkers.map((m, idx) => (
                                      <div key={idx} className="flex gap-2 text-sm text-slate-700 items-center">
                                          <span className="font-mono text-slate-500 text-[10px] bg-white px-1.5 rounded">{formatTime(m.relativeTime)}</span>
                                          <span className="font-bold truncate">{m.label || t('markerName')}</span>
                                      </div>
                                  ))}
                              </div>
                          </div>
                      )}

                      <div className="p-6 bg-slate-50 rounded-3xl flex justify-between items-center border border-gray-100 shadow-sm relative">
                         {/* Time Adjustment Inputs */}
                         <div className="flex-1 flex flex-col justify-center">
                             <div className="flex gap-3 items-center mb-2">
                                 <div>
                                     <label className="text-[9px] font-bold text-gray-400 uppercase tracking-widest block mb-1">{t('startTime')}</label>
                                     <input 
                                         type="time" 
                                         value={adjStartTime}
                                         onChange={(e) => setAdjStartTime(e.target.value)}
                                         className="bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 outline-none w-20"
                                     />
                                 </div>
                                 <div className="h-[1px] w-4 bg-gray-300 mt-4"></div>
                                 <div>
                                     <label className="text-[9px] font-bold text-gray-400 uppercase tracking-widest block mb-1">{t('endTime')}</label>
                                     <input 
                                         type="time" 
                                         value={adjEndTime}
                                         onChange={(e) => setAdjEndTime(e.target.value)}
                                         className="bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 outline-none w-20"
                                     />
                                 </div>
                             </div>
                             
                             <div className="flex items-baseline gap-1">
                                <span className="font-mono font-bold text-4xl text-slate-700 tracking-tight">{getAdjustedDurationDisplay()}</span>
                             </div>
                         </div>
                         <button onClick={() => { closeSession(activeSessionId); setContinueDirectionDraft(null); setShowSaveSheet(false); }} className="text-red-400 text-xs font-bold hover:bg-red-50 px-3 py-2 rounded-xl transition-colors absolute top-6 right-6">{t('discard')}</button>
                      </div>
               </div>

               <div className="flex-shrink-0 flex gap-4 pt-4">
                  <button 
                    onClick={() => setShowSaveSheet(false)}
                    className="flex-1 py-4 rounded-2xl bg-gray-100 font-bold text-gray-600 active:scale-95 transition-all text-sm"
                  >
                    {t('cancel')}
                  </button>
                  <button 
                    onClick={() => handleSaveFinal(false)}
                    className="flex-1 py-4 rounded-2xl bg-slate-900 text-white font-bold shadow-xl shadow-slate-200 active:scale-95 transition-all text-sm flex items-center justify-center gap-2"
                  >
                    {t('saveLog')}
                  </button>
               </div>
            </div>
        </div>
      )}
    </>
  );
};

export default TimerWidget;
