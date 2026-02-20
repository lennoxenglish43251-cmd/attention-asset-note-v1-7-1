
import React, { useState, useEffect, useRef } from 'react';
import { HashRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { Clock, PieChart, Activity, AlignLeft, Sprout, Trash2, Calendar, Globe, Settings, Plus, ChevronLeft, ChevronRight, StickyNote, BarChart2, Filter, ChevronUp, ChevronDown, TrendingUp, TrendingDown, Zap, BatteryCharging, CheckSquare, Square, Minimize2, Maximize2, X, ChevronDown as ChevronDownIcon, SlidersHorizontal, BarChart, LineChart, Layers, Play } from 'lucide-react';

// Import chart components
import { DistributionChart, TrendChart, ChartDataPoint, ContributionHeatmap, EnergyBarChart } from './components/StatsCharts';

import TimerWidget from './components/TimerWidget';
import AnalysisView from './components/AnalysisView';
import ConfirmModal from './components/ConfirmModal';
import MemoWidget from './components/MemoWidget';
import TimelineView from './components/TimelineView'; 
import ManualEntryModal from './components/ManualEntryModal'; 
import GardenView from './components/GardenView'; 
import MilestoneModal from './components/MilestoneModal'; 
import ErrorBoundary from './components/ErrorBoundary';
import SettingsPage from './components/SettingsPage';

import { getLogsByDate, deleteLog, getAllLogs, getLogsByDateRange } from './services/db';
import { checkNewAchievements } from './services/achievements'; 
import { TimeLog, Achievement } from './types';
import { UNIT_MINUTES } from './constants';
import { LanguageProvider, useLanguage } from './contexts/LanguageContext';
import { TimerProvider, useTimer } from './contexts/TimerContext';
import { CategoryProvider, useCategories } from './contexts/CategoryContext';
import { SettingsProvider } from './contexts/SettingsContext';
import { AuthProvider } from './contexts/AuthContext';
import { getLocalDateStr, formatDateDisplay, formatDateWithWeekday, addDays, getDateRange } from './utils';

// --- Mini Timer Component ---
const MiniTimer: React.FC = () => {
    const { activeSession, getCurrentDuration } = useTimer();
    const { categories } = useCategories();
    const navigate = useNavigate();
    const [tick, setTick] = useState(0);
    const [isMinimized, setIsMinimized] = useState(false);

    const isRunning = activeSession?.isRunning || false;

    // Refresh every second
    useEffect(() => {
        if (!isRunning) return;
        const interval = setInterval(() => setTick(t => t+1), 1000);
        return () => clearInterval(interval);
    }, [isRunning]);

    if (!activeSession || !isRunning) return null;

    const ms = getCurrentDuration();
    const totalSeconds = Math.floor(ms / 1000);
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    const timeStr = `${h}:${m.toString().padStart(2,'0')}:${s.toString().padStart(2,'0')}`;
    
    const cat = categories.find(c => c.id === activeSession.categoryId);

    if (isMinimized) {
        return (
            <button
                onClick={() => setIsMinimized(false)}
                className="fixed bottom-24 right-4 z-50 w-14 h-14 bg-slate-900 text-white rounded-full shadow-xl shadow-slate-300 flex items-center justify-center animate-in zoom-in active:scale-90 transition-transform"
                title="Expand Timer"
            >
                <div className="absolute inset-0 rounded-full border-2 border-green-400 animate-pulse opacity-50"></div>
                <div className="flex flex-col items-center leading-none">
                    <Clock size={16} className="mb-0.5" />
                    <span className="text-[9px] font-mono font-bold">{m.toString().padStart(2,'0')}</span>
                </div>
            </button>
        );
    }

    return (
        <div 
            onClick={() => navigate('/')}
            className="bg-slate-900 text-white px-5 py-4 mx-4 rounded-2xl flex justify-between items-center shadow-xl border border-slate-700 animate-in slide-in-from-bottom-5 cursor-pointer active:scale-95 transition-all mb-4 relative group"
        >
            <div className="flex items-center gap-3">
                <div className="w-2.5 h-2.5 rounded-full animate-pulse bg-green-400 shadow-[0_0_10px_rgba(74,222,128,0.5)]" />
                <div className="flex flex-col">
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                      {cat?.name}
                    </span>
                    <span className="font-mono font-bold text-xl leading-none">{timeStr}</span>
                </div>
            </div>
            
            <button 
                onClick={(e) => {
                    e.stopPropagation();
                    setIsMinimized(true);
                }}
                className="p-2 bg-slate-800 rounded-full text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
            >
                <Minimize2 size={16} />
            </button>
        </div>
    );
};

// --- Layout Component ---
const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t } = useLanguage();
  const { activeSession } = useTimer();
  const location = useLocation();
  const navigate = useNavigate();
  const { categories } = useCategories();

  const [unlockedAchievement, setUnlockedAchievement] = useState<Achievement | null>(null);

  useEffect(() => {
      const handleCheck = async () => {
          const newUnlocked = await checkNewAchievements(categories);
          if (newUnlocked.length > 0) {
              setUnlockedAchievement(newUnlocked[0]);
          }
      };
      window.addEventListener('chronos-log-saved', handleCheck);
      return () => window.removeEventListener('chronos-log-saved', handleCheck);
  }, [categories]);

  const isRunning = activeSession?.isRunning || false;
  const showMiniTimer = isRunning && location.pathname !== '/';

  const navItems = [
    { path: '/', icon: Clock, label: 'today' },
    { path: '/timeline', icon: AlignLeft, label: 'timeline' }, 
    { path: '/garden', icon: Sprout, label: 'timeGarden' },
    { path: '/stats', icon: PieChart, label: 'stats' },
    { path: '/analysis', icon: Activity, label: 'pdca' },
  ];

  return (
    <div className="flex flex-col h-[100dvh] bg-gray-50 font-sans overflow-hidden">
        <main 
            className="flex-1 overflow-y-auto scroll-smooth no-scrollbar relative"
            style={{ paddingBottom: 'calc(3.5rem + env(safe-area-inset-bottom))' }}
        >
          {children}
        </main>
        
        <div className="absolute w-full z-40 pointer-events-none" style={{ bottom: 'calc(3.5rem + env(safe-area-inset-bottom))' }}>
           <div className="pointer-events-auto">
             {showMiniTimer && <MiniTimer />}
           </div>
        </div>

        <nav className="bg-white/90 backdrop-blur-md border-t border-gray-200 pb-safe fixed bottom-0 w-full z-50 shadow-[0_-5px_20px_rgba(0,0,0,0.02)]">
          <div className="flex justify-around items-center h-14 max-w-md mx-auto px-2">
            {navItems.map((item) => {
                const isActive = location.pathname === item.path;
                return (
                    <button 
                        key={item.path}
                        onClick={() => navigate(item.path)}
                        className={`flex flex-col items-center justify-center gap-1 w-14 h-full transition-all active:scale-90 ${isActive ? 'text-blue-600' : 'text-gray-400'}`}
                    >
                        <item.icon size={20} strokeWidth={2.5} />
                        <span className="text-[9px] font-bold truncate w-full text-center">{t(item.label)}</span>
                    </button>
                );
            })}
          </div>
        </nav>

        {unlockedAchievement && (
            <MilestoneModal 
                achievement={unlockedAchievement}
                onClose={() => setUnlockedAchievement(null)}
            />
        )}
      </div>
  );
};

