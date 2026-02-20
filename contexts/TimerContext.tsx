
import React, { createContext, useContext, useEffect, useRef, useCallback, useReducer } from 'react';
import { TimerState, TimerSession, TimeMarker, TimeLog } from '../types';
import { DEFAULT_CATEGORIES } from '../constants';
import { generateUUID } from '../utils';

// --- Types & Actions ---

interface TimerContextType {
  sessions: Record<string, TimerSession>;
  activeSessionId: string | null;
  // Getters for ACTIVE session (for backward compatibility in widgets)
  activeSession: TimerSession | undefined;
  
  // Actions
  createSession: (categoryId?: string, customStartTime?: number) => void;
  switchSession: (sessionId: string) => void;
  closeSession: (sessionId: string) => void; // Removes from list (e.g. after save)
  
  // Controls for Active Session
  start: (categoryId?: string, customStartTime?: number) => void; // Starts active or creates new
  pause: () => void;
  reset: () => void; // Actually just resets/clears active
  setTitle: (title: string) => void;
  setCategory: (categoryId: string) => void;
  toggleSubCategory: (subCategoryId: string) => void;
  addMarker: () => void;
  updateMarker: (index: number, label: string) => void;
  getCurrentDuration: (sessionId?: string) => number;
  
  // New: Repeat/Resume logic
  repeatSession: (log: TimeLog) => void;
  resumeSession: (log: TimeLog) => void; // NEW: Resume from original start time
  
  // Helpers
  lastTick: number; // Global ticker for UI refreshes
}

type TimerAction = 
  | { type: 'LOAD_STATE'; payload: TimerState }
  | { type: 'CREATE_SESSION'; payload: { id: string; categoryId: string; now: number; startTime?: number } }
  | { type: 'SWITCH_SESSION'; payload: string }
  | { type: 'CLOSE_SESSION'; payload: string }
  | { type: 'START_ACTIVE'; payload: { now: number } }
  | { type: 'PAUSE_ACTIVE'; payload: { now: number } }
  | { type: 'RESET_ACTIVE'; payload: { now: number } } 
  | { type: 'TICK'; payload: { now: number } }
  | { type: 'SET_TITLE'; payload: string }
  | { type: 'SET_CATEGORY'; payload: string }
  | { type: 'TOGGLE_SUB_CATEGORY'; payload: string }
  | { type: 'ADD_MARKER'; payload: { marker: TimeMarker } }
  | { type: 'UPDATE_MARKER'; payload: { index: number; label: string } }
  | { type: 'REPEAT_SESSION'; payload: { id: string; log: TimeLog; now: number } }
  | { type: 'RESUME_SESSION'; payload: { id: string; log: TimeLog; now: number } };

const createEmptySession = (id: string, categoryId: string, now: number): TimerSession => ({
    id,
    isRunning: false,
    startTime: null,
    sessionStartTime: null,
    accumulated: 0,
    title: '',
    categoryId,
    subCategoryIds: [],
    lastTick: now,
    markers: [],
    createdAt: now
});

const initialState: TimerState = {
  sessions: {},
  activeSessionId: null
};

// --- Reducer ---

