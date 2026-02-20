
import { Category } from './types';

export const DEFAULT_CATEGORIES: Category[] = [
  // 1. 长期成长 (Growth)
  { id: 'c_growth', name: '长期成长/技能（非平庸）', type: 'CORE', color: '#3b82f6', sortOrder: 0 },

  // 2. 创造产出 (Creation)
  { id: 'c_creation', name: '创造/产出（非平庸）', type: 'CORE', color: '#6366f1', sortOrder: 1 },

  // 3. 真爱投入 (Connection) - 原 ROUTINE
  { id: 'c_connection', name: '真爱投入', type: 'ROUTINE', color: '#fdc700', sortOrder: 2 },

  // 4. 生存/社交 (Sustain)
  { id: 'c_sustain', name: '生话日常琐碎/社交', type: 'MAINTENANCE', color: '#10b981', sortOrder: 3 },

  // 5. 休息 (Rest)
  { id: 'c_rest', name: '主动休息/恢复', type: 'MAINTENANCE', color: '#84cc16', sortOrder: 4 },

  // 6. 被收割 (Drift/Waste)
  { id: 'c_drift', name: '被收割', type: 'WASTE', color: '#ef4444', sortOrder: 5 },

  // 7. 用户自定义分类 (Included as requested defaults)
  { id: 'custom_1768192677192', name: '铺路', type: 'CORE', color: '#52d6fc', sortOrder: 6 },
  { id: 'custom_1768192701172', name: '修正/维护系统/改错', type: 'CORE', color: '#474747', sortOrder: 7 },
  { id: 'custom_1768192842857', name: 'Binance', type: 'CORE', color: '#fff76b', sortOrder: 8 },

  // 8. 未定义
  { id: 'c_undefined', name: '未定义', type: 'MAINTENANCE', color: '#94a3b8', sortOrder: 9 }
];

// Lyubishchev Constants (Retained as "Focus Units")
export const UNIT_MINUTES = 200; // 1 Unit = 200 mins
export const SUB_UNIT_MINUTES = 100; // 0.5 Unit = 100 mins

export const COMMON_WASTE_REASONS = [
  "Doomscrolling (Algorithm)", // 被算法收割
  "Gossip/Spectating", // 凑热闹
  "Blind Conformity", // 随大流
  "Unnecessary Worry", // 操闲心
  "Context Switching" // 频繁切换
];

export const DB_NAME = 'ChronosDB';
export const DB_VERSION = 4; // BUMP VERSION FOR TOMBSTONES
export const STORE_LOGS = 'logs';
export const STORE_MEMOS = 'memos';
export const STORE_MEMO_ATTACHMENTS = 'memo_attachments';
export const STORE_DELETED = 'deleted_ids'; // NEW STORE