// --- Main View (Dashboard Logic restored inline) ---
const MainView: React.FC = () => {
  const { t, language, setLanguage } = useLanguage();
  const { categories } = useCategories();
  const { lastTick, resumeSession } = useTimer(); 
  const navigate = useNavigate();
  
  const [viewDate, setViewDate] = useState(getLocalDateStr());
  const isToday = viewDate === getLocalDateStr();

  const [logs, setLogs] = useState<TimeLog[]>([]);
  const [showManualAdd, setShowManualAdd] = useState(false);
  const [showMemo, setShowMemo] = useState(false);
  const [editingLog, setEditingLog] = useState<TimeLog | undefined>(undefined);
  const [logToDelete, setLogToDelete] = useState<string | null>(null);
  
  // Selection Mode State
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedLogIds, setSelectedLogIds] = useState<Set<string>>(new Set());
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  
  const dateInputRef = useRef<HTMLInputElement>(null);

  const loadLogs = async () => {
     try {
       const data = await getLogsByDate(viewDate);
       setLogs(data);
     } catch(e) { console.error("Load Error", e) }
  };

  useEffect(() => {
    loadLogs();
  }, [viewDate, lastTick]);

  // Listen for external saves
  useEffect(() => {
      const handleSave = () => loadLogs();
      window.addEventListener('chronos-log-saved', handleSave);
      return () => window.removeEventListener('chronos-log-saved', handleSave);
  }, [viewDate]);

  const goPrev = () => setViewDate(d => addDays(d, -1));
  const goNext = () => setViewDate(d => addDays(d, 1));
  const handleDatePick = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.value) setViewDate(e.target.value);
  };

  const handleDelete = async () => {
    if (logToDelete) {
        await deleteLog(logToDelete);
        setLogToDelete(null);
        loadLogs();
    }
  };

  // --- Resume / Re-open Logic ---
  const handleResume = async (log: TimeLog) => {
      // 1. Resume session in Context (Pauses active, sets start time to old start time)
      resumeSession(log);
      
      // 2. Soft Delete the old log so it doesn't duplicate in the list/stats
      await deleteLog(log.id);
      
      // 3. Refresh list immediately
      loadLogs();
  };

  // --- Batch Delete Logic ---
  const handleBatchDelete = async () => {
      if (selectedLogIds.size === 0) return;
      
      const ids = Array.from(selectedLogIds);
      // Delete without confirmation as requested ("just goes to recycle bin")
      for (const id of ids) {
          await deleteLog(id as string);
      }
      
      setSelectedLogIds(new Set());
      setIsSelectionMode(false);
      loadLogs();
  };

  // --- Selection Interaction ---
  const handleLongPressStart = (id: string) => {
      if (isSelectionMode) return; // Already in selection mode
      longPressTimerRef.current = setTimeout(() => {
          setIsSelectionMode(true);
          setSelectedLogIds(new Set([id]));
          // Vibration feedback if supported
          if (navigator.vibrate) navigator.vibrate(50);
      }, 800); // 800ms long press
  };

  const handleLongPressEnd = () => {
      if (longPressTimerRef.current) {
          clearTimeout(longPressTimerRef.current);
          longPressTimerRef.current = null;
      }
  };

  const handleItemClick = (log: TimeLog) => {
      if (isSelectionMode) {
          setSelectedLogIds(prev => {
              const next = new Set(prev);
              if (next.has(log.id)) {
                  next.delete(log.id);
                  // If last item deselected, exit selection mode? Or stay? Let's stay.
              } else {
                  next.add(log.id);
              }
              return next;
          });
      } else {
          setEditingLog(log);
          setShowManualAdd(true);
      }
  };

  const toggleLanguage = () => {
      setLanguage(language === 'en' ? 'zh' : 'en');
  };

  const totalMins = logs.reduce((acc, l) => acc + (l?.duration || 0), 0);
  const totalUnits = totalMins / UNIT_MINUTES; 
  const getCat = (id: string) => categories.find(c => c.id === id);

  return (
    <div className="p-5 max-w-md mx-auto space-y-6 pt-safe pt-4 pb-4">
       {/* Header Section */}
       <div className="flex justify-between items-start pt-2">
          <div>
             <div className="flex items-center gap-3">
                <button
                    onClick={goPrev}
                    className="w-8 h-8 flex items-center justify-center bg-gray-50 rounded-full hover:bg-gray-100 active:scale-90 transition-all text-slate-500"
                >
                    <ChevronLeft size={20} />
                </button>

                <div className="relative cursor-pointer group">
                    <h1
                        className="text-2xl font-extrabold text-slate-800 tracking-tight group-hover:opacity-70 transition-opacity flex items-center gap-2 select-none"
                    >
                        {isToday ? t('today') : formatDateDisplay(viewDate, language)}
                        {!isToday && <Calendar size={18} className="text-blue-500 opacity-50" />}
                    </h1>
                    <input
                        type="date"
                        ref={dateInputRef}
                        className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                        onChange={handleDatePick}
                        value={viewDate}
                    />
                </div>

                <button
                    onClick={goNext}
                    disabled={isToday}
                    className={`w-8 h-8 flex items-center justify-center bg-gray-50 rounded-full transition-all text-slate-500 ${isToday ? 'opacity-30 cursor-not-allowed' : 'hover:bg-gray-100 active:scale-90'}`}
                >
                    <ChevronRight size={20} />
                </button>
             </div>
             <div className="flex items-center gap-2 mt-1.5 ml-1">
                 <div className="text-xs font-bold text-blue-500 uppercase tracking-widest">
                    {formatDateWithWeekday(language)}
                 </div>
                 <button onClick={toggleLanguage} className="p-1 rounded-full text-slate-300 hover:text-slate-500 active:scale-90 transition-all">
                    <Globe size={12} />
                 </button>
             </div>
          </div>
          
          <div className="flex items-center gap-3 bg-white p-2 pr-3 rounded-2xl shadow-sm border border-gray-100">
             <div className="text-right pl-2 border-r border-gray-100 pr-3">
                <div className="text-2xl font-black text-slate-800 font-mono leading-none">{totalUnits.toFixed(2)}</div>
                <div className="text-[9px] font-bold text-gray-400 uppercase leading-none mt-1">{t('units')}</div>
             </div>
             
             <button
                onClick={() => setShowMemo(true)}
                className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center hover:bg-amber-100 transition-colors active:scale-90 text-amber-500"
             >
                 <StickyNote size={20} />
             </button>

             <button 
                onClick={() => navigate('/settings')}
                className="w-10 h-10 bg-slate-50 rounded-xl flex items-center justify-center hover:bg-slate-100 transition-colors active:scale-90"
             >
                <Settings size={20} className="text-slate-600" />
             </button>
          </div>
       </div>
       
       {/* Main Timer or History View Indicator */}
       {isToday ? (
           <TimerWidget onLogSaved={loadLogs} onManualAdd={() => setShowManualAdd(true)} />
       ) : (
           <div className="bg-gradient-to-br from-indigo-50 to-blue-50 rounded-[2rem] p-6 border border-indigo-100 shadow-sm text-center py-8">
               <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm text-indigo-500">
                   <Calendar size={32} />
               </div>
               <h3 className="text-lg font-bold text-slate-700 mb-2">{t('viewingHistory')}</h3>
               <p className="text-slate-400 text-sm mb-6 font-medium">{viewDate}</p>
               
               <div className="flex gap-3 justify-center">
                   <button 
                      onClick={() => setViewDate(getLocalDateStr())}
                      className="px-6 py-3 bg-white text-slate-700 font-bold rounded-xl shadow-sm border border-gray-100 active:scale-95 transition-all text-sm"
                   >
                       {t('backToToday')}
                   </button>
                   <button 
                      onClick={() => setShowManualAdd(true)}
                      className="px-6 py-3 bg-indigo-600 text-white font-bold rounded-xl shadow-lg shadow-indigo-200 active:scale-95 transition-all text-sm flex items-center gap-2"
                   >
                       <Plus size={16} /> {t('manualAdd')}
                   </button>
               </div>
           </div>
       )}

       {/* Selection Toolbar */}
       {isSelectionMode && (
           <div className="sticky top-2 z-30 bg-slate-900 text-white p-3 rounded-2xl shadow-xl flex items-center justify-between animate-in slide-in-from-top-5">
               <div className="flex items-center gap-3 px-2">
                   <div className="bg-white/20 p-1.5 rounded-full"><CheckSquare size={16}/></div>
                   <span className="font-bold text-sm">{selectedLogIds.size} {t('selected')}</span>
               </div>
               <div className="flex gap-2">
                   <button 
                       onClick={() => { setIsSelectionMode(false); setSelectedLogIds(new Set()); }}
                       className="px-4 py-2 bg-white/10 rounded-xl text-xs font-bold hover:bg-white/20"
                   >
                       {t('cancelSelection')}
                   </button>
                   <button 
                       onClick={handleBatchDelete}
                       disabled={selectedLogIds.size === 0}
                       className="px-4 py-2 bg-red-500 text-white rounded-xl text-xs font-bold hover:bg-red-600 disabled:opacity-50"
                   >
                       {t('batchDelete')}
                   </button>
               </div>
           </div>
       )}

       {/* Log List */}
       <div className="space-y-3 pb-8">
          {logs.length === 0 && (
             <div className="flex flex-col items-center justify-center py-16 text-gray-300 font-bold text-sm bg-white rounded-[2rem] border border-dashed border-gray-200">
                <Clock size={32} className="mb-3 opacity-20" />
                {t('noRecords')}
             </div>
          )}
          
          {logs.map(log => {
             if (!log) return null;
             const cat = getCat(log.categoryId);
             const subIds = log.subCategoryIds || (log.subCategoryId ? [log.subCategoryId] : []);
             
             const startT = new Date(log.startTime);
             const endT = new Date(log.endTime);
             const timeRange = `${startT.getHours()}:${startT.getMinutes().toString().padStart(2,'0')} - ${endT.getHours()}:${endT.getMinutes().toString().padStart(2,'0')}`;
             
             const isSelected = selectedLogIds.has(log.id);

             return (
               <div 
                 key={log.id}
                 // Interaction Handlers
                 onMouseDown={() => handleLongPressStart(log.id)} 
                 onMouseUp={handleLongPressEnd}
                 onMouseLeave={handleLongPressEnd}
                 onTouchStart={() => handleLongPressStart(log.id)}
                 onTouchEnd={handleLongPressEnd}
                 onClick={() => handleItemClick(log)} 
                 
                 className={`group bg-white p-4 rounded-2xl shadow-sm border flex items-center justify-between active:scale-[0.98] transition-all cursor-pointer touch-manipulation select-none relative overflow-hidden ${isSelected ? 'border-indigo-500 ring-1 ring-indigo-500 bg-indigo-50/50' : 'border-gray-100'}`}
               >
                 {/* Selection Indicator Overlay */}
                 {isSelectionMode && (
                     <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-indigo-500 transition-transform duration-300" style={{ transform: isSelected ? 'scaleX(1)' : 'scaleX(0)' }}></div>
                 )}

                 <div className="flex items-center gap-4 overflow-hidden flex-1 min-w-0">
                    {/* Visual Checkbox in Selection Mode */}
                    {isSelectionMode && (
                        <div className={`shrink-0 transition-colors ${isSelected ? 'text-indigo-600' : 'text-gray-300'}`}>
                            {isSelected ? <CheckSquare size={20} fill="currentColor" className="text-indigo-100" /> : <Square size={20} />}
                        </div>
                    )}

                    <div className="w-14 h-14 rounded-2xl flex flex-col items-center justify-center shrink-0 font-bold text-white shadow-sm" style={{ backgroundColor: cat?.color || '#ccc' }}>
                       <span className="text-lg leading-none">{log.duration >= 60 ? (log.duration/60).toFixed(1) : log.duration.toFixed(0)}</span>
                       <span className="text-[10px] opacity-80 leading-none mt-0.5">{log.duration >= 60 ? 'h' : 'm'}</span>
                    </div>
                    <div className="min-w-0 flex-1 pr-2">
                       <div className="font-bold text-slate-800 text-sm truncate flex items-center gap-1.5 mb-1.5 min-w-0">
                           <span className="truncate">{log.title}</span>
                           {log.markers && log.markers.length > 0 && <div className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0"></div>}
                       </div>
                       <div className="flex flex-wrap items-center gap-1.5">
                           <span 
                                className="text-[10px] font-bold text-white px-2 py-1 rounded-lg shadow-sm truncate max-w-[100px]"
                                style={{ backgroundColor: cat?.color }}
                            >
                               {cat?.name}
                           </span>
                           
                           {subIds.map(subId => {
                               const subCat = getCat(subId);
                               if (!subCat) return null;
                               return (
                                   <span key={subId} className="text-[10px] font-bold bg-slate-100 text-slate-500 px-2 py-1 rounded-lg border border-slate-200 truncate max-w-[80px]">
                                       #{subCat.name}
                                   </span>
                               );
                           })}
                       </div>
                    </div>
                 </div>
                 
                 <div className="flex flex-col items-end gap-2 pl-2 shrink-0">
                    <span className="font-mono text-[10px] font-bold text-gray-300 bg-gray-50 px-1.5 py-0.5 rounded whitespace-nowrap">{timeRange}</span>
                     {!isSelectionMode && (
                         <div className="flex gap-1">
                             {/* Continue / Resume Button - Now moves item to trash and restarts */}
                             {isToday && (
                                <button
                                    onClick={(e) => { e.stopPropagation(); handleResume(log); }}
                                    className="w-8 h-8 flex items-center justify-center rounded-full text-indigo-300 hover:text-white hover:bg-indigo-500 transition-colors active:scale-90 bg-indigo-50"
                                    title="Continue task (Move old to trash)"
                                >
                                    <Play size={14} fill="currentColor" />
                                </button>
                             )}
                             <button 
                               onClick={(e) => { e.stopPropagation(); setLogToDelete(log.id); }}
                               className="w-8 h-8 flex items-center justify-center rounded-full text-gray-300 hover:text-red-500 hover:bg-red-50 transition-colors active:scale-90"
                             >
                                <Trash2 size={16} />
                             </button>
                         </div>
                     )}
                 </div>
               </div>
             )
          })}
       </div>

       {/* Modals */}
       {showManualAdd && (
         <ManualEntryModal 
           onClose={() => { setShowManualAdd(false); setEditingLog(undefined); }} 
           onSave={() => { setShowManualAdd(false); setEditingLog(undefined); loadLogs(); }} 
           initialLog={editingLog}
           selectedDate={viewDate}
         />
       )}
       
       <MemoWidget 
          isOpen={showMemo}
          onClose={() => setShowMemo(false)}
       />

       <ConfirmModal
         isOpen={!!logToDelete}
         title={t('deleteConfirm')}
         description={t('irreversible')}
         isDangerous={true}
         onClose={() => setLogToDelete(null)}
         onConfirm={handleDelete}
       />
    </div>
  );
};