function timerReducer(state: TimerState, action: TimerAction): TimerState {
  const activeId = state.activeSessionId;
  const activeSession = activeId ? state.sessions[activeId] : undefined;

  switch (action.type) {
    case 'LOAD_STATE':
      return { ...state, ...action.payload };

    case 'CREATE_SESSION': {
      const { id, categoryId, now, startTime } = action.payload;
      const newSession = createEmptySession(id, categoryId, now);
      
      // If custom start time provided (Retro), start immediately
      if (startTime) {
          newSession.isRunning = true;
          newSession.startTime = startTime;
          newSession.sessionStartTime = startTime;
      } else {
          // If created via "Start", we usually want it running immediately
          newSession.isRunning = true;
          newSession.startTime = now;
          newSession.sessionStartTime = now;
      }

      return {
        ...state,
        sessions: { ...state.sessions, [id]: newSession },
        activeSessionId: id
      };
    }

    case 'REPEAT_SESSION': {
      const { id, log, now } = action.payload;
      const newSession = createEmptySession(id, log.categoryId, now);
      
      // Clone details
      newSession.isRunning = true;
      newSession.startTime = now;
      newSession.sessionStartTime = now;
      newSession.title = log.title;
      newSession.subCategoryIds = log.subCategoryIds || [];
      // We do not copy markers or duration, as this is a fresh start

      return {
        ...state,
        sessions: { ...state.sessions, [id]: newSession },
        activeSessionId: id
      };
    }

    case 'RESUME_SESSION': {
      const { id, log, now } = action.payload;
      
      // 1. Pause currently active session if it exists and is running
      const updatedSessions = { ...state.sessions };
      if (activeSession && activeSession.isRunning && activeSession.startTime) {
          updatedSessions[activeId!] = {
              ...activeSession,
              isRunning: false,
              startTime: null,
              accumulated: activeSession.accumulated + (now - activeSession.startTime),
              lastTick: now
          };
      }

      // 2. Create new session inheriting original start time
      const newSession = createEmptySession(id, log.categoryId, now);
      newSession.isRunning = true;
      // CRITICAL: Restore original start time
      newSession.startTime = log.startTime;
      newSession.sessionStartTime = log.startTime;
      newSession.title = log.title;
      newSession.subCategoryIds = log.subCategoryIds || [];
      
      // Markers are tricky on resume. If we keep them, they might be out of sync if we edited duration.
      // But usually for "Resume", we want to continue where we left off.
      // Let's bring them back but ensure their timestamps are relative to the new reality if needed.
      // For now, simpler is better: copy them.
      newSession.markers = log.markers || [];

      updatedSessions[id] = newSession;

      return {
        ...state,
        sessions: updatedSessions,
        activeSessionId: id
      };
    }

    case 'SWITCH_SESSION':
      return { ...state, activeSessionId: action.payload };

    case 'CLOSE_SESSION': {
      const remainingSessions = { ...state.sessions };
      delete remainingSessions[action.payload];
      
      // If we closed the active one, switch to another or null
      let nextActive = state.activeSessionId;
      if (activeId === action.payload) {
          const keys = Object.keys(remainingSessions);
          nextActive = keys.length > 0 ? keys[keys.length - 1] : null;
      }

      return {
          ...state,
          sessions: remainingSessions,
          activeSessionId: nextActive
      };
    }

    case 'START_ACTIVE': {
      if (!activeSession) return state;
      // If already running, do nothing
      if (activeSession.isRunning) return state;

      const now = action.payload.now;
      
      return {
        ...state,
        sessions: {
            ...state.sessions,
            [activeId!]: {
                ...activeSession,
                isRunning: true,
                startTime: now,
                // If it's a fresh start (accumulated 0), set session start
                sessionStartTime: activeSession.accumulated === 0 ? now : activeSession.sessionStartTime,
                lastTick: now
            }
        }
      };
    }

    case 'PAUSE_ACTIVE': {
      if (!activeSession || !activeSession.isRunning || !activeSession.startTime) return state;
      
      const now = action.payload.now;
      const added = now - activeSession.startTime;

      return {
          ...state,
          sessions: {
              ...state.sessions,
              [activeId!]: {
                  ...activeSession,
                  isRunning: false,
                  startTime: null,
                  accumulated: activeSession.accumulated + added,
                  lastTick: now
              }
          }
      };
    }

    case 'RESET_ACTIVE': {
       if (!activeSession) return state;
       return {
           ...state,
           sessions: {
               ...state.sessions,
               [activeId!]: createEmptySession(activeId!, activeSession.categoryId, action.payload.now)
           }
       };
    }

    case 'TICK': {
      const now = action.payload.now;
      const updatedSessions = { ...state.sessions };
      let hasChanges = false;

      Object.values(updatedSessions).forEach(session => {
          if (session.isRunning) {
              updatedSessions[session.id] = { ...session, lastTick: now };
              hasChanges = true;
          }
      });

      if (!hasChanges) return state;
      return { ...state, sessions: updatedSessions };
    }

    case 'SET_TITLE':
      if (!activeSession) return state;
      return {
          ...state,
          sessions: {
              ...state.sessions,
              [activeId!]: { ...activeSession, title: action.payload }
          }
      };

    case 'SET_CATEGORY':
      if (!activeSession) return state;
      return {
          ...state,
          sessions: {
              ...state.sessions,
              [activeId!]: { ...activeSession, categoryId: action.payload }
          }
      };

    case 'TOGGLE_SUB_CATEGORY': {
      if (!activeSession) return state;
      const current = activeSession.subCategoryIds || [];
      const subId = action.payload;
      const newIds = current.includes(subId) 
          ? current.filter(id => id !== subId) 
          : [...current, subId];
      
      return {
          ...state,
          sessions: {
              ...state.sessions,
              [activeId!]: { ...activeSession, subCategoryIds: newIds }
          }
      };
    }

    case 'ADD_MARKER': {
        if (!activeSession) return state;
        return {
            ...state,
            sessions: {
                ...state.sessions,
                [activeId!]: { 
                    ...activeSession, 
                    markers: [...activeSession.markers, action.payload.marker] 
                }
            }
        };
    }

    case 'UPDATE_MARKER': {
        if (!activeSession) return state;
        const newMarkers = [...activeSession.markers];
        if (newMarkers[action.payload.index]) {
            newMarkers[action.payload.index] = {
                ...newMarkers[action.payload.index],
                label: action.payload.label
            };
        }
        return {
            ...state,
            sessions: {
                ...state.sessions,
                [activeId!]: { ...activeSession, markers: newMarkers }
            }
        };
    }

    default:
      return state;
  }
}

