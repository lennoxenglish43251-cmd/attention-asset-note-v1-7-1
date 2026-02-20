
import React, { useState } from 'react';
import { X, FileText, Download, Calendar } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useCategories } from '../contexts/CategoryContext';
import { getLogsByDate, getLogsByDateRange, getAllLogs } from '../services/db';
import { generateLLMReport } from '../services/reportGenerator';
import { TimeLog } from '../types';
import { getLocalDateStr, getDateRange } from '../utils';

interface ExportReportModalProps {
    isOpen: boolean;
    onClose: () => void;
}

type RangeOption = 'today' | 'month' | 'lastMonth' | 'all' | 'custom';

const ExportReportModal: React.FC<ExportReportModalProps> = ({ isOpen, onClose }) => {
    const { t } = useLanguage();
    const { categories } = useCategories();
    
    const [range, setRange] = useState<RangeOption>('month');
    const [customStart, setCustomStart] = useState(getLocalDateStr());
    const [customEnd, setCustomEnd] = useState(getLocalDateStr());
    const [isGenerating, setIsGenerating] = useState(false);

    if (!isOpen) return null;

    const handleExport = async () => {
        setIsGenerating(true);
        try {
            let logs: TimeLog[] = [];
            let rangeLabel = '';

            if (range === 'today') {
                const date = getLocalDateStr();
                logs = await getLogsByDate(date);
                rangeLabel = date;
            } else if (range === 'all') {
                logs = await getAllLogs();
                rangeLabel = 'All Time';
            } else if (range === 'month') {
                const { startStr, endStr } = getDateRange('month');
                logs = await getLogsByDateRange(startStr, endStr);
                rangeLabel = `${startStr} to ${endStr}`;
            } else if (range === 'lastMonth') {
                const { startStr, endStr } = getDateRange('month', undefined, -1);
                logs = await getLogsByDateRange(startStr, endStr);
                rangeLabel = `${startStr} to ${endStr}`;
            } else if (range === 'custom') {
                logs = await getLogsByDateRange(customStart, customEnd);
                rangeLabel = `${customStart} to ${customEnd}`;
            }

            // Filter out soft deleted items
            logs = logs.filter(l => !l.deletedAt);

            const reportText = generateLLMReport(logs, categories, rangeLabel);
            
            // Trigger Download
            const blob = new Blob([reportText], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.setAttribute("href", url);
            link.setAttribute("download", `Chronos_Report_${rangeLabel.replace(/\s/g, '_')}.txt`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            
            onClose();
        } catch (e) {
            console.error("Export failed", e);
            alert("Export failed");
        } finally {
            setIsGenerating(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in pb-safe">
            <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl animate-in zoom-in-95">
                <div className="flex justify-between items-center mb-6">
                    <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                        <FileText size={20} className="text-indigo-600"/> {t('exportTextReport')}
                    </h3>
                    <button onClick={onClose} className="p-2 bg-gray-100 rounded-full hover:bg-gray-200 transition-colors">
                        <X size={18}/>
                    </button>
                </div>

                <div className="space-y-3 mb-6">
                    <p className="text-xs text-gray-400 mb-2 font-medium">{t('selectRange')}</p>
                    
                    <div className="grid grid-cols-2 gap-2">
                        <button 
                            onClick={() => setRange('today')}
                            className={`py-3 rounded-xl text-xs font-bold border transition-all ${range === 'today' ? 'bg-indigo-50 border-indigo-200 text-indigo-600' : 'bg-white border-gray-200 text-gray-500'}`}
                        >
                            {t('today')}
                        </button>
                        <button 
                            onClick={() => setRange('month')}
                            className={`py-3 rounded-xl text-xs font-bold border transition-all ${range === 'month' ? 'bg-indigo-50 border-indigo-200 text-indigo-600' : 'bg-white border-gray-200 text-gray-500'}`}
                        >
                            {t('range_month')}
                        </button>
                        <button 
                            onClick={() => setRange('lastMonth')}
                            className={`py-3 rounded-xl text-xs font-bold border transition-all ${range === 'lastMonth' ? 'bg-indigo-50 border-indigo-200 text-indigo-600' : 'bg-white border-gray-200 text-gray-500'}`}
                        >
                            {t('range_lastMonth')}
                        </button>
                        <button 
                            onClick={() => setRange('all')}
                            className={`py-3 rounded-xl text-xs font-bold border transition-all ${range === 'all' ? 'bg-indigo-50 border-indigo-200 text-indigo-600' : 'bg-white border-gray-200 text-gray-500'}`}
                        >
                            {t('range_allTime')}
                        </button>
                    </div>

                    <button 
                        onClick={() => setRange('custom')}
                        className={`w-full py-3 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-2 ${range === 'custom' ? 'bg-indigo-50 border-indigo-200 text-indigo-600' : 'bg-white border-gray-200 text-gray-500'}`}
                    >
                        <Calendar size={14}/> {t('range_custom')}
                    </button>

                    {range === 'custom' && (
                        <div className="flex gap-2 pt-2 animate-in slide-in-from-top-2">
                            <input 
                                type="date" 
                                value={customStart}
                                onChange={e => setCustomStart(e.target.value)}
                                className="flex-1 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 outline-none"
                            />
                            <input 
                                type="date" 
                                value={customEnd}
                                onChange={e => setCustomEnd(e.target.value)}
                                className="flex-1 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 outline-none"
                            />
                        </div>
                    )}
                </div>

                <button 
                    onClick={handleExport}
                    disabled={isGenerating}
                    className="w-full py-4 rounded-2xl bg-slate-900 text-white font-bold text-sm shadow-xl active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                    {isGenerating ? t('processing') : <><Download size={18}/> {t('exportReport')}</>}
                </button>
            </div>
        </div>
    );
};

export default ExportReportModal;
