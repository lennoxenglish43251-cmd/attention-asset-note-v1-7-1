
import React, { createContext, useContext, useState, useEffect } from 'react';
import { Category } from '../types';
import { DEFAULT_CATEGORIES } from '../constants';
import { useLanguage } from './LanguageContext';
import { translations } from '../translations';
import { saveDeletedId } from '../services/db';

interface CategoryContextType {
  categories: Category[];
  updateCategory: (id: string, updates: Partial<Category>) => void;
  addCategory: () => void;
  deleteCategory: (id: string) => void;
  moveCategory: (id: string, direction: 'up' | 'down') => void;
  resetCategories: () => void;
  saveAsUserPreset: () => void;
  importCategories: (newCats: Category[]) => void;
}

const CategoryContext = createContext<CategoryContextType | undefined>(undefined);

const STORAGE_KEY = 'chronos_categories_custom';
const PRESET_KEY = 'chronos_categories_preset';

export const CategoryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [categories, setCategories] = useState<Category[]>([]);
  const { t, language } = useLanguage();

  // Migration helper: ensure all categories have sortOrder/timestamps for smart sync
  const migrateCategories = (cats: Category[]): Category[] => {
    return cats.map((cat, index) => ({
      ...cat,
      sortOrder: cat.sortOrder ?? index,
      createdAt: cat.createdAt ?? 0,
      updatedAt: cat.updatedAt ?? 0,
    }));
  };

  // Helper to get localized defaults
  const getLocalizedDefaults = () => {
    return DEFAULT_CATEGORIES.map(cat => ({
        ...cat,
        name: t(cat.id) !== cat.id ? t(cat.id) : cat.name
    }));
  };

  // Initialize categories (with migration for legacy data)
  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
           setCategories(migrateCategories(parsed));
           return;
        }
      } catch (e) {
        console.error("Failed to load custom categories", e);
      }
    }

    // Fallback
    setCategories(migrateCategories(getLocalizedDefaults()));
  }, []);

  // SMART TRANSLATION LOGIC
  // When language changes, check if categories are using default names.
  // If yes -> update to new language.
  // If no (custom name) -> leave alone.
  useEffect(() => {
      setCategories(prevCats => {
          return prevCats.map(cat => {
              // 1. Check if this is a system category
              const isSystemCat = DEFAULT_CATEGORIES.some(dc => dc.id === cat.id);
              if (!isSystemCat) return cat;

              // 2. Check if current name matches ANY known translation for this ID
              // (This determines if the user has kept the default name)
              const enName = (translations.en as any)[cat.id];
              const zhName = (translations.zh as any)[cat.id];

              if (cat.name === enName || cat.name === zhName) {
                  // It matches a default name, so we update it to the CURRENT language
                  const newName = t(cat.id);
                  // Only update if actually different to avoid render loops (though setCategories handles strict eq)
                  if (newName !== cat.name) {
                      return { ...cat, name: newName };
                  }
              }

              // Otherwise, preserve user customization
              return cat;
          });
      });
  }, [language, t]);

  // Persistence
  useEffect(() => {
    if (categories.length > 0) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(categories));
    }
  }, [categories]);

  const updateCategory = (id: string, updates: Partial<Category>) => {
    setCategories(prev => prev.map(cat =>
      cat.id === id ? { ...cat, ...updates, updatedAt: Date.now() } : cat
    ));
  };

  const addCategory = () => {
    const now = Date.now();
    const newId = `custom_${now}`;
    setCategories(prev => {
        const maxOrder = prev.reduce((max, c) => Math.max(max, c.sortOrder ?? 0), -1);
        const newCategory: Category = {
            id: newId,
            name: language === 'zh' ? '新分类' : 'New Category',
            type: 'CORE',
            color: '#94a3b8',
            sortOrder: maxOrder + 1,
            createdAt: now,
            updatedAt: now,
        };
        return [...prev, newCategory];
    });
  };

  const deleteCategory = (id: string) => {
    // Write tombstone to DB so Sync knows it's dead
    saveDeletedId(id).catch(e => console.error("Failed to save category tombstone", e));

    setCategories(prev => {
        if (prev.length <= 1) return prev; 
        return prev.filter(c => c.id !== id);
    });
  };

  const moveCategory = (id: string, direction: 'up' | 'down') => {
      setCategories(prev => {
          const index = prev.findIndex(c => c.id === id);
          if (index === -1) return prev;

          const newCategories = [...prev];
          const now = Date.now();
          if (direction === 'up' && index > 0) {
              [newCategories[index], newCategories[index - 1]] = [newCategories[index - 1], newCategories[index]];
              // Update sortOrder and updatedAt for both swapped items
              newCategories[index] = { ...newCategories[index], sortOrder: index, updatedAt: now };
              newCategories[index - 1] = { ...newCategories[index - 1], sortOrder: index - 1, updatedAt: now };
          } else if (direction === 'down' && index < newCategories.length - 1) {
              [newCategories[index], newCategories[index + 1]] = [newCategories[index + 1], newCategories[index]];
              newCategories[index] = { ...newCategories[index], sortOrder: index, updatedAt: now };
              newCategories[index + 1] = { ...newCategories[index + 1], sortOrder: index + 1, updatedAt: now };
          }
          return newCategories;
      });
  };

  const saveAsUserPreset = () => {
      localStorage.setItem(PRESET_KEY, JSON.stringify(categories));
  };

  const resetCategories = () => {
    // Try to load user preset first
    const preset = localStorage.getItem(PRESET_KEY);
    if (preset) {
        try {
            const parsed = JSON.parse(preset);
            if (Array.isArray(parsed) && parsed.length > 0) {
                setCategories(parsed);
                // Also update the active storage so it persists after reload
                localStorage.setItem(STORAGE_KEY, preset);
                return;
            }
        } catch (e) {
            console.error("Failed to load preset", e);
        }
    }
    
    // Fallback to system defaults
    const defaults = getLocalizedDefaults();
    setCategories(defaults);
    localStorage.removeItem(STORAGE_KEY);
  };

  const importCategories = (newCats: Category[]) => {
      if (Array.isArray(newCats) && newCats.length > 0) {
          const migrated = migrateCategories(newCats);
          const sorted = [...migrated].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
          setCategories(sorted);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(sorted));
      }
  };

  return (
    <CategoryContext.Provider value={{ categories, updateCategory, addCategory, deleteCategory, moveCategory, resetCategories, saveAsUserPreset, importCategories }}>
      {children}
    </CategoryContext.Provider>
  );
};

export const useCategories = () => {
  const context = useContext(CategoryContext);
  if (!context) {
    throw new Error('useCategories must be used within a CategoryProvider');
  }
  return context;
};