// ... (Stats and App Component remain mostly unchanged, just wrapped in the file content) ...
// --- Stats Component ---
const Stats: React.FC = () => {
  const { t, language } = useLanguage();
  const { categories } = useCategories();
  
  // -- GLOBAL STATS STATE --
  const [logs, setLogs] = useState<TimeLog[]>([]);
  const [viewType, setViewType] = useState<'day' | 'week' | 'month' | 'quarter' | 'year' | 'custom'>('day');
  const [customDate, setCustomDate] = useState<string>(''); 
  const [dateOffset, setDateOffset] = useState(0);
  const [customStartDate, setCustomStartDate] = useState(getLocalDateStr());
  const [customEndDate, setCustomEndDate] = useState(getLocalDateStr());
  const [visibleCategories, setVisibleCategories] = useState<Set<string>>(new Set());
  const [showFilters, setShowFilters] = useState(false);
  const [chartType, setChartType] = useState<'pie' | 'bar'>('pie'); 

  // -- FULL HISTORY STATE (For Trend & Heatmap) --
  const [allHistoryLogs, setAllHistoryLogs] = useState<TimeLog[]>([]);
  const [heatmapData, setHeatmapData] = useState<{date: string, value: number}[]>([]);
  const [energyData, setEnergyData] = useState<{hour: number, minutes: number}[]>([]);
  const [comparisonStats, setComparisonStats] = useState<{
      currentCore: number,
      prevCore: number,
      changePercent: number
  } | null>(null);
  const [peakEnergyHour, setPeakEnergyHour] = useState<number | null>(null);

  // -- INDEPENDENT TREND CHART STATE --
  const [trendGranularity, setTrendGranularity] = useState<'day' | 'week' | 'month' | 'quarter' | 'year'>('day');
  const [trendChartData, setTrendChartData] = useState<({ date: string, units: number } & Record<string, any>)[]>([]);
  
  // -- CHART VISUALS STATE --
  const [showTrendFullscreen, setShowTrendFullscreen] = useState(false);
  const [showFullscreenFilters, setShowFullscreenFilters] = useState(false); 
  const [chartConfig, setChartConfig] = useState({ showBar: true, showLine: true });
  const [isStacked, setIsStacked] = useState(false);

  // Initialize filters
  useEffect(() => {
      if (categories.length > 0) {
          const all = new Set(categories.map(c => c.id));
          setVisibleCategories(all);
      }
      setCustomDate(getLocalDateStr());
  }, [categories]);

  // 1. Fetch Logs for SUMMARY Cards (Dependent on global viewType)
  useEffect(() => {
     const fetchData = async () => {
        try {
            let startStr = '';
            let endStr = '';

            if (viewType === 'custom') {
                startStr = customStartDate < customEndDate ? customStartDate : customEndDate;
                endStr = customStartDate < customEndDate ? customEndDate : customStartDate;
            } else {
                const range = getDateRange(viewType, viewType === 'day' ? customDate : undefined, dateOffset);
                startStr = range.startStr;
                endStr = range.endStr;
            }

            let data: TimeLog[] = [];
            if (viewType === 'day') {
                data = await getLogsByDate(startStr);
            } else {
                data = await getLogsByDateRange(startStr, endStr);
            }
            setLogs(data);

            // Calculate Comparison (Previous Period)
            if (viewType !== 'day' && viewType !== 'custom') {
                const prevRange = getDateRange(viewType, undefined, dateOffset - 1);
                const prevData = await getLogsByDateRange(prevRange.startStr, prevRange.endStr);
                
                const getCoreMins = (ls: TimeLog[]) => ls.reduce((acc, l) => {
                    const c = categories.find(cat => cat.id === l.categoryId);
                    return (c?.type === 'CORE' && !l.isWaste) ? acc + l.duration : acc;
                }, 0);

                const currentCore = getCoreMins(data);
                const prevCore = getCoreMins(prevData);
                
                let changePercent = 0;
                if (prevCore > 0) {
                    changePercent = ((currentCore - prevCore) / prevCore) * 100;
                } else if (currentCore > 0) {
                    changePercent = 100;
                }
                setComparisonStats({ currentCore, prevCore, changePercent });
            } else {
                setComparisonStats(null);
            }

        } catch (e) { console.error(e) }
     };
     fetchData();
  }, [viewType, customDate, customStartDate, customEndDate, categories, dateOffset]); 

  // 2. Fetch Full History (For Heatmap, Energy, and now TREND)
  useEffect(() => {
      const fetchFullHistory = async () => {
          try {
              const allLogs = await getAllLogs();
              const validLogs = allLogs.filter(l => !l.deletedAt);
              setAllHistoryLogs(validLogs);

              // 1. Heatmap Data (Core Time only)
              const heatMap: Record<string, number> = {};
              validLogs.forEach(l => {
                  const c = categories.find(cat => cat.id === l.categoryId);
                  if (c?.type === 'CORE' && !l.isWaste) {
                      heatMap[l.dateStr] = (heatMap[l.dateStr] || 0) + l.duration;
                  }
              });
              const heatData = Object.entries(heatMap).map(([date, value]) => ({ date, value }));
              setHeatmapData(heatData);

              // 2. Energy Analysis
              const energyBuckets: Record<number, number> = {}; 
              for(let i=0; i<24; i++) energyBuckets[i] = 0;

              validLogs.forEach(l => {
                  if (l.energyLevel === 'high') {
                      const hour = new Date(l.startTime).getHours();
                      energyBuckets[hour] += l.duration;
                  }
              });
              
              const eData = Object.entries(energyBuckets).map(([h, m]) => ({
                  hour: parseInt(h),
                  minutes: m
              }));
              setEnergyData(eData);

              let maxMins = 0;
              let bestHour = -1;
              eData.forEach(d => {
                  if (d.minutes > maxMins) {
                      maxMins = d.minutes;
                      bestHour = d.hour;
                  }
              });
              setPeakEnergyHour(bestHour);

          } catch (e) { console.error(e) }
      };
      fetchFullHistory();
  }, [categories]); 

  // 3. Compute Independent Trend Data
  useEffect(() => {
      if (allHistoryLogs.length === 0) {
          setTrendChartData([]);
          return;
      }

      const logsForTrend = allHistoryLogs.filter(l => visibleCategories.has(l.categoryId));
      const groupedMap = new Map<string, TimeLog[]>();
      
      logsForTrend.forEach(l => {
          let key = l.dateStr; 
          const d = new Date(l.dateStr);

          if (trendGranularity === 'week') {
              const day = d.getDay();
              const diff = d.getDate() - day + (day === 0 ? -6 : 1); 
              const monday = new Date(d.setDate(diff));
              key = getLocalDateStr(monday);
          } else if (trendGranularity === 'month') {
              key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
          } else if (trendGranularity === 'quarter') {
              const q = Math.floor(d.getMonth() / 3) + 1;
              key = `${d.getFullYear()}-Q${q}`;
          } else if (trendGranularity === 'year') {
              key = `${d.getFullYear()}`;
          }

          if (!groupedMap.has(key)) {
              groupedMap.set(key, []);
          }
          groupedMap.get(key)!.push(l);
      });

      const sortedKeys = Array.from(groupedMap.keys()).sort();
      
      if (sortedKeys.length === 0) {
          setTrendChartData([]);
          return;
      }

      const startDateStr = sortedKeys[0];
      const todayStr = getLocalDateStr();
      const lastLogStr = sortedKeys[sortedKeys.length - 1];
      const endDateStr = todayStr > lastLogStr ? todayStr : lastLogStr;

      const finalTrend: ({ date: string, units: number } & Record<string, any>)[] = [];

      const incrementDate = (d: Date, g: string) => {
          const next = new Date(d);
          if (g === 'day') next.setDate(d.getDate() + 1);
          else if (g === 'week') next.setDate(d.getDate() + 7);
          else if (g === 'month') next.setMonth(d.getMonth() + 1);
          else if (g === 'quarter') next.setMonth(d.getMonth() + 3);
          else if (g === 'year') next.setFullYear(d.getFullYear() + 1);
          return next;
      };

      const getKey = (d: Date, g: string) => {
          if (g === 'day') return getLocalDateStr(d);
          if (g === 'week') {
              const day = d.getDay();
              const diff = d.getDate() - day + (day === 0 ? -6 : 1); 
              const monday = new Date(new Date(d).setDate(diff));
              return getLocalDateStr(monday);
          }
          if (g === 'month') return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
          if (g === 'quarter') {
              const q = Math.floor(d.getMonth() / 3) + 1;
              return `${d.getFullYear()}-Q${q}`;
          }
          if (g === 'year') return `${d.getFullYear()}`;
          return '';
      };

      let current = new Date(startDateStr);
      if (trendGranularity === 'month') current = new Date(startDateStr + '-01');
      
      const end = new Date(endDateStr);
      let loops = 0;
      
      while (current <= end || (trendGranularity === 'day' && getLocalDateStr(current) <= endDateStr)) {
          if (loops > 1000) break;
          
          const key = getKey(current, trendGranularity);
          const logsInPeriod = groupedMap.get(key) || [];
          
          const totalUnits = logsInPeriod.reduce((acc, l) => acc + l.units, 0);
          
          const breakdown: Record<string, number> = {};
          categories.forEach(c => {
              if (visibleCategories.has(c.id)) {
                  breakdown[c.id] = 0;
              }
          });

          logsInPeriod.forEach(l => {
              if (visibleCategories.has(l.categoryId)) {
                  breakdown[l.categoryId] = (breakdown[l.categoryId] || 0) + l.units;
              }
          });

          let label = key;
          if (trendGranularity === 'day' || trendGranularity === 'week') {
              label = formatDateDisplay(key, language);
          }

          finalTrend.push({ 
              date: label, 
              units: Number(totalUnits.toFixed(2)),
              ...breakdown 
          });
          
          current = incrementDate(current, trendGranularity);
          loops++;
      }

      setTrendChartData(finalTrend);

  }, [allHistoryLogs, visibleCategories, trendGranularity, language, categories]);


  // -- Render Logic for Summary Stats --
  const filteredLogs = logs.filter(log => log && visibleCategories.has(log.categoryId));
  const totalMins = filteredLogs.reduce((acc, l) => acc + (l?.duration || 0), 0);
  const totalUnits = totalMins / UNIT_MINUTES;

  // Process data for Summary Distribution Pie Chart
  const pieDataMap: Record<string, number> = {};
  filteredLogs.forEach(l => {
      if (!l) return;
      pieDataMap[l.categoryId] = (pieDataMap[l.categoryId] || 0) + l.duration;
  });
  const pieData: ChartDataPoint[] = Object.entries(pieDataMap).map(([id, val]) => {
      const cat = categories.find(c => c.id === id);
      return {
          name: cat?.name || id,
          value: val,
          color: cat?.color || '#ccc'
      };
  });

  const toggleCategory = (id: string) => {
      setVisibleCategories(prev => {
          const next = new Set(prev);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
      });
  };

  const getRangeLabel = () => {
      if (viewType === 'custom') return '';
      const range = getDateRange(viewType, viewType === 'day' ? customDate : undefined, dateOffset);
      const start = new Date(range.startStr);
      
      if (viewType === 'week') {
          return `${formatDateDisplay(range.startStr, language)} - ${formatDateDisplay(range.endStr, language)}`;
      }
      if (viewType === 'month') {
          return start.toLocaleDateString(language === 'zh' ? 'zh-CN' : 'en-US', { year: 'numeric', month: 'long' });
      }
      if (viewType === 'quarter') {
          const m = start.getMonth();
          const q = Math.floor(m/3) + 1;
          return `${start.getFullYear()} Q${q}`;
      }
      if (viewType === 'year') {
          return start.getFullYear().toString();
      }
      return '';
  };

  return (
    <div className="p-6 max-w-md mx-auto pb-6 space-y-8 pt-safe pt-4">
       <h1 className="text-3xl font-extrabold text-slate-800">{t('stats')}</h1>

       {/* --- Period Selector --- */}
       <div className="flex bg-gray-100 p-1.5 rounded-2xl overflow-x-auto no-scrollbar snap-x snap-mandatory">
          {(['day', 'week', 'month', 'quarter', 'year', 'custom'] as const).map(vt => (
             <button
                key={vt}
                onClick={() => { 
                    setViewType(vt); 
                    if(vt !== 'day') setCustomDate(''); 
                    setDateOffset(0); 
                }}
                className={`flex-1 min-w-[15%] py-2.5 px-3 rounded-xl text-xs font-bold capitalize transition-all whitespace-nowrap snap-center active:scale-95 ${viewType === vt ? 'bg-white shadow-sm text-blue-600' : 'text-gray-400'}`}
             >
                {t(vt === 'custom' ? 'range_custom' : vt)}
             </button>
          ))}
       </div>

       {/* --- Date/Range Navigation --- */}
       {viewType === 'day' && (
           <div className="bg-white p-4 rounded-2xl border border-gray-100 flex items-center justify-between shadow-sm active:scale-[0.99] transition-transform">
               <span className="text-xs font-bold text-gray-500 uppercase tracking-wide">{t('lookupDate')}</span>
               <input 
                   type="date" 
                   value={customDate}
                   onChange={(e) => setCustomDate(e.target.value)}
                   className="bg-gray-50 rounded-lg px-3 py-1.5 text-sm font-bold text-slate-700 outline-none border border-transparent focus:border-blue-200"
               />
           </div>
       )}

       {['week', 'month', 'quarter', 'year'].includes(viewType) && (
           <div className="bg-white p-3 rounded-2xl border border-gray-100 flex items-center justify-between shadow-sm">
               <button 
                   onClick={() => setDateOffset(prev => prev - 1)}
                   className="w-8 h-8 flex items-center justify-center bg-gray-50 rounded-xl hover:bg-gray-100 active:scale-90 transition-all text-slate-500"
               >
                   <ChevronLeft size={18} />
               </button>
               <div className="text-sm font-black text-slate-700 tracking-tight">{getRangeLabel()}</div>
               <button 
                   onClick={() => setDateOffset(prev => prev + 1)}
                   className="w-8 h-8 flex items-center justify-center bg-gray-50 rounded-xl hover:bg-gray-100 active:scale-90 transition-all text-slate-500"
               >
                   <ChevronRight size={18} />
               </button>
           </div>
       )}

       {viewType === 'custom' && (
           <div className="flex gap-2 animate-in slide-in-from-top-2">
               <div className="flex-1 bg-white p-3 rounded-2xl border border-gray-100">
                    <label className="text-[9px] font-bold text-gray-400 uppercase block mb-1">{t('startDate')}</label>
                    <input type="date" value={customStartDate} onChange={e => setCustomStartDate(e.target.value)} className="bg-gray-50 rounded-lg px-2 py-1.5 text-xs font-bold text-slate-700 outline-none w-full" />
               </div>
               <div className="flex-1 bg-white p-3 rounded-2xl border border-gray-100">
                    <label className="text-[9px] font-bold text-gray-400 uppercase block mb-1">{t('endDate')}</label>
                    <input type="date" value={customEndDate} onChange={e => setCustomEndDate(e.target.value)} className="bg-gray-50 rounded-lg px-2 py-1.5 text-xs font-bold text-slate-700 outline-none w-full" />
               </div>
           </div>
       )}

       {/* --- Insight Cards --- */}
       <div className="grid grid-cols-2 gap-4">
           {comparisonStats && (
               <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm flex flex-col justify-between">
                   <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wide mb-1">{t('vsLastPeriod')}</div>
                   <div className="flex items-end gap-2">
                       <div className={`text-2xl font-black ${comparisonStats.changePercent >= 0 ? 'text-green-500' : 'text-amber-500'}`}>
                           {comparisonStats.changePercent >= 0 ? '+' : ''}{comparisonStats.changePercent.toFixed(0)}%
                       </div>
                       <div className="mb-1">
                           {comparisonStats.changePercent >= 0 ? <TrendingUp size={16} className="text-green-500" /> : <TrendingDown size={16} className="text-amber-500" />}
                       </div>
                   </div>
                   <div className="text-[9px] text-gray-400 mt-1">Core Time Trend</div>
               </div>
           )}
           {peakEnergyHour !== null && peakEnergyHour >= 0 && (
               <div className="bg-gradient-to-br from-amber-50 to-orange-50 p-5 rounded-3xl border border-orange-100 shadow-sm flex flex-col justify-between">
                    <div className="text-[10px] font-bold text-orange-400 uppercase tracking-wide mb-1 flex items-center gap-1">
                        <Zap size={10} fill="currentColor"/> {t('peakEnergyHour')}
                    </div>
                    <div className="text-2xl font-black text-orange-600">
                        {peakEnergyHour}:00 <span className="text-xs font-bold opacity-60">- {peakEnergyHour+1}:00</span>
                    </div>
                    <div className="text-[9px] text-orange-400/70 mt-1 leading-tight">{t('peakEnergyDesc')}</div>
               </div>
           )}
       </div>

       {/* --- Filters --- */}
       <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
           <button 
               onClick={() => setShowFilters(!showFilters)}
               className="w-full p-5 flex justify-between items-center bg-white active:bg-gray-50 transition-colors"
           >
               <h3 className="text-xs font-bold text-gray-500 uppercase flex items-center gap-2">
                  <Filter size={14}/> {t('customFilter')}
               </h3>
               {showFilters ? <ChevronUp size={18} className="text-gray-400" /> : <ChevronDown size={18} className="text-gray-400" />}
           </button>
           
           {showFilters && (
               <div className="p-5 pt-0 flex flex-wrap gap-2 animate-in slide-in-from-top-2">
                   {categories.map(cat => {
                       const isActive = visibleCategories.has(cat.id);
                       return (
                           <button
                               key={cat.id}
                               onClick={() => toggleCategory(cat.id)}
                               className={`px-3 py-2 rounded-xl text-[10px] font-bold border transition-all active:scale-95 ${isActive ? 'bg-indigo-50 border-indigo-200 text-indigo-600 shadow-sm' : 'bg-white border-gray-100 text-gray-400 opacity-60'}`}
                           >
                               {cat.name}
                           </button>
                       );
                   })}
               </div>
           )}
       </div>
       
       {filteredLogs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 bg-white rounded-3xl border border-dashed border-gray-200 text-gray-400 font-medium text-sm">
             <BarChart2 size={32} className="mb-2 opacity-20" />
             {t('notEnoughData')}
          </div>
       ) : (
          <>
            <div className="grid grid-cols-2 gap-4">
                <div className="bg-gradient-to-br from-blue-500 to-indigo-600 p-6 rounded-3xl text-white shadow-xl shadow-blue-200">
                    <div className="text-blue-100 text-[10px] font-bold uppercase mb-2 tracking-wide opacity-80">{t('totalDuration')}</div>
                    <div className="text-4xl font-black tracking-tight">{(totalMins / 60).toFixed(1)}<span className="text-lg opacity-60 font-medium ml-1">h</span></div>
                </div>
                <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm">
                    <div className="text-gray-400 text-[10px] font-bold uppercase mb-2 tracking-wide">{t('units')}</div>
                    <div className="text-4xl font-black text-slate-800 tracking-tight">{totalUnits.toFixed(2)}</div>
                </div>
            </div>

            {/* --- Summary Distribution --- */}
            <div className="flex bg-gray-100 p-1.5 rounded-2xl mx-auto w-fit">
                <button
                    onClick={() => setChartType('pie')}
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all active:scale-95 ${chartType === 'pie' ? 'bg-white shadow text-blue-600' : 'text-gray-400'}`}
                >
                    <PieChart size={16} /> {t('distribution')}
                </button>
            </div>

            {chartType === 'pie' && (
                <div className="bg-white p-4 rounded-[2rem] border border-gray-100 shadow-sm">
                    <div className="w-full mt-4">
                       <DistributionChart data={pieData} centerLabel={t('hours')} />
                    </div>
                </div>
            )}
            
            {/* --- TREND CHART --- */}
            <div className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wide flex items-center gap-2">
                        <BarChart2 size={14} /> {t('trend')}
                    </h3>
                    
                    <div className="flex bg-gray-100 p-1 rounded-lg overflow-x-auto no-scrollbar max-w-[150px]">
                        {(['day', 'week', 'month', 'quarter', 'year'] as const).map(g => (
                            <button
                                key={g}
                                onClick={() => setTrendGranularity(g)}
                                className={`px-2 py-1 rounded-md text-[10px] font-bold transition-all flex-shrink-0 ${trendGranularity === g ? 'bg-white shadow-sm text-indigo-600' : 'text-gray-400'}`}
                            >
                                {t(g)}
                            </button>
                        ))}
                    </div>
                </div>
                <div className="w-full mt-2 h-64">
                   <TrendChart 
                       data={trendChartData} 
                       granularity={trendGranularity} 
                       onExpand={() => setShowTrendFullscreen(true)}
                       isStacked={isStacked}
                       categories={categories}
                   />
                </div>
            </div>

            {/* --- NEW: LANDSCAPE FULLSCREEN MODE (Chart) --- */}
            {showTrendFullscreen && (
                <div 
                    className="fixed inset-0 z-[100] bg-white flex items-center justify-center overflow-hidden outline-none ring-0" 
                    tabIndex={-1}
                    style={{ WebkitTapHighlightColor: 'transparent' }}
                >
                    <div 
                        className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[100dvh] h-[100vw] rotate-90 origin-center bg-gray-50 flex flex-col p-4 outline-none"
                        style={{ WebkitTapHighlightColor: 'transparent' }}
                    >
                        {/* Compact Header Row */}
                        <div className="flex justify-between items-center mb-2 shrink-0 bg-white p-2 px-4 rounded-2xl shadow-sm border border-gray-100 h-14 outline-none relative z-50">
                            <h2 className="text-lg font-black text-slate-800 flex items-center gap-2 mr-4">
                                <BarChart2 size={20} className="text-indigo-500"/>
                                <span className="hidden sm:inline">{t('trend')}</span>
                            </h2>

                            {/* Granularity */}
                            <div className="flex bg-gray-100 p-1 rounded-xl">
                                {(['day', 'week', 'month', 'quarter', 'year'] as const).map(g => (
                                    <button
                                        key={g}
                                        onClick={() => setTrendGranularity(g)}
                                        className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all ${trendGranularity === g ? 'bg-white shadow-sm text-indigo-600' : 'text-gray-400'}`}
                                    >
                                        {t(g)}
                                    </button>
                                ))}
                            </div>

                            {/* Controls */}
                            <div className="flex items-center gap-3 ml-4">
                                <button
                                    onClick={() => setShowFullscreenFilters(!showFullscreenFilters)}
                                    className={`p-2 rounded-xl transition-all border border-gray-100 ${showFullscreenFilters ? 'bg-indigo-50 text-indigo-600' : 'bg-gray-50 text-gray-400'}`}
                                >
                                    <Filter size={18} />
                                </button>

                                <div className="flex items-center gap-2 bg-gray-50 px-2 py-1.5 rounded-xl border border-gray-100">
                                    <button 
                                        onClick={() => setIsStacked(!isStacked)}
                                        className={`p-1 rounded-lg transition-all ${isStacked ? 'bg-indigo-100 text-indigo-600' : 'text-gray-300'}`}
                                        title="Toggle Stacked View"
                                    >
                                        <Layers size={16} />
                                    </button>
                                    <div className="w-[1px] h-4 bg-gray-200"></div>
                                    <button 
                                        onClick={() => setChartConfig(p => ({...p, showBar: !p.showBar}))}
                                        className={`p-1 rounded-lg transition-all ${chartConfig.showBar ? 'bg-blue-100 text-blue-600' : 'text-gray-300'}`}
                                    >
                                        <BarChart size={16} />
                                    </button>
                                    <button 
                                        onClick={() => setChartConfig(p => ({...p, showLine: !p.showLine}))}
                                        className={`p-1 rounded-lg transition-all ${chartConfig.showLine ? 'bg-indigo-100 text-indigo-600' : 'text-gray-300'}`}
                                    >
                                        <LineChart size={16} />
                                    </button>
                                </div>

                                <button 
                                    onClick={() => setShowTrendFullscreen(false)}
                                    className="p-2 bg-red-50 text-red-500 hover:bg-red-100 rounded-full active:scale-90 transition-all outline-none"
                                >
                                    <Minimize2 size={18} />
                                </button>
                            </div>
                        </div>

                        {/* Collapsible Filter Panel */}
                        {showFullscreenFilters && (
                            <div className="absolute top-16 right-4 left-4 z-40 bg-white/95 backdrop-blur-md rounded-2xl shadow-xl border border-gray-200 p-4 animate-in slide-in-from-top-5">
                                <div className="flex flex-wrap gap-2 justify-center">
                                    {categories.map(cat => {
                                        const isActive = visibleCategories.has(cat.id);
                                        return (
                                            <button
                                                key={cat.id}
                                                onClick={() => toggleCategory(cat.id)}
                                                className={`px-3 py-2 rounded-xl text-[10px] font-bold border transition-all active:scale-95 ${isActive ? 'bg-indigo-50 border-indigo-200 text-indigo-600 shadow-sm' : 'bg-white border-gray-100 text-gray-400 opacity-60'}`}
                                            >
                                                {cat.name}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Chart Area */}
                        <div className="flex-1 bg-white p-2 rounded-2xl border border-gray-100 shadow-sm relative overflow-hidden outline-none">
                            <TrendChart 
                                data={trendChartData} 
                                granularity={trendGranularity}
                                showBar={chartConfig.showBar}
                                showLine={chartConfig.showLine}
                                isStacked={isStacked}
                                categories={categories}
                                isFullscreen={true}
                            />
                        </div>
                    </div>
                </div>
            )}

            {/* --- Heatmap & Energy --- */}
            <div className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm">
                <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-4 flex items-center gap-2">
                    <Activity size={14} /> {t('heatmap')}
                </h3>
                <ContributionHeatmap data={heatmapData} color="#4ade80" />
                <p className="text-[10px] text-gray-400 mt-3 text-center leading-relaxed">
                    {t('heatmapDesc')}
                </p>
            </div>

            <div className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm">
                <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-4 flex items-center gap-2">
                    <BatteryCharging size={14} /> {t('energyAnalysis')} (High Energy)
                </h3>
                <div className="w-full h-40">
                    <EnergyBarChart data={energyData} />
                </div>
            </div>

          </>
       )}
    </div>
  );
};

// --- App Component ---
const App: React.FC = () => {
  return (
    <HashRouter>
      <LanguageProvider>
        <SettingsProvider>
          <AuthProvider>
            <CategoryProvider>
              <TimerProvider>
                <Layout>
                  <Routes>
                    <Route path="/" element={<MainView />} />
                    <Route path="/timeline" element={<ErrorBoundary><TimelineView /></ErrorBoundary>} />
                    <Route path="/garden" element={<ErrorBoundary><GardenView /></ErrorBoundary>} />
                    <Route path="/stats" element={<ErrorBoundary><Stats /></ErrorBoundary>} />
                    <Route path="/analysis" element={<ErrorBoundary><AnalysisView /></ErrorBoundary>} />
                    <Route path="/settings" element={<SettingsPage />} />
                  </Routes>
                </Layout>
              </TimerProvider>
            </CategoryProvider>
          </AuthProvider>
        </SettingsProvider>
      </LanguageProvider>
    </HashRouter>
  );
};

export default App;
