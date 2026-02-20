
import { Achievement, TimeLog, Category } from '../types';
import { getAllLogs } from './db';
import { translations } from '../translations';
import { UNIT_MINUTES } from '../constants';

const ACHIEVEMENTS_STORAGE_KEY = 'chronos_achievements_unlocked';

export const DEFINITIONS: Achievement[] = [
    {
        id: 'ach_first_step',
        title: 'ach_first_step',
        description: 'ach_first_step_desc',
        icon: '🌱'
    },
    {
        id: 'ach_deep_work',
        title: 'ach_deep_work',
        description: 'ach_deep_work_desc',
        icon: '🌊'
    },
    {
        id: 'ach_consistency',
        title: 'ach_consistency',
        description: 'ach_consistency_desc',
        icon: '🔥'
    },
    {
        id: 'ach_habit',
        title: 'ach_habit',
        description: 'ach_habit_desc',
        icon: '🚀'
    },
    {
        id: 'ach_gardener',
        title: 'ach_gardener',
        description: 'ach_gardener_desc',
        icon: '🌳'
    },
    {
        id: 'ach_master',
        title: 'ach_master',
        description: 'ach_master_desc',
        icon: '👑'
    }
];

// Helper to get localized string
const t = (key: string, lang: 'en' | 'zh'): string => {
    // @ts-ignore
    return translations[lang][key] || key;
};

export const getUnlockedAchievements = (): string[] => {
    try {
        const saved = localStorage.getItem(ACHIEVEMENTS_STORAGE_KEY);
        return saved ? JSON.parse(saved) : [];
    } catch {
        return [];
    }
};

const saveUnlockedAchievements = (ids: string[]) => {
    localStorage.setItem(ACHIEVEMENTS_STORAGE_KEY, JSON.stringify(ids));
};

export const checkNewAchievements = async (categories: Category[]): Promise<Achievement[]> => {
    const logs = await getAllLogs();
    const unlockedIds = new Set(getUnlockedAchievements());
    const newUnlocked: Achievement[] = [];

    // Filter out waste logs and deleted logs
    const validLogs = logs.filter(l => !l.deletedAt);
    const coreLogs = validLogs.filter(l => {
        // Find category type
        const cat = categories.find(c => c.id === l.categoryId);
        return cat?.type === 'CORE' && !l.isWaste;
    });

    const totalCoreMins = coreLogs.reduce((acc, l) => acc + l.duration, 0);
    const totalCoreUnits = totalCoreMins / UNIT_MINUTES;

    // --- Check: First Step ---
    if (!unlockedIds.has('ach_first_step') && validLogs.length > 0) {
        newUnlocked.push(DEFINITIONS.find(d => d.id === 'ach_first_step')!);
    }

    // --- Check: Deep Work (One log > 120m Core) ---
    if (!unlockedIds.has('ach_deep_work')) {
        const hasDeepWork = coreLogs.some(l => l.duration >= 120);
        if (hasDeepWork) newUnlocked.push(DEFINITIONS.find(d => d.id === 'ach_deep_work')!);
    }

    // --- Check: Gardener (10 Units) ---
    if (!unlockedIds.has('ach_gardener') && totalCoreUnits >= 10) {
        newUnlocked.push(DEFINITIONS.find(d => d.id === 'ach_gardener')!);
    }

    // --- Check: Master (100 Units) ---
    if (!unlockedIds.has('ach_master') && totalCoreUnits >= 100) {
        newUnlocked.push(DEFINITIONS.find(d => d.id === 'ach_master')!);
    }

    // --- Check: Consistency (3 Days) & Habit (7 Days) ---
    if (!unlockedIds.has('ach_consistency') || !unlockedIds.has('ach_habit')) {
        // Get unique dates with CORE time
        const dates = [...new Set(coreLogs.map(l => l.dateStr))].sort();
        let maxStreak = 0;
        let currentStreak = 0;
        
        for (let i = 0; i < dates.length; i++) {
            if (i === 0) {
                currentStreak = 1;
            } else {
                const prev = new Date(dates[i-1]);
                const curr = new Date(dates[i]);
                const diffTime = Math.abs(curr.getTime() - prev.getTime());
                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
                
                if (diffDays === 1) {
                    currentStreak++;
                } else {
                    currentStreak = 1;
                }
            }
            maxStreak = Math.max(maxStreak, currentStreak);
        }

        if (!unlockedIds.has('ach_consistency') && maxStreak >= 3) {
            newUnlocked.push(DEFINITIONS.find(d => d.id === 'ach_consistency')!);
        }
        if (!unlockedIds.has('ach_habit') && maxStreak >= 7) {
            newUnlocked.push(DEFINITIONS.find(d => d.id === 'ach_habit')!);
        }
    }

    if (newUnlocked.length > 0) {
        const allIds = [...unlockedIds, ...newUnlocked.map(a => a.id)];
        saveUnlockedAchievements(allIds);
    }

    return newUnlocked;
};
