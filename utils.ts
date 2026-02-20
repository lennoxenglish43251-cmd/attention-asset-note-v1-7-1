
export const getLocalDateStr = (d?: Date | number): string => {
  const date = d ? new Date(d) : new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const formatDateDisplay = (dateStr: string, lang: 'en' | 'zh'): string => {
  const date = new Date(dateStr);
  if (lang === 'zh') {
    return `${date.getMonth() + 1}月${date.getDate()}日`;
  }
  return `${date.getMonth() + 1}/${date.getDate()}`;
};

export const formatDateWithWeekday = (lang: 'en' | 'zh'): string => {
  const date = new Date();
  if (lang === 'zh') {
    const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
    return `${date.getMonth() + 1}月${date.getDate()}日 星期${weekdays[date.getDay()]}`;
  }
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', weekday: 'long' });
};

export const getDateRange = (type: 'day' | 'week' | 'month' | 'quarter' | 'year', customDate?: string, offset: number = 0) => {
  // 1. Day View (Custom Date or Offset from Today)
  if (type === 'day') {
      if (customDate) return { startStr: customDate, endStr: customDate };
      const d = new Date();
      d.setDate(d.getDate() + offset);
      const str = getLocalDateStr(d);
      return { startStr: str, endStr: str };
  }

  const now = new Date();
  // Reset to start of current day to avoid time drift issues
  now.setHours(0, 0, 0, 0);

  let start = new Date(now);
  let end = new Date(now);

  if (type === 'week') {
      // Logic: Align to Monday. 
      // Current day of week (0=Sun, 1=Mon... 6=Sat)
      // We want Mon=0, Sun=6 for calculation ease if we assume ISO week, 
      // but let's stick to standard JS: Sun=0.
      // Let's assume Week starts on Monday.
      const day = start.getDay(); 
      const diff = start.getDate() - day + (day === 0 ? -6 : 1); // adjust when day is sunday
      
      start.setDate(diff + (offset * 7)); // Move to Monday of the target week
      end = new Date(start);
      end.setDate(start.getDate() + 6); // End on Sunday
  } 
  else if (type === 'month') {
      start.setDate(1);
      start.setMonth(start.getMonth() + offset);
      
      end = new Date(start);
      end.setMonth(start.getMonth() + 1);
      end.setDate(0); // Last day of previous month (which is the target month)
  } 
  else if (type === 'quarter') {
      // Get current quarter start month (0, 3, 6, 9)
      const currentQuarterMonth = Math.floor(start.getMonth() / 3) * 3;
      start.setDate(1);
      start.setMonth(currentQuarterMonth + (offset * 3));
      
      end = new Date(start);
      end.setMonth(start.getMonth() + 3);
      end.setDate(0);
  } 
  else if (type === 'year') {
      start.setFullYear(start.getFullYear() + offset);
      start.setMonth(0, 1); // Jan 1st
      
      end = new Date(start);
      end.setFullYear(start.getFullYear() + 1);
      end.setMonth(0, 0); // Dec 31st
  }
  
  return {
      startStr: getLocalDateStr(start),
      endStr: getLocalDateStr(end)
  };
};

export const addDays = (dateStr: string, days: number): string => {
  const date = new Date(dateStr);
  date.setDate(date.getDate() + days);
  return getLocalDateStr(date);
};

export const generateUUID = (): string => {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        var r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
};