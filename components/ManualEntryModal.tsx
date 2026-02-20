
import React, { useState, useEffect } from 'react';
import { X, Tag, Check, Battery, BatteryCharging, BatteryWarning, Flag, Trash2, Target, Circle, Wind } from 'lucide-react';
import { TimeLog, TimeMarker, EnergyLevel, FocusPurity } from '../types';
import { UNIT_MINUTES } from '../constants';
import { saveLog } from '../services/db';
import { useLanguage } from '../contexts/LanguageContext';
import { useCategories } from '../contexts/CategoryContext';
import { getLocalDateStr, generateUUID } from '../utils';

interface ManualEntryModalProps {
  onClose: () => void;
  onSave: () => void;
  initialLog?: TimeLog;
  selectedDate?: string; // New prop: YYYY-MM-DD
}

const ManualEntryModal: React.FC<ManualEntryModalProps> = ({ onClose, onSave, initialLog, selectedDate }) => {
  const { t } = useLanguage();
  const { categories } = useCategories();
  
  const [title, setTitle] = useState(initialLog?.title || '');
  const [categoryId, setCategoryId] = useState(initialLog?.categoryId || categories[0].id);
  const [subCategoryIds, setSubCategoryIds] = useState<string[]>(
      initialLog?.subCategoryIds || (initialLog?.subCategoryId ? [initialLog.subCategoryId] : [])
  );
  
  const [duration, setDuration] = useState(initialLog?.duration.toString() || '30');
  const [startTimeStr, setStartTimeStr] = useState('');
  const [endTimeStr, setEndTimeStr] = useState('');
  
  const [localMarkers, setLocalMarkers] = useState<TimeMarker[]>(initialLog?.markers || []);
  const [energy, setEnergy] = useState<EnergyLevel | undefined>(initialLog?.energyLevel);
  const [purity, setPurity] = useState<FocusPurity | undefined>(initialLog?.purity);
  const [subAllocations, setSubAllocations] = useState<Record<string, string>>({});

  useEffect(() => {
    // Determine base date: Log's date -> Selected View Date -> Today
    let d: Date;
    if (initialLog) {
        d = new Date(initialLog.startTime);
    } else if (selectedDate) {
        // Construct local date at 00:00 to avoid timezone shifts
        const [y, m, day] = selectedDate.split('-').map(Number);
        d = new Date(y, m - 1, day);
        // Default to current wall-clock time but on the selected date
        const now = new Date();
        d.setHours(now.getHours(), now.getMinutes(), 0, 0);
    } else {
        d = new Date();
    }
    
    // If we are editing, seconds might be non-zero, reset for cleaner UI inputs
    if (initialLog) {
        d.setSeconds(0, 0);
    }

    const h = d.getHours().toString().padStart(2, '0');
    const m = d.getMinutes().toString().padStart(2, '0');
    setStartTimeStr(`${h}:${m}`);

    const dur = parseInt(initialLog?.duration.toString() || '30', 10);
    const end = new Date(d.getTime() + dur * 60000);
    const eh = end.getHours().toString().padStart(2, '0');
    const em = end.getMinutes().toString().padStart(2, '0');
    setEndTimeStr(`${eh}:${em}`);

    if (initialLog?.subCategoryDurations) {
        const strMap: Record<string, string> = {};
        Object.entries(initialLog.subCategoryDurations).forEach(([k,v]) => {
            strMap[k] = v.toString();
        });
        setSubAllocations(strMap);
    }
  }, [initialLog, selectedDate]);

  const handleStartTimeChange = (newVal: string) => {
      setStartTimeStr(newVal);
      if (!newVal || !endTimeStr) return;

      const [sh, sm] = newVal.split(':').map(Number);
      const [eh, em] = endTimeStr.split(':').map(Number);
      
      const start = new Date();
      start.setHours(sh, sm, 0, 0);
      
      let end = new Date();
      end.setHours(eh, em, 0, 0);
      
      // Calculate difference
      let diffMs = end.getTime() - start.getTime();
      
      // If End is earlier than Start (e.g. crossing midnight, or user moved Start past End),
      // we assume the End Time belongs to the next day to keep it "fixed" in clock time but valid in duration.
      if (diffMs < 0) {
          diffMs += 24 * 60 * 60 * 1000;
      }

      const diffMins = Math.round(diffMs / 60000);
      setDuration(diffMins.toString());
  };

  const handleDurationChange = (newVal: string) => {
      setDuration(newVal);
      if (!startTimeStr || !newVal) return;
      
      const [h, m] = startTimeStr.split(':').map(Number);
      const start = new Date();
      start.setHours(h, m, 0, 0);

      const end = new Date(start.getTime() + parseFloat(newVal) * 60000);
      const eh = end.getHours().toString().padStart(2, '0');
      const em = end.getMinutes().toString().padStart(2, '0');
      setEndTimeStr(`${eh}:${em}`);
  };

  const handleEndTimeChange = (newVal: string) => {
      setEndTimeStr(newVal);
      if (!startTimeStr || !newVal) return;

      const [sh, sm] = startTimeStr.split(':').map(Number);
      const [eh, em] = newVal.split(':').map(Number);
      
      const start = new Date();
      start.setHours(sh, sm, 0, 0);
      
      let end = new Date();
      end.setHours(eh, em, 0, 0);
      
      if (end.getTime() < start.getTime()) {
          end = new Date(end.getTime() + 24 * 60 * 60 * 1000);
      }

      const diffMins = Math.round((end.getTime() - start.getTime()) / 60000);
      if (diffMins >= 0) {
          setDuration(diffMins.toString());
      }
  };

  const toggleSubId = (id: string) => {
      setSubCategoryIds(prev => {
          if (prev.includes(id)) return prev.filter(x => x !== id);
          return [...prev, id];
      });
  };

  const handleAllocationChange = (id: string, val: string) => {
      setSubAllocations(prev => ({ ...prev, [id]: val }));
  };

  const updateMarkerLabel = (index: number, label: string) => {
      const copy = [...localMarkers];
      if (copy[index]) {
          copy[index].label = label;
          setLocalMarkers(copy);
      }
  };

  const deleteMarker = (index: number) => {
      setLocalMarkers(prev => prev.filter((_, i) => i !== index));
  };

  const formatRelativeTime = (ms: number) => {
    const totalSeconds = Math.floor(ms / 1000);
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleSave = async () => {
    if (!duration || isNaN(Number(duration))) return;
    
    const numDuration = parseFloat(duration);
    const isWaste = categories.find(c => c.id === categoryId)?.type === 'WASTE';

    const [h, m] = startTimeStr.split(':').map(Number);
    
    let targetDate: Date;

    if (initialLog) {
        targetDate = new Date(initialLog.startTime);
    } else if (selectedDate) {
        // Fix for "History Add": Use selected date as base
        const [y, mIdx, d] = selectedDate.split('-').map(Number);
        targetDate = new Date(y, mIdx - 1, d); 
    } else {
        targetDate = new Date();
    }

    targetDate.setHours(h, m, 0, 0);

    const startTime = targetDate.getTime();
    const endTime = startTime + numDuration * 60 * 1000;
    
    const cat = categories.find(c => c.id === categoryId);

    const finalAllocations: Record<string, number> = {};
    Object.entries(subAllocations).forEach(([k, v]) => {
        const num = parseFloat(v as string);
        if (!isNaN(num) && num > 0) {
            finalAllocations[k] = num;
        }
    });
    
    const log: TimeLog = {
      id: initialLog?.id || generateUUID(),
      title: title || cat?.name || 'Unknown',
      categoryId,
      subCategoryIds,
      subCategoryDurations: finalAllocations,
      startTime: startTime,
      endTime: endTime,
      duration: numDuration,
      units: numDuration / UNIT_MINUTES,
      isWaste: !!isWaste,
      dateStr: getLocalDateStr(targetDate), // Use the calculated target date
      markers: localMarkers,
      energyLevel: energy,
      purity: purity,
      updatedAt: Date.now()
    };

    await saveLog(log);
    window.dispatchEvent(new Event('chronos-log-saved'));
    onSave();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in pb-safe overflow-hidden">
       {/* Max Width clamped to viewport width minus padding to prevent edge-touching on small screens */}
       <div className="bg-white w-[calc(100vw-32px)] max-w-sm rounded-3xl p-6 shadow-2xl animate-in slide-in-from-bottom-10 max-h-[90dvh] flex flex-col overflow-hidden">
          <div className="flex justify-between items-center mb-4 flex-shrink-0 border-b border-gray-50 pb-3">
             <h2 className="text-lg font-bold text-slate-800">{initialLog ? t('editLog') : t('manualAdd')}</h2>
             <button onClick={onClose} className="p-2 bg-gray-100 rounded-full hover:bg-gray-200 active:scale-90 transition-all"><X size={18}/></button>
          </div>

          <div className="flex-1 overflow-y-auto no-scrollbar space-y-6 pb-2 overflow-x-hidden">
             {selectedDate && !initialLog && (
                 <div className="bg-blue-50 text-blue-600 px-3 py-2 rounded-xl text-xs font-bold text-center border border-blue-100">
                     {t('addingFor')}{selectedDate}
                 </div>
             )}

             {/* Category Grid */}
             <div>
               <label className="block text-xs font-bold text-gray-400 uppercase mb-3 ml-1">{t('category')}</label>
               <div className="grid grid-cols-3 gap-2 p-1">
                  {categories.map(cat => (
                    <button
                      key={cat.id}
                      onClick={() => setCategoryId(cat.id)}
                      className={`px-1 py-3 rounded-2xl text-[10px] font-bold transition-all shadow-sm active:scale-95 flex items-center justify-center text-center leading-tight min-h-[52px] h-auto break-words w-full overflow-hidden ${categoryId === cat.id ? 'ring-2 ring-offset-1 ring-blue-500 text-white' : 'bg-gray-50 text-gray-500 border border-gray-100'}`}
                      style={{ backgroundColor: categoryId === cat.id ? cat.color : undefined }}
                    >
                       <span className="w-full px-1">{cat.name}</span>
                    </button>
                  ))}
               </div>
             </div>

             {/* Sub-Category */}
             <div>
                 <label className="block text-xs font-bold text-gray-400 uppercase mb-2 flex items-center gap-1 ml-1">
                     <Tag size={12}/> {t('subCategory')}
                 </label>
                 
                 <div className="flex flex-wrap gap-2 mb-4">
                    {categories.map(cat => {
                        const isSelected = subCategoryIds.includes(cat.id);
                        return (
                            <button 
                                key={cat.id} 
                                onClick={() => toggleSubId(cat.id)}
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

                 {subCategoryIds.length > 0 && (
                     <div className="bg-gray-50/80 rounded-xl p-3 border border-gray-100 animate-in fade-in">
                         <div className="text-[10px] font-bold text-gray-400 uppercase mb-2 tracking-wide">{t('timeAllocation')}</div>
                         <div className="space-y-2">
                             {subCategoryIds.map(id => {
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
             
             {/* Energy & Purity Row (Unchanged) */}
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
                                    : 'bg-gray-50 border-gray-100 text-gray-400'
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
                                    : 'bg-gray-50 border-gray-100 text-gray-400'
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
                                    : 'bg-gray-50 border-gray-100 text-gray-400'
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
                                    : 'bg-gray-50 border-gray-100 text-gray-400'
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
                                    : 'bg-gray-50 border-gray-100 text-gray-400'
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
                                    : 'bg-gray-50 border-gray-100 text-gray-400'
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
                 value={title}
                 onChange={e => setTitle(e.target.value)}
                 className="w-full p-4 bg-gray-50 rounded-2xl font-bold text-sm outline-none focus:ring-2 focus:ring-blue-500 transition-all resize-none leading-snug border border-transparent focus:border-blue-100"
                 placeholder={t('placeholder')}
                 autoComplete="off"
                 rows={3}
               />
             </div>

             <div className="grid grid-cols-3 gap-3">
                 <div>
                    <label className="block text-xs font-bold text-gray-400 uppercase mb-2 ml-1">{t('startTime')}</label>
                    <input 
                        type="time"
                        value={startTimeStr}
                        onChange={e => handleStartTimeChange(e.target.value)}
                        // Fixed: Removed text-center, added appearance-none for mobile consistency
                        className="w-full p-3 bg-gray-50 rounded-xl font-mono text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500 appearance-none text-left pl-3"
                    />
                 </div>
                 <div>
                    <label className="block text-xs font-bold text-gray-400 uppercase mb-2 ml-1">{t('duration')} (m)</label>
                    <input 
                        type="number"
                        value={duration}
                        onChange={e => handleDurationChange(e.target.value)}
                        // Fixed: Removed text-center, added appearance-none
                        className="w-full p-3 bg-gray-50 rounded-xl font-mono text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500 appearance-none text-left pl-3"
                    />
                 </div>
                 <div>
                    <label className="block text-xs font-bold text-gray-400 uppercase mb-2 ml-1">{t('endTime')}</label>
                    <input 
                        type="time"
                        value={endTimeStr}
                        onChange={e => handleEndTimeChange(e.target.value)}
                        // Fixed: Removed text-center, added appearance-none for mobile consistency
                        className="w-full p-3 bg-gray-50 rounded-xl font-mono text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500 appearance-none text-left pl-3"
                    />
                 </div>
             </div>
             
             {localMarkers.length > 0 && (
                 <div>
                     <label className="block text-xs font-bold text-gray-400 uppercase mb-2 flex items-center gap-1 ml-1">
                         <Flag size={12} /> {t('markers')}
                     </label>
                     <div className="bg-gray-50 rounded-2xl p-2 space-y-2 max-h-32 overflow-y-auto border border-gray-100">
                         {localMarkers.map((m, idx) => (
                             <div key={idx} className="flex items-center gap-2">
                                 <span className="font-mono text-[10px] text-gray-400 bg-white px-1.5 py-0.5 rounded border border-gray-100">{formatRelativeTime(m.relativeTime)}</span>
                                 <input 
                                     value={m.label} 
                                     onChange={(e) => updateMarkerLabel(idx, e.target.value)}
                                     className="flex-1 bg-white rounded-lg px-3 py-2 text-xs font-bold border border-transparent focus:border-blue-200 outline-none transition-all"
                                     placeholder={t('markerName')}
                                 />
                                 <button onClick={() => deleteMarker(idx)} className="text-gray-300 p-2 hover:text-red-500 transition-colors"><Trash2 size={14}/></button>
                             </div>
                         ))}
                     </div>
                 </div>
             )}
          </div>

          <div className="flex-shrink-0 pt-4">
             <button 
               onClick={handleSave}
               className="w-full py-4 rounded-2xl bg-blue-600 text-white font-bold text-lg shadow-xl shadow-blue-200 active:scale-95 transition-all"
             >
               {t('saveLog')}
             </button>
          </div>
       </div>
    </div>
  );
};

export default ManualEntryModal;
