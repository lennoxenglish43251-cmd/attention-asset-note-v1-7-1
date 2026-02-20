
import React, { useState, useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Calendar, Plus } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useCategories } from '../contexts/CategoryContext';
import { getLogsByDate } from '../services/db';
import { TimeLog } from '../types';
import { getLocalDateStr, addDays, formatDateDisplay } from '../utils';
import ManualEntryModal from './ManualEntryModal';

// Scale: Higher value for better readability of text in blocks
const PX_PER_MIN = 2.0; 

interface TimelineItem {
    type: 'log' | 'gap';
    startTime: number; // minutes from midnight
    endTime: number;   // minutes from midnight
    duration: number;  // minutes
    data?: TimeLog;
}

const TimelineView: React.FC = () => {
    const { t, language, setLanguage } = useLanguage();
    const { categories } = useCategories();
    
    const [viewDate, setViewDate] = useState(getLocalDateStr());
    const isToday = viewDate === getLocalDateStr();
    
    const [logs, setLogs] = useState<TimeLog[]>([]);
    const [editingLog, setEditingLog] = useState<TimeLog | undefined>(undefined);
    const [showEdit, setShowEdit] = useState(false);
    
    // For gap filling
    const [gapFillStart, setGapFillStart] = useState<number | null>(null);
    const [gapFillDuration, setGapFillDuration] = useState<number | null>(null);

    const dateInputRef = useRef<HTMLInputElement>(null);

    const loadLogs = async () => {
        try {
            const data = await getLogsByDate(viewDate);
            setLogs(data.sort((a, b) => a.startTime - b.startTime));
        } catch (e) { console.error(e); }
    };

    useEffect(() => {
        loadLogs();
    }, [viewDate]);

    const goPrev = () => setViewDate(d => addDays(d, -1));
    const goNext = () => setViewDate(d => addDays(d, 1));

    const handleDatePick = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.value) setViewDate(e.target.value);
    };

    // --- Core Logic: Generate Continuous Stream Items ---
    const generateTimeline = (): TimelineItem[] => {
        const items: TimelineItem[] = [];
        
        // 1. Determine Start Cursor
        // Default start is 07:00 (420 mins). 
        // If we have logs earlier than that, we start earlier.
        let cursor = 420; // 07:00

        const sorted = [...logs].sort((a, b) => a.startTime - b.startTime);
        
        if (sorted.length > 0) {
            const firstLog = sorted[0];
            const d = new Date(firstLog.startTime);
            const firstLogMins = d.getHours() * 60 + d.getMinutes();
            // Crucial: If log starts before 7:00, move cursor back
            if (firstLogMins < cursor) {
                cursor = firstLogMins;
            }
        }

        sorted.forEach(log => {
            const d = new Date(log.startTime);
            const startMins = d.getHours() * 60 + d.getMinutes();
            const endMins = startMins + log.duration;

            // Only process logs that end after our cursor (sanity check)
            if (endMins <= cursor) return;

            // If log starts before current cursor (e.g. slight overlap or rounding), clamp it
            const effectiveStart = Math.max(startMins, cursor);

            // Gap before log?
            if (effectiveStart > cursor) {
                items.push({
                    type: 'gap',
                    startTime: cursor,
                    endTime: effectiveStart,
                    duration: effectiveStart - cursor
                });
            }

            // The Log itself
            items.push({
                type: 'log',
                startTime: startMins, // Keep original time for display accuracy
                endTime: endMins,
                duration: log.duration,
                data: log
            });

            cursor = Math.max(cursor, endMins);
        });

        // Final gap to EOD or Now
        const now = new Date();
        const nowMins = now.getHours() * 60 + now.getMinutes();
        const limit = isToday ? nowMins : 1440; // If today, only go to now. If past, go to 24:00

        if (cursor < limit) {
            items.push({
                type: 'gap',
                startTime: cursor,
                endTime: limit,
                duration: limit - cursor
            });
        }

        return items;
    };

    const timelineItems = generateTimeline();

    const formatTime = (mins: number) => {
        const h = Math.floor(mins / 60);
        const m = Math.floor(mins % 60);
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
    };

    const getCat = (id?: string) => categories.find(c => c.id === id);

    // Prepare initial log for manual entry modal (Gap Fill or Edit)
    const getInitialLogForModal = () => {
        if (editingLog) return editingLog;
        
        // Gap Fill Logic
        if (gapFillStart !== null && gapFillDuration !== null) {
            // Note: We use viewDate as the base date, but the time is from gapFillStart
            const [y, m, d] = viewDate.split('-').map(Number);
            const dateObj = new Date(y, m - 1, d);
            
            const hours = Math.floor(gapFillStart / 60);
            const mins = gapFillStart % 60;
            
            dateObj.setHours(hours, mins, 0, 0);
            
            return {
                id: '',
                title: '',
                categoryId: categories[0]?.id || '',
                startTime: dateObj.getTime(),
                endTime: dateObj.getTime() + gapFillDuration * 60000,
                duration: gapFillDuration,
                units: 0,
                isWaste: false,
                dateStr: viewDate
            } as TimeLog;
        }
        return undefined;
    };

    return (
        <div className="h-full flex flex-col bg-white">
             {/* Header - Adjusted padding for safe area */}
            <div className="px-5 pt-safe pt-2 pb-2 border-b border-gray-100 flex-shrink-0 bg-white z-20 shadow-sm">
                <div className="flex justify-between items-start">
                    <div className="flex items-center gap-3">
                        <button onClick={goPrev} className="w-8 h-8 flex items-center justify-center bg-gray-50 rounded-full hover:bg-gray-100 active:scale-90 transition-all text-slate-500">
                            <ChevronLeft size={20} />
                        </button>

                        <div className="relative cursor-pointer group">
                            <h1 className="text-2xl font-extrabold text-slate-800 tracking-tight group-hover:opacity-70 transition-opacity flex items-center gap-2 select-none">
                                {isToday ? t('today') : formatDateDisplay(viewDate, language)}
                                {!isToday && <Calendar size={18} className="text-blue-500 opacity-50" />}
                            </h1>
                            <input type="date" ref={dateInputRef} className="absolute inset-0 opacity-0 w-full h-full cursor-pointer" onChange={handleDatePick} value={viewDate} />
                        </div>

                        <button onClick={goNext} disabled={isToday} className={`w-8 h-8 flex items-center justify-center bg-gray-50 rounded-full transition-all text-slate-500 ${isToday ? 'opacity-30 cursor-not-allowed' : 'hover:bg-gray-100 active:scale-90'}`}>
                            <ChevronRight size={20} />
                        </button>
                    </div>
                </div>
            </div>

            {/* Timeline Stream - Reduced bottom padding */}
            <div className="flex-1 overflow-y-auto no-scrollbar relative pb-6 bg-white">
                <div className="px-4 py-6 relative min-h-full">
                    
                    {/* Continuous Vertical Axis Line */}
                    <div className="absolute left-[3.8rem] top-0 bottom-0 w-0.5 bg-gray-100 z-0"></div>

                    {timelineItems.map((item, idx) => {
                        const cat = item.type === 'log' ? getCat(item.data?.categoryId) : null;
                        
                        return (
                            <div 
                                key={idx} 
                                className="flex group relative mb-0.5" 
                                style={{ height: `${Math.max(40, item.duration * PX_PER_MIN)}px` }}
                            >
                                {/* 1. Time Column */}
                                <div className="w-12 flex-shrink-0 text-right pr-3 pt-1">
                                    <div className="text-[10px] font-mono font-bold text-slate-400 sticky top-0">
                                        {formatTime(item.startTime)}
                                    </div>
                                    {/* Duration hint for long items */}
                                    {item.duration > 30 && (
                                        <div className="text-[9px] font-bold text-gray-200 mt-1">
                                            {Math.floor(item.duration)}m
                                        </div>
                                    )}
                                </div>

                                {/* 2. Axis Node */}
                                <div className="relative flex flex-col items-center mr-3 z-10">
                                    {/* The Node Dot */}
                                    <div 
                                        className={`w-3 h-3 rounded-full border-2 ${item.type === 'log' ? 'bg-white' : 'bg-gray-100 border-gray-300'}`}
                                        style={{ borderColor: item.type === 'log' ? cat?.color : undefined }} 
                                    />
                                    {/* The Connecting Line segment for THIS block */}
                                    <div 
                                        className={`w-0.5 flex-1 ${item.type === 'log' ? '' : 'border-l-2 border-dashed border-gray-300 ml-[1px]'}`}
                                        style={{ backgroundColor: item.type === 'log' ? cat?.color : undefined }}
                                    />
                                </div>

                                {/* 3. Content Block */}
                                <div className="flex-1 min-w-0 pt-0 pb-1">
                                    {item.type === 'log' && item.data ? (
                                        <div 
                                            onClick={() => { setEditingLog(item.data); setShowEdit(true); }}
                                            className="h-full w-full bg-gray-50 rounded-xl border border-l-4 p-2 shadow-sm active:scale-[0.99] transition-all cursor-pointer flex flex-col justify-center"
                                            style={{ 
                                                borderLeftColor: cat?.color,
                                                backgroundColor: `${cat?.color}08` // Very light tint
                                            }}
                                        >
                                            <div className="flex items-center gap-2 mb-0.5">
                                                <span className="font-bold text-xs text-slate-800 truncate">{item.data.title}</span>
                                                {item.data.isWaste && <span className="text-[8px] bg-red-100 text-red-500 px-1 rounded font-bold">!</span>}
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <span 
                                                    className="text-[9px] font-bold px-1.5 rounded text-white truncate max-w-[80px]"
                                                    style={{ backgroundColor: cat?.color }}
                                                >
                                                    {cat?.name}
                                                </span>
                                                <span className="text-[9px] font-mono text-slate-400">
                                                    {item.duration.toFixed(0)}m
                                                </span>
                                            </div>
                                        </div>
                                    ) : (
                                        // GAP BLOCK - Minimalist (No Text)
                                        <div 
                                            onClick={() => { 
                                                setGapFillStart(item.startTime);
                                                setGapFillDuration(item.duration);
                                                setShowEdit(true);
                                            }}
                                            className="h-full w-full rounded-xl border-2 border-dashed border-gray-200 flex items-center justify-between px-3 cursor-pointer hover:bg-gray-50 group-hover:border-gray-300 transition-colors"
                                        >
                                            {/* Empty left side to remove text */}
                                            <span></span> 
                                            
                                            <div className="flex items-center gap-2">
                                                {/* Removed the 'Unrecorded' text, just duration badge */}
                                                <span className="text-[10px] font-mono text-gray-300 bg-gray-100 px-1.5 rounded group-hover:text-gray-500">
                                                    {item.duration.toFixed(0)}m
                                                </span>
                                                <div className="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center text-gray-400 opacity-0 group-hover:opacity-100 transition-opacity">
                                                    <Plus size={14} />
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                    
                    {/* Current Time Indicator (if Today) */}
                    {isToday && (
                        <div className="flex mt-2 opacity-50">
                            <div className="w-12 text-right pr-3 text-[10px] font-mono font-bold text-blue-500">
                                {formatTime(new Date().getHours() * 60 + new Date().getMinutes())}
                            </div>
                            <div className="relative flex flex-col items-center mr-3">
                                <div className="w-3 h-3 rounded-full bg-blue-500 animate-pulse" />
                            </div>
                            <div className="text-xs font-bold text-blue-500 pt-0.5">
                                Current
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {showEdit && (
                <ManualEntryModal 
                    onClose={() => { 
                        setShowEdit(false); 
                        setEditingLog(undefined); 
                        setGapFillStart(null);
                    }}
                    onSave={() => { 
                        setShowEdit(false); 
                        setEditingLog(undefined); 
                        setGapFillStart(null);
                        loadLogs(); 
                    }}
                    initialLog={getInitialLogForModal()}
                    selectedDate={viewDate} // Pass viewDate
                />
            )}
        </div>
    );
};

export default TimelineView;
