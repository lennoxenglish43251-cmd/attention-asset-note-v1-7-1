

export type CategoryType = 'CORE' | 'ROUTINE' | 'MAINTENANCE' | 'WASTE' | 'SLEEP';

export type Language = 'en' | 'zh';

export type EnergyLevel = 'high' | 'normal' | 'low';
export type FocusPurity = 'high' | 'normal' | 'low';

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  color: string;
  updatedAt?: number;
  createdAt?: number;
  sortOrder?: number;
}

export interface TimeMarker {
  timestamp: number; // Absolute timestamp
  relativeTime: number; // ms from start
  label: string;
}

export interface TimeLog {
  id: string;
  title: string;
  categoryId: string;
  subCategoryIds?: string[];
  subCategoryId?: string; 
  // New: Fuzzy time allocation for sub-categories { "sub_id": minutes }
  subCategoryDurations?: Record<string, number>;
  startTime: number;
  endTime: number;
  duration: number; // in minutes
  units: number; // Lyubishchev units (200min = 1.0)
  isWaste: boolean;
  wasteReason?: string;
  dateStr: string; // YYYY-MM-DD for indexing
  markers?: TimeMarker[];
  deletedAt?: number; // For Recycle Bin (Soft Delete)
  energyLevel?: EnergyLevel; 
  purity?: FocusPurity; // New: Focus Purity / Depth
  updatedAt?: number; // New: For Smart Sync (Conflict Resolution)
}

// New: Individual Timer Session
export interface TimerSession {
  id: string;
  isRunning: boolean;
  startTime: number | null; // The start time of the *current running segment*
  sessionStartTime: number | null; // When this whole task technically started (for display)
  accumulated: number; // Total ms accumulated before current segment
  title: string;
  categoryId: string;
  subCategoryIds: string[];
  lastTick: number;
  markers: TimeMarker[];
  createdAt: number; // To sort sessions
}

export interface TimerState {
  sessions: Record<string, TimerSession>;
  activeSessionId: string | null;
}

export interface DailyStats {
  date: string;
  totalTime: number; // minutes
  totalUnits: number;
  categoryBreakdown: Record<string, number>;
  wasteTime: number;
}

// --- Memo Types ---

export interface Memo {
    id: string;
    title: string;
    content: string;
    updatedAt: number;
    isDeleted?: boolean; // Soft delete for recycle bin
    attachmentIds?: string[]; // IDs linking to attachment store
}

export interface MemoAttachment {
    id: string;
    memoId: string;
    data: string; // Base64 string
    type: string; // Mime type
    createdAt: number;
    deletedAt?: number; // New: Soft delete for attachments
}

// --- AI Related Types ---

export type AIModelId = 'gemini-2.5-flash' | 'gemini-2.5-pro';

export interface AIConfig {
  apiKey: string;
  model: AIModelId;
  systemPrompt: string;
  coreValues?: string;
}

export interface AnalysisResult {
  id: string;
  timestamp: number;
  score: number;
  summary: string;
  wasteAnalysis: string;
  suggestion: string;
  sentiment?: 'positive' | 'neutral' | 'critical';
  analysisDateRange?: string;
}

// --- Achievement Types ---

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string; // Lucide icon name or Emoji
  unlockedAt?: number;
  isHidden?: boolean; // Secret achievements
}