
import React, { useState, useEffect } from 'react';
import { Sprout, Filter, TreePine, Lock, ChevronLeft, ChevronRight, Calendar } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useCategories } from '../contexts/CategoryContext';
import { getAllLogs } from '../services/db';
import { TimeLog } from '../types';
import TimeGarden, { PlantDetailModal, PlantType } from './TimeGarden';
import { UNIT_MINUTES } from '../constants';

type GardenRange = 'month' | 'quarter' | 'halfYear' | 'year';

const GardenView: React.FC = () => {
    const { t, language } = useLanguage();
    const { categories } = useCategories(); 
    const [allLogs, setAllLogs] = useState<TimeLog[]>([]);
    const [filteredLogs, setFilteredLogs] = useState<TimeLog[]>([]);
    const [totalMins, setTotalMins] = useState(0);
    const [selectedPlant, setSelectedPlant] = useState<PlantType | null>(null);

    // Filter Controls
    const [range, setRange] = useState<GardenRange>('month');
    const [dateOffset, setDateOffset] = useState(0); 

    // Load ALL logs initially
    useEffect(() => {
        const loadData = async () => {
            try {
                const logs = await getAllLogs();
                setAllLogs(logs.filter(l => !l.deletedAt));
            } catch (e) {
                console.error("Failed to load garden data", e);
            }
        };
        loadData();
    }, []);

    // Filter Logic
    useEffect(() => {
        if (allLogs.length === 0) return;

        const now = new Date();
        const start = new Date(now);
        const end = new Date(now);
        
        start.setHours(0,0,0,0);
        end.setHours(23,59,59,999);

        if (range === 'month') {
            start.setDate(1);
            start.setMonth(now.getMonth() + dateOffset);
            end.setFullYear(start.getFullYear(), start.getMonth() + 1, 0);
        } 
        else if (range === 'quarter') {
            const currQ = Math.floor(now.getMonth() / 3);
            const targetQ = currQ + dateOffset;
            start.setDate(1);
            start.setMonth(targetQ * 3);
            end.setFullYear(start.getFullYear(), start.getMonth() + 3, 0);
        }
        else if (range === 'halfYear') {
             const currH = now.getMonth() < 6 ? 0 : 1;
             const targetH = currH + dateOffset;
             start.setDate(1);
             start.setMonth(targetH * 6);
             end.setFullYear(start.getFullYear(), start.getMonth() + 6, 0);
        }
        else if (range === 'year') {
            start.setDate(1);
            start.setMonth(0);
            start.setFullYear(now.getFullYear() + dateOffset);
            end.setFullYear(start.getFullYear(), 12, 0);
        }

        const startMs = start.getTime();
        const endMs = end.getTime();

        const inRange = allLogs.filter(l => {
             if (l.startTime < startMs || l.startTime > endMs) return false;
             const cat = categories.find(c => c.id === l.categoryId);
             const isCore = cat?.type === 'CORE';
             return isCore && !l.isWaste;
        });

        setFilteredLogs(inRange);
        const sum = inRange.reduce((acc, l) => acc + l.duration, 0);
        setTotalMins(sum);

    }, [allLogs, range, dateOffset, categories]); 

    useEffect(() => {
        setDateOffset(0);
    }, [range]);

    const getPeriodLabel = () => {
        const now = new Date();
        const d = new Date(now);
        
        if (range === 'month') {
            d.setDate(1);
            d.setMonth(now.getMonth() + dateOffset);
            return d.toLocaleDateString(language === 'zh' ? 'zh-CN' : 'en-US', { year: 'numeric', month: 'long' });
        }
        if (range === 'year') {
            d.setFullYear(now.getFullYear() + dateOffset);
            return d.getFullYear().toString();
        }
        if (range === 'quarter') {
             const currQ = Math.floor(now.getMonth() / 3) + dateOffset;
             const qIndex = ((currQ % 4) + 4) % 4; 
             const y = now.getFullYear() + Math.floor(currQ / 4);
             return `${y} Q${qIndex + 1}`;
        }
        if (range === 'halfYear') {
             const currH = (now.getMonth() < 6 ? 0 : 1) + dateOffset;
             const hIndex = ((currH % 2) + 2) % 2; 
             const y = now.getFullYear() + Math.floor(currH / 2);
             return `${y} ${hIndex === 0 ? 'H1' : 'H2'}`;
        }
        return '';
    };

    // HUD Logic
    const currentUnitProgress = totalMins % UNIT_MINUTES;
    const progressPercent = (currentUnitProgress / UNIT_MINUTES) * 100;

    return (
        <div className="h-full flex flex-col pt-safe bg-gradient-to-b from-emerald-50 via-teal-50 to-white relative overflow-hidden">
             
            {/* Header Area - Adjusted for safe area pt-safe + 2 */}
            <div className="px-5 pt-safe pt-2 pb-2 flex-shrink-0 z-20">
                <div className="flex justify-between items-center mb-3">
                    <h1 className="text-2xl font-extrabold text-emerald-900 tracking-tight flex items-center gap-2">
                        <Sprout size={24} className="text-emerald-500" />
                        {t('timeGarden')}
                    </h1>
                    <div className="inline-flex items-center gap-1.5 px-2 py-1 bg-emerald-100/50 rounded-lg border border-emerald-200/50 text-[9px] font-bold text-emerald-700">
                        <Filter size={10} />
                        <span>{t('coreFocusOnly')}</span>
                    </div>
                </div>

                {/* Combined Row: Range Selector + Date Nav */}
                <div className="flex gap-2 mb-3">
                    <div className="bg-white/60 backdrop-blur-md p-1 rounded-xl flex gap-1 flex-1 border border-emerald-100 shadow-sm overflow-hidden">
                        {(['month', 'quarter', 'year'] as const).map((r) => (
                            <button
                                key={r}
                                onClick={() => setRange(r)}
                                className={`flex-1 py-1.5 rounded-lg text-[9px] font-bold transition-all ${
                                    range === r 
                                    ? 'bg-white text-emerald-600 shadow-sm border border-emerald-100' 
                                    : 'text-emerald-800/50 hover:bg-white/50'
                                }`}
                            >
                                {t(`range_${r}`)}
                            </button>
                        ))}
                    </div>
                    <div className="flex items-center justify-between bg-white/60 backdrop-blur-md rounded-xl p-1 px-2 border border-emerald-100 shadow-sm min-w-[120px]">
                        <button onClick={() => setDateOffset(o => o - 1)} className="p-1 hover:bg-white rounded-lg text-emerald-700 transition-colors">
                            <ChevronLeft size={14} />
                        </button>
                        <span className="text-xs font-black text-emerald-900 truncate mx-1">{getPeriodLabel()}</span>
                        <button onClick={() => setDateOffset(o => o + 1)} className="p-1 hover:bg-white rounded-lg text-emerald-700 transition-colors">
                             {dateOffset < 0 ? <ChevronRight size={14} /> : <div className="w-3.5 h-3.5"/>}
                        </button>
                    </div>
                </div>

                {/* Compact Progress Bar (Mini HUD) */}
                <div className="bg-white/80 backdrop-blur-md rounded-xl p-3 shadow-sm border border-emerald-100 flex items-center gap-3">
                     <div className="w-8 h-8 bg-emerald-50 rounded-lg flex items-center justify-center text-emerald-500 border border-emerald-100 flex-shrink-0">
                          {progressPercent >= 100 ? <TreePine size={16} /> : <Lock size={14} className="opacity-40"/>}
                     </div>
                     <div className="flex-1 min-w-0">
                         <div className="flex justify-between items-center mb-1">
                             <div className="text-[9px] font-bold text-emerald-600 uppercase tracking-wide">{t('nextTree')}</div>
                             <div className="text-[9px] font-bold text-emerald-400 tabular-nums">
                                 {Math.floor(currentUnitProgress)} / 200m
                             </div>
                         </div>
                         <div className="h-2 bg-emerald-100 rounded-full overflow-hidden w-full">
                             <div 
                                className="h-full bg-gradient-to-r from-emerald-400 to-teal-500 rounded-full transition-all duration-1000 ease-out"
                                style={{ width: `${progressPercent}%` }}
                             />
                         </div>
                     </div>
                </div>
            </div>

            {/* Main Garden Area - Reduced bottom padding */}
            <div className="flex-1 overflow-y-auto no-scrollbar px-2 pb-6 relative z-10 w-full">
                <TimeGarden 
                    logs={filteredLogs} 
                    variant="full" 
                    totalMins={totalMins} 
                    label={getPeriodLabel()} 
                    onPlantClick={setSelectedPlant}
                />
            </div>

            {/* Modal */}
            {selectedPlant && (
                <PlantDetailModal 
                    plant={selectedPlant} 
                    onClose={() => setSelectedPlant(null)} 
                />
            )}
        </div>
    );
};

export default GardenView;
