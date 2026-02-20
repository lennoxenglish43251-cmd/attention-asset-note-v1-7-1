
import { TimeLog, Category } from '../types';
import { getLocalDateStr } from '../utils';

export const generateLLMReport = (logs: TimeLog[], categories: Category[], rangeLabel: string): string => {
    // 1. Sort logs chronologically to tell a story
    const sortedLogs = [...logs].sort((a, b) => a.startTime - b.startTime);

    let output = `[CHRONOS TIME LOG EXPORT]\n`;
    output += `Range: ${rangeLabel}\n`;
    output += `Generated: ${new Date().toISOString()}\n`;
    output += `Note: This dataset describes user attention allocation. Format: Start - End (Duration) | [Category] Title\n\n`;

    let currentDate = '';

    sortedLogs.forEach(log => {
        // Date Header
        if (log.dateStr !== currentDate) {
            output += `\n=== ${log.dateStr} ===\n`;
            currentDate = log.dateStr;
        }

        // Time Formatting
        const start = new Date(log.startTime);
        const end = new Date(log.endTime);
        const startStr = start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
        const endStr = end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
        
        // Category Resolution
        const cat = categories.find(c => c.id === log.categoryId);
        const catName = cat ? cat.name : log.categoryId;

        // Tags / Subcategories
        let tags = '';
        if (log.subCategoryIds && log.subCategoryIds.length > 0) {
            const tagNames = log.subCategoryIds.map(sid => {
                const sCat = categories.find(c => c.id === sid);
                return sCat ? sCat.name : sid;
            });
            tags = ` {Tags: ${tagNames.join(', ')}}`;
        }

        // Clean Title (remove newlines for single-line format)
        const cleanTitle = (log.title || 'Untitled').replace(/[\r\n]+/g, ' ');

        // Meta flags
        const wasteFlag = log.isWaste ? ' [WASTE]' : '';
        const energyFlag = log.energyLevel ? ` [Energy: ${log.energyLevel}]` : '';
        const purityFlag = log.purity ? ` [Purity: ${log.purity}]` : '';

        // Construct Line
        // Format: 09:00 - 10:00 (60m) | [Work] Coding Feature {Tags: React} [Energy: high]
        output += `${startStr} - ${endStr} (${log.duration.toFixed(0)}m) | [${catName}] ${cleanTitle}${tags}${wasteFlag}${energyFlag}${purityFlag}\n`;
    });

    return output;
};
