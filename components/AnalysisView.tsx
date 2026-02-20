

import React, { useState, useEffect } from 'react';
import { Sparkles, Settings2, RefreshCw, ChevronDown, ChevronUp, AlertTriangle, BrainCircuit, History, Calendar, Check, RotateCcw, PenLine, Download, Trash2, FileText, ArrowLeft, Languages } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useSettings } from '../contexts/SettingsContext';
import { useCategories } from '../contexts/CategoryContext';
import { analyzeTimeLogs } from '../services/aiService';
import { getLogsByDate, getLogsByDateRange } from '../services/db';
import { getDateRange, getLocalDateStr } from '../utils';
import { AnalysisResult, TimeLog, AIModelId, Language } from '../types';

const AnalysisView: React.FC = () => {
  const { t, language: appLang } = useLanguage(); // appLang is the UI language
  const { aiConfig, updateAIConfig, resetAIPrompt, lastAnalysis, setLastAnalysis, analysisHistory, addToHistory, deleteFromHistory } = useSettings();
  const { categories } = useCategories(); // Need categories for real names

  // New State: AI Output Language (defaults to App Language)
  const [outputLang, setOutputLang] = useState<Language>(appLang);
  
  // Sync default only on mount, then let user override
  useEffect(() => {
      setOutputLang(appLang);
  }, [appLang]);

  // UI State
  const [activeTab, setActiveTab] = useState<'new' | 'history'>('new');
  const [showSettings, setShowSettings] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Date Selection State
  const [rangeType, setRangeType] = useState<'day' | 'week' | 'month' | 'year' | 'custom'>('day');
  const [customDate, setCustomDate] = useState(getLocalDateStr());
  
  // Custom Range State
  const [customStartDate, setCustomStartDate] = useState(getLocalDateStr());
  const [customEndDate, setCustomEndDate] = useState(getLocalDateStr());
  
  // Analysis Data State
  const [logs, setLogs] = useState<TimeLog[]>([]);
  
  // Local Config Editing (Buffered State)
  const [localCoreValues, setLocalCoreValues] = useState(aiConfig.coreValues || '');
  const [localApiKey, setLocalApiKey] = useState(aiConfig.apiKey || '');
  const [reviewNotes, setReviewNotes] = useState(''); // Per-session notes
  const [isConfigDirty, setIsConfigDirty] = useState(false);

  // Viewing specific history item
  const [viewingHistoryId, setViewingHistoryId] = useState<string | null>(null);

  // Sync local state when context updates (e.g. on reset or initial load)
  useEffect(() => {
    setLocalCoreValues(aiConfig.coreValues || '');
    setLocalApiKey(aiConfig.apiKey || '');
  }, [aiConfig]);

  const handleConfigChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      setLocalCoreValues(e.target.value);
      setIsConfigDirty(true);
  };

  const handleApiKeyChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      setLocalApiKey(e.target.value);
      setIsConfigDirty(true);
  };

  const saveConfig = () => {
      updateAIConfig({ 
          coreValues: localCoreValues,
          apiKey: localApiKey
      });
      setIsConfigDirty(false);
  };

  const handleRestoreDefault = () => {
      resetAIPrompt();
      // Note: resetAIPrompt only resets prompts, not API Key. 
      // We manually check if we need to reset/clear local editing state for safety.
      // But typically we just want to reset the prompt values.
      // The useEffect above will catch the context change and update localCoreValues.
      setIsConfigDirty(true); // Mark dirty so user can save the reset
  };

  // Calculate current range label for comparison and fetching
  const getEffectiveRange = () => {
      if (rangeType === 'custom') {
          // Ensure chronological order
          const start = customStartDate < customEndDate ? customStartDate : customEndDate;
          const end = customStartDate < customEndDate ? customEndDate : customStartDate;
          return { startStr: start, endStr: end };
      }
      return getDateRange(rangeType, rangeType === 'day' ? customDate : undefined);
  };

  const { startStr, endStr } = getEffectiveRange();
  const currentRangeLabel = rangeType === 'day' ? startStr : `${startStr} to ${endStr}`;

  // Fetch Logs when range changes
  useEffect(() => {
    const fetchLogs = async () => {
        try {
            let data: TimeLog[] = [];
            
            // Check if using custom range and ensure validity
            if (rangeType === 'custom' && (!customStartDate || !customEndDate)) {
                return;
            }

            if (rangeType === 'day') {
                data = await getLogsByDate(startStr);
            } else {
                data = await getLogsByDateRange(startStr, endStr);
            }
            setLogs(data);
            setError(null);
        } catch (e) {
            console.error(e);
        }
    };
    fetchLogs();
  }, [rangeType, customDate, customStartDate, customEndDate, startStr, endStr]);

  const handleAnalyze = async () => {
      if (logs.length === 0) {
          setError(t('notEnoughData'));
          return;
      }

      setIsLoading(true);
      setError(null);
      
      try {
          // Pass categories and EXPLICIT outputLang
          const res = await analyzeTimeLogs(logs, aiConfig, currentRangeLabel, reviewNotes, outputLang, categories);
          
          // Save to persistence (Current)
          setLastAnalysis(res);
          // Add to History automatically
          addToHistory(res);
      } catch (err: any) {
          setError(err.message || t('aiError'));
      } finally {
          setIsLoading(false);
      }
  };

  const handleExport = (result: AnalysisResult) => {
      const content = `
CHRONOS AI ANALYSIS REPORT
--------------------------------
Date Range: ${result.analysisDateRange}
Score: ${result.score}/100
Generated: ${new Date(result.timestamp).toLocaleString()}

[SUMMARY]
${result.summary}

[WASTE ANALYSIS]
${result.wasteAnalysis}

[SUGGESTION]
${result.suggestion}
      `.trim();

      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `Analysis_${result.analysisDateRange}.txt`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
  };

  // Determine which result to show (Live or History)
  const historyItem = viewingHistoryId ? analysisHistory.find(h => h.id === viewingHistoryId) : null;
  
  // Logic for "New Analysis" tab:
  // Show LAST analysis only if it matches current range.
  const isResultStale = lastAnalysis?.analysisDateRange !== currentRangeLabel;
  const liveResult = isResultStale ? null : lastAnalysis;

  const displayResult = activeTab === 'history' ? historyItem : liveResult;

  return (
    // Reduced padding
    <div className="p-6 max-w-md mx-auto space-y-6 pt-safe pt-4 pb-6">
      {/* Header */}
      <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-indigo-200">
              <Sparkles size={20} />
          </div>
          <div>
              <h1 className="text-2xl font-extrabold text-slate-800">{t('aiAnalysis')}</h1>
              <p className="text-xs text-slate-500 font-bold opacity-60">Powered by Gemini 2.5</p>
          </div>
      </div>

      {/* Tabs */}
      <div className="flex bg-gray-100 p-1 rounded-2xl">
          <button 
             onClick={() => { setActiveTab('new'); setViewingHistoryId(null); }}
             className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${activeTab === 'new' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-400'}`}
          >
             {t('newAnalysis')}
          </button>
          <button 
             onClick={() => setActiveTab('history')}
             className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${activeTab === 'history' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-400'}`}
          >
             {t('viewHistory')}
          </button>
      </div>

      {activeTab === 'new' && (
          <>
            {/* Controls Card */}
            <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100 space-y-5">
                {/* Range Selector */}
                <div>
                    <label className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 block">{t('analysisRange')}</label>
                    <div className="flex bg-gray-100 p-1 rounded-xl mb-3 overflow-x-auto no-scrollbar">
                        {(['day', 'week', 'month', 'year', 'custom'] as const).map((rangeKey) => (
                            <button
                                key={rangeKey}
                                onClick={() => setRangeType(rangeKey)}
                                className={`flex-1 min-w-[15%] py-2 rounded-lg text-[10px] font-bold capitalize transition-all whitespace-nowrap px-2 ${rangeType === rangeKey ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-400'}`}
                            >
                                {t(rangeKey === 'custom' ? 'range_custom' : rangeKey)}
                            </button>
                        ))}
                    </div>
                    
                    {rangeType === 'day' && (
                        <div className="flex items-center gap-2 bg-gray-50 p-2 rounded-xl border border-gray-100 relative focus-within:ring-2 focus-within:ring-indigo-100 transition-all">
                            <Calendar size={16} className="text-gray-400 ml-2"/>
                            <input 
                                type="date" 
                                value={customDate}
                                onChange={(e) => setCustomDate(e.target.value)}
                                className="bg-transparent font-bold text-sm text-slate-700 outline-none w-full h-full cursor-pointer"
                            />
                        </div>
                    )}

                    {rangeType === 'custom' && (
                        <div className="flex gap-2 animate-in slide-in-from-top-2">
                             <div className="flex-1 bg-gray-50 p-2 rounded-xl border border-gray-100">
                                 <label className="text-[9px] font-bold text-gray-400 uppercase block mb-1">{t('startDate')}</label>
                                 <input 
                                     type="date"
                                     value={customStartDate}
                                     onChange={e => setCustomStartDate(e.target.value)}
                                     className="bg-transparent font-bold text-xs text-slate-700 outline-none w-full"
                                 />
                             </div>
                             <div className="flex-1 bg-gray-50 p-2 rounded-xl border border-gray-100">
                                 <label className="text-[9px] font-bold text-gray-400 uppercase block mb-1">{t('endDate')}</label>
                                 <input 
                                     type="date"
                                     value={customEndDate}
                                     onChange={e => setCustomEndDate(e.target.value)}
                                     className="bg-transparent font-bold text-xs text-slate-700 outline-none w-full"
                                 />
                             </div>
                        </div>
                    )}
                </div>

                {/* Model & Language Selector Row */}
                <div className="grid grid-cols-2 gap-4">
                    {/* Model */}
                    <div>
                        <label className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 block">{t('aiModel')}</label>
                        <div className="flex bg-gray-50 p-1 rounded-xl border border-gray-100">
                             <button
                                onClick={() => updateAIConfig({ model: 'gemini-2.5-flash' })}
                                className={`flex-1 py-2 rounded-lg text-[10px] font-bold transition-all ${aiConfig.model === 'gemini-2.5-flash' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-400'}`}
                             >
                                Flash
                             </button>
                             <button
                                onClick={() => updateAIConfig({ model: 'gemini-2.5-pro' })}
                                className={`flex-1 py-2 rounded-lg text-[10px] font-bold transition-all ${aiConfig.model === 'gemini-2.5-pro' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-400'}`}
                             >
                                Pro
                             </button>
                        </div>
                    </div>
                    
                    {/* Output Language */}
                    <div>
                         <label className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-1">
                             <Languages size={12} /> {t('outputLang')}
                         </label>
                         <div className="flex bg-gray-50 p-1 rounded-xl border border-gray-100">
                             <button
                                onClick={() => setOutputLang('zh')}
                                className={`flex-1 py-2 rounded-lg text-[10px] font-bold transition-all ${outputLang === 'zh' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-400'}`}
                             >
                                中文
                             </button>
                             <button
                                onClick={() => setOutputLang('en')}
                                className={`flex-1 py-2 rounded-lg text-[10px] font-bold transition-all ${outputLang === 'en' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-400'}`}
                             >
                                English
                             </button>
                         </div>
                    </div>
                </div>
                
                {/* Context / Review Notes */}
                <div>
                    <label className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-1">
                        <PenLine size={12}/> {t('reviewNotes')}
                    </label>
                    <textarea 
                        value={reviewNotes}
                        onChange={(e) => setReviewNotes(e.target.value)}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl p-3 text-xs outline-none focus:border-indigo-500 resize-none h-20"
                        placeholder={t('reviewNotesPlaceholder')}
                    />
                </div>

                <div className="text-xs text-center text-gray-400 font-medium">
                    {logs.length} {t('records')} {t('foundForPeriod')}
                </div>

                {/* WARNING if 0 logs */}
                {logs.length === 0 && (
                    <div className="bg-amber-50 text-amber-600 p-3 rounded-xl text-xs font-bold flex items-center gap-2 border border-amber-100">
                        <AlertTriangle size={14} />
                        <span>{t('notEnoughData')} - Select another date</span>
                    </div>
                )}

                <button
                    onClick={handleAnalyze}
                    disabled={isLoading || logs.length === 0}
                    className="w-full py-4 rounded-2xl bg-slate-900 text-white font-bold shadow-xl shadow-slate-200 active:scale-95 transition-all disabled:opacity-50 disabled:scale-100 flex items-center justify-center gap-2"
                >
                    {isLoading ? (
                        <>
                            <RefreshCw size={18} className="animate-spin" /> {t('analyzing')}
                        </>
                    ) : (
                        <>
                            <Sparkles size={18} /> {t('analyzeNow')}
                        </>
                    )}
                </button>
            </div>

            {/* Error Message */}
            {error && (
                <div className="bg-red-50 text-red-500 p-4 rounded-2xl text-xs font-bold flex items-center gap-2 animate-in fade-in border border-red-100">
                    <AlertTriangle size={16} /> {error}
                </div>
            )}
            
            {/* Advanced Settings (Collapsible) */}
            <div className="pt-4">
                <button 
                    onClick={() => setShowSettings(!showSettings)}
                    className="flex items-center gap-2 text-xs font-bold text-gray-400 mx-auto hover:text-gray-600 transition-colors"
                >
                    <Settings2 size={14} /> {t('promptSettings')} {showSettings ? <ChevronUp size={14}/> : <ChevronDown size={14}/>}
                </button>

                {showSettings && (
                    <div className="mt-4 bg-white p-4 rounded-3xl border border-gray-100 animate-in fade-in space-y-4">
                        <div>
                            <label className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 block">{t('apiKey')}</label>
                            <input 
                                type="password"
                                value={localApiKey}
                                onChange={handleApiKeyChange}
                                placeholder={t('apiKeyPlaceholder')}
                                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-mono outline-none focus:border-indigo-500"
                            />
                        </div>

                        {/* Core Values Input (New) */}
                        <div>
                            <div className="flex justify-between items-center mb-2">
                                <label className="text-xs font-bold text-gray-400 uppercase tracking-widest">{t('coreValues')}</label>
                                {isConfigDirty && (
                                    <span className="text-[10px] text-amber-500 font-bold">{t('unsavedChanges')}</span>
                                )}
                            </div>
                            <textarea 
                                value={localCoreValues}
                                onChange={handleConfigChange}
                                placeholder={t('coreValuesPlaceholder')}
                                className="w-full h-32 bg-gray-50 border border-gray-200 rounded-xl p-3 text-xs leading-relaxed outline-none focus:border-indigo-500 resize-none"
                            />
                        </div>
                        
                        <div className="flex gap-2">
                            <button 
                                onClick={saveConfig}
                                disabled={!isConfigDirty}
                                className="flex-1 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold shadow-sm disabled:opacity-50 disabled:shadow-none transition-all flex items-center justify-center gap-1"
                            >
                                <Check size={14} /> {t('savePrompt')}
                            </button>
                            <button 
                                onClick={handleRestoreDefault}
                                className="flex-1 py-2 rounded-xl bg-gray-100 text-gray-500 text-xs font-bold hover:bg-gray-200 transition-colors flex items-center justify-center gap-1"
                            >
                                <RotateCcw size={14} /> {t('restoreDefaultPrompt')}
                            </button>
                        </div>
                    </div>
                )}
            </div>
          </>
      )}

      {/* History List Tab */}
      {activeTab === 'history' && !viewingHistoryId && (
          <div className="space-y-3 animate-in fade-in">
              <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 px-2">{t('historyTitle')}</h3>
              {analysisHistory.length === 0 ? (
                  <div className="text-center py-12 text-gray-300">
                      <History size={32} className="mx-auto mb-2 opacity-20"/>
                      <p className="text-xs font-bold">{t('historyEmpty')}</p>
                  </div>
              ) : (
                  analysisHistory.map(item => (
                      <div key={item.id} onClick={() => setViewingHistoryId(item.id)} className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm flex justify-between items-center active:scale-[0.98] transition-all cursor-pointer">
                           <div>
                               <div className="text-xs font-bold text-indigo-600 mb-1">{item.analysisDateRange}</div>
                               <div className="text-[10px] text-gray-400">{new Date(item.timestamp).toLocaleString()}</div>
                           </div>
                           <div className="flex items-center gap-3">
                               <div className={`text-lg font-black ${item.score >= 80 ? 'text-green-500' : item.score >= 60 ? 'text-amber-500' : 'text-red-500'}`}>
                                   {item.score}
                               </div>
                               <ChevronDown size={16} className="-rotate-90 text-gray-300" />
                           </div>
                      </div>
                  ))
              )}
          </div>
      )}

      {/* Result View (Used for both Live Result and History Detail) */}
      {displayResult && (activeTab === 'new' || viewingHistoryId) && (
          <div className="space-y-4 animate-in slide-in-from-bottom-5">
              
              {/* If viewing history, show back button */}
              {viewingHistoryId && (
                  <button 
                      onClick={() => setViewingHistoryId(null)}
                      className="flex items-center gap-2 text-xs font-bold text-gray-500 mb-2 hover:text-indigo-600 transition-colors"
                  >
                      <ArrowLeft size={14} /> Back to List
                  </button>
              )}

              {/* Score Card */}
              <div className="bg-white p-6 rounded-3xl shadow-lg shadow-indigo-100/50 border border-indigo-50 relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-indigo-100 to-purple-100 rounded-full blur-2xl -translate-y-10 translate-x-10 pointer-events-none"></div>
                  <div className="relative z-10 flex justify-between items-center">
                      <div>
                          <div className="text-xs font-bold text-indigo-400 uppercase tracking-widest mb-1">{t('score')}</div>
                          <div className="text-5xl font-black text-slate-800 tracking-tighter">{displayResult.score}<span className="text-lg text-gray-300 ml-1">/100</span></div>
                          <div className="text-[10px] text-gray-400 font-medium mt-1">
                              {displayResult.analysisDateRange}
                          </div>
                      </div>
                      <div className={`w-16 h-16 rounded-2xl flex items-center justify-center text-2xl shadow-inner ${
                          displayResult.score >= 80 ? 'bg-green-100 text-green-600' :
                          displayResult.score >= 60 ? 'bg-amber-100 text-amber-600' :
                          'bg-red-100 text-red-500'
                      }`}>
                          {displayResult.score >= 80 ? 'A' : displayResult.score >= 60 ? 'B' : 'C'}
                      </div>
                  </div>
              </div>

              {/* Summary */}
              <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
                  <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                      <History size={14}/> {t('summary')}
                  </h3>
                  <p className="text-sm text-slate-700 leading-relaxed font-medium whitespace-pre-line">
                      {displayResult.summary}
                  </p>
              </div>

              {/* Waste Analysis */}
              <div className="bg-red-50/50 p-5 rounded-3xl border border-red-100">
                  <h3 className="text-xs font-bold text-red-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                      <AlertTriangle size={14}/> {t('wasteAnalysis')}
                  </h3>
                  <p className="text-sm text-slate-700 leading-relaxed font-medium whitespace-pre-line">
                      {displayResult.wasteAnalysis}
                  </p>
              </div>

              {/* Suggestion */}
              <div className="bg-emerald-50/50 p-5 rounded-3xl border border-emerald-100">
                  <h3 className="text-xs font-bold text-emerald-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                      <Sparkles size={14}/> {t('suggestion')}
                  </h3>
                  <p className="text-sm text-slate-700 leading-relaxed font-medium whitespace-pre-line">
                      {displayResult.suggestion}
                  </p>
              </div>

              {/* Action Buttons (Export/Delete) */}
              <div className="flex gap-3">
                  <button 
                      onClick={() => handleExport(displayResult)}
                      className="flex-1 py-3 bg-white border border-gray-200 text-slate-600 rounded-2xl font-bold text-xs shadow-sm active:scale-95 transition-all flex items-center justify-center gap-2"
                  >
                      <FileText size={16} /> {t('exportReport')}
                  </button>
                  
                  {viewingHistoryId && (
                      <button 
                          onClick={() => {
                              deleteFromHistory(viewingHistoryId);
                              setViewingHistoryId(null);
                          }}
                          className="w-12 flex items-center justify-center bg-red-50 text-red-500 rounded-2xl border border-red-100 active:scale-90 transition-all"
                      >
                          <Trash2 size={16} />
                      </button>
                  )}
              </div>
          </div>
      )}
    </div>
  );
};

export default AnalysisView;
