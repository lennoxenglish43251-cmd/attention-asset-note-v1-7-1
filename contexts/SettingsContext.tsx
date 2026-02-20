
import React, { createContext, useContext, useState, useEffect } from 'react';
import { AIConfig, AIModelId, AnalysisResult } from '../types';

interface SettingsContextType {
  minimalistMode: boolean;
  setMinimalistMode: (v: boolean) => void;
  aiConfig: AIConfig;
  updateAIConfig: (updates: Partial<AIConfig>) => void;
  resetAIPrompt: () => void;
  lastAnalysis: AnalysisResult | null;
  setLastAnalysis: (result: AnalysisResult | null) => void;
  // History Management
  analysisHistory: AnalysisResult[];
  addToHistory: (result: AnalysisResult) => void;
  deleteFromHistory: (id: string) => void;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

const DEFAULT_SYSTEM_PROMPT = `你是一位温暖、理性且充满鼓励的“时间成长教练”。
核心原则：
1. **接纳与赋能**：数据是为了帮助用户更好地了解自己，而不是为了自我审判。
2. **看见努力**：优先肯定用户在“核心时间”(Core)上的每一分投入。
3. **能量管理**：关注精力状态。在疲惫时休息是“充电”，不是浪费。
4. **长期主义**：关注习惯的养成，鼓励微小的进步。`;

const DEFAULT_CORE_VALUES = "追求自由与成长，保持身心健康。拒绝平庸，但接纳平凡的一天。";

// Use VITE_API_KEY from environment variables for stability
// Fix: Cast import.meta to any to allow accessing env without vite-env.d.ts
const DEFAULT_AI_KEY = (import.meta as any).env?.VITE_API_KEY || 'sk-OHTZIoAFG3ThHF2eMizWe2v047ElwvgP1pW3tyJgaDaDGkQv';

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [minimalistMode, setMinimalistMode] = useState(false);
  // Initialize with defaults immediately using the Env Var
  const [aiConfig, setAiConfig] = useState<AIConfig>({
      apiKey: DEFAULT_AI_KEY,
      model: 'gemini-2.5-flash',
      systemPrompt: DEFAULT_SYSTEM_PROMPT,
      coreValues: DEFAULT_CORE_VALUES
  });
  
  const [lastAnalysis, setLastAnalysisState] = useState<AnalysisResult | null>(null);
  const [analysisHistory, setAnalysisHistory] = useState<AnalysisResult[]>([]);

  useEffect(() => {
    // Load Minimalist Mode
    const savedMode = localStorage.getItem('chronos_minimalist_mode');
    if (savedMode) {
      try {
        setMinimalistMode(JSON.parse(savedMode));
      } catch (e) { console.error(e); }
    }

    // Load AI Config
    const savedAI = localStorage.getItem('chronos_ai_config');
    if (savedAI) {
        try {
            const parsed = JSON.parse(savedAI);
            
            // If the saved key is empty/missing, force the default key back in
            if (!parsed.apiKey || parsed.apiKey.trim() === '') {
                parsed.apiKey = DEFAULT_AI_KEY;
            }
            
            // Migrate old models to new strict 2.5 types
            if (!['gemini-2.5-flash', 'gemini-2.5-pro'].includes(parsed.model)) {
                parsed.model = 'gemini-2.5-flash';
            }

            // Ensure system prompt is reset to the short version (we handle logic in service now)
            // But let's respect user if they heavily customized it, though we encourage using the logic.
            if (!parsed.coreValues) {
                parsed.coreValues = DEFAULT_CORE_VALUES;
            }
            
            setAiConfig(prev => ({ ...prev, ...parsed }));
        } catch(e) { console.error(e); }
    } else {
        // Ensure the env var is set if no local storage exists yet
        setAiConfig(prev => ({ ...prev, apiKey: DEFAULT_AI_KEY }));
    }

    // Load Last Analysis
    const savedAnalysis = localStorage.getItem('chronos_last_analysis');
    if (savedAnalysis) {
        try {
            setLastAnalysisState(JSON.parse(savedAnalysis));
        } catch(e) { console.error(e); }
    }

    // Load Analysis History
    const savedHistory = localStorage.getItem('chronos_analysis_history');
    if (savedHistory) {
        try {
            const parsed = JSON.parse(savedHistory);
            if (Array.isArray(parsed)) {
                setAnalysisHistory(parsed);
            }
        } catch (e) { console.error(e); }
    }
  }, []);

  const updateMode = (val: boolean) => {
    setMinimalistMode(val);
    localStorage.setItem('chronos_minimalist_mode', JSON.stringify(val));
  };

  const updateAIConfig = (updates: Partial<AIConfig>) => {
      setAiConfig(prev => {
          const next = { ...prev, ...updates };
          localStorage.setItem('chronos_ai_config', JSON.stringify(next));
          return next;
      });
  };

  const resetAIPrompt = () => {
      updateAIConfig({ 
          systemPrompt: DEFAULT_SYSTEM_PROMPT,
          coreValues: DEFAULT_CORE_VALUES
      });
  };

  const setLastAnalysis = (result: AnalysisResult | null) => {
      setLastAnalysisState(result);
      if (result) {
          localStorage.setItem('chronos_last_analysis', JSON.stringify(result));
      } else {
          localStorage.removeItem('chronos_last_analysis');
      }
  };

  const addToHistory = (result: AnalysisResult) => {
      setAnalysisHistory(prev => {
          // Add to beginning, max 50 items
          const next = [result, ...prev].slice(0, 50);
          localStorage.setItem('chronos_analysis_history', JSON.stringify(next));
          return next;
      });
  };

  const deleteFromHistory = (id: string) => {
      setAnalysisHistory(prev => {
          const next = prev.filter(item => item.id !== id);
          localStorage.setItem('chronos_analysis_history', JSON.stringify(next));
          return next;
      });
  };

  return (
    <SettingsContext.Provider value={{ 
        minimalistMode, 
        setMinimalistMode: updateMode,
        aiConfig,
        updateAIConfig,
        resetAIPrompt,
        lastAnalysis,
        setLastAnalysis,
        analysisHistory,
        addToHistory,
        deleteFromHistory
    }}>
      {children}
    </SettingsContext.Provider>
  );
};

export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
};