// --- Context & Provider ---

const TimerContext = createContext<TimerContextType | undefined>(undefined);
const STORAGE_KEY_V2 = 'chronos_timer_sessions_v2';
const STORAGE_KEY_OLD = 'chronos_timer_global';

export const TimerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, dispatch] = useReducer(timerReducer, initialState);
  const timerRef = useRef<number | null>(null);
  const [lastTick, setLastTick] = React.useState(0);

  // 1. Storage Load (Migration Logic)
  useEffect(() => {
    const savedV2 = localStorage.getItem(STORAGE_KEY_V2);
    if (savedV2) {
      try {
        const parsed = JSON.parse(savedV2) as TimerState;
        dispatch({ type: 'LOAD_STATE', payload: parsed });
        return;
      } catch (e) { console.error("Failed to load V2 timer", e); }
    }

    // Try Migrate Old Data
    const savedOld = localStorage.getItem(STORAGE_KEY_OLD);
    if (savedOld) {
        try {
            // Explicitly typed legacy state to prevent unknown errors
            const oldState = JSON.parse(savedOld) as any;
            
            if ((oldState.accumulated && oldState.accumulated > 0) || oldState.isRunning) {
                const newId = generateUUID();
                const session: TimerSession = {
                    id: newId,
                    isRunning: !!oldState.isRunning,
                    startTime: oldState.startTime || null,
                    sessionStartTime: oldState.sessionStartTime || null,
                    accumulated: oldState.accumulated || 0,
                    title: oldState.title || '',
                    categoryId: oldState.categoryId || DEFAULT_CATEGORIES[0].id,
                    subCategoryIds: oldState.subCategoryIds || [],
                    lastTick: Date.now(),
                    markers: oldState.markers || [],
                    createdAt: Date.now()
                };
                
                const newState: TimerState = {
                    sessions: { [newId]: session },
                    activeSessionId: newId
                };
                dispatch({ type: 'LOAD_STATE', payload: newState });
                localStorage.removeItem(STORAGE_KEY_OLD);
            }
        } catch(e) { console.error("Migration failed", e); }
    }
  }, []);

  // 2. Storage Save
  useEffect(() => {
    if (Object.keys(state.sessions).length > 0 || state.activeSessionId === null) {
        localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(state));
    }
  }, [state]);

  // 3. Ticker
  useEffect(() => {
    const hasRunning = Object.values(state.sessions).some((s: TimerSession) => s.isRunning);
    
    if (hasRunning) {
      if (!timerRef.current) {
          timerRef.current = window.setInterval(() => {
            const now = Date.now();
            dispatch({ type: 'TICK', payload: { now } });
            setLastTick(now);
          }, 1000);
      }
    } else {
      if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
      }
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [state.sessions]); 

  // --- Actions ---

  const createSession = useCallback((categoryId?: string, customStartTime?: number) => {
      const id = generateUUID();
      const catId = categoryId || DEFAULT_CATEGORIES[0].id;
      dispatch({ 
          type: 'CREATE_SESSION', 
          payload: { id, categoryId: catId, now: Date.now(), startTime: customStartTime } 
      });
  }, []);

  const repeatSession = useCallback((log: TimeLog) => {
      const id = generateUUID();
      dispatch({
          type: 'REPEAT_SESSION',
          payload: { id, log, now: Date.now() }
      });
  }, []);

  const resumeSession = useCallback((log: TimeLog) => {
      const id = generateUUID();
      dispatch({
          type: 'RESUME_SESSION',
          payload: { id, log, now: Date.now() }
      });
  }, []);

  const switchSession = useCallback((sessionId: string) => {
      dispatch({ type: 'SWITCH_SESSION', payload: sessionId });
  }, []);

  const closeSession = useCallback((sessionId: string) => {
      dispatch({ type: 'CLOSE_SESSION', payload: sessionId });
  }, []);

  const start = useCallback((categoryId?: string, customStartTime?: number) => {
      // If we have an active session, just RESUME it
      if (state.activeSessionId) {
          dispatch({ type: 'START_ACTIVE', payload: { now: Date.now() } });
      } else {
          createSession(categoryId, customStartTime);
      }
  }, [state.activeSessionId, createSession]);

  const pause = useCallback(() => {
      dispatch({ type: 'PAUSE_ACTIVE', payload: { now: Date.now() } });
  }, []);

  const reset = useCallback(() => {
      dispatch({ type: 'RESET_ACTIVE', payload: { now: Date.now() } });
  }, []);

  const setTitle = useCallback((title: string) => {
      dispatch({ type: 'SET_TITLE', payload: title });
  }, []);

  const setCategory = useCallback((categoryId: string) => {
      dispatch({ type: 'SET_CATEGORY', payload: categoryId });
  }, []);

  const toggleSubCategory = useCallback((subCategoryId: string) => {
      dispatch({ type: 'TOGGLE_SUB_CATEGORY', payload: subCategoryId });
  }, []);

  const addMarker = useCallback(() => {
      const activeSession = state.activeSessionId ? state.sessions[state.activeSessionId] : null;
      if (!activeSession) return;

      const now = Date.now();
      const currentDuration = activeSession.accumulated + (activeSession.isRunning && activeSession.startTime ? now - activeSession.startTime : 0);
      const newMarker: TimeMarker = {
          timestamp: now,
          relativeTime: currentDuration,
          label: ''
      };
      dispatch({ type: 'ADD_MARKER', payload: { marker: newMarker } });
  }, [state.activeSessionId, state.sessions]);

  const updateMarker = useCallback((index: number, label: string) => {
      dispatch({ type: 'UPDATE_MARKER', payload: { index, label } });
  }, []);

  const getCurrentDuration = useCallback((sessionId?: string) => {
      const targetId = sessionId || state.activeSessionId;
      if (!targetId) return 0;
      const session = state.sessions[targetId];
      if (!session) return 0;

      if (!session.startTime) return session.accumulated;
      if (session.isRunning) {
          return session.accumulated + (Date.now() - session.startTime);
      }
      return session.accumulated;
  }, [state.sessions, state.activeSessionId]);

  return (
    <TimerContext.Provider value={{
      sessions: state.sessions,
      activeSessionId: state.activeSessionId,
      activeSession: state.activeSessionId ? state.sessions[state.activeSessionId] : undefined,
      createSession,
      switchSession,
      closeSession,
      start,
      pause,
      reset,
      setTitle,
      setCategory,
      toggleSubCategory,
      addMarker,
      updateMarker,
      getCurrentDuration,
      repeatSession,
      resumeSession,
      lastTick
    }}>
      {children}
    </TimerContext.Provider>
  );
};

export const useTimer = () => {
  const context = useContext(TimerContext);
  if (!context) {
    throw new Error('useTimer must be used within a TimerProvider');
  }
  return context;
};
