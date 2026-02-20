
import { AIConfig, AnalysisResult, TimeLog, Language, Category } from '../types';
import { generateUUID } from '../utils';

const BASE_URL = 'https://llmxapi.com/v1beta';
// Fallback key provided by user - Hardcoded for stability
const FALLBACK_KEY = 'sk-OHTZIoAFG3ThHF2eMizWe2v047ElwvgP1pW3tyJgaDaDGkQv';

// Helper to sanitize markdown JSON from AI response
const cleanJSON = (text: string): string => {
    // 1. Locate the outer-most braces to strip conversational introductions
    const firstOpen = text.indexOf('{');
    const lastClose = text.lastIndexOf('}');
    
    if (firstOpen !== -1 && lastClose !== -1 && lastClose > firstOpen) {
        return text.substring(firstOpen, lastClose + 1);
    }

    // 2. Fallback: simple markdown cleanup if braces detection fails (unlikely for valid JSON)
    let cleaned = text.replace(/```json\s*/g, '').replace(/```\s*/g, '');
    cleaned = cleaned.trim();
    return cleaned;
};

export const analyzeTimeLogs = async (
    logs: TimeLog[], 
    config: AIConfig,
    dateRangeStr: string,
    reviewNotes: string | undefined, 
    lang: Language = 'en',
    categories: Category[] // New: Pass categories to resolve real names
): Promise<AnalysisResult> => {
    
    // 1. Data Pre-processing
    const getCat = (id: string) => categories.find(c => c.id === id);

    // Identify "Drift/Waste" and "Growth/Core"
    const wasteLogs = logs.filter(l => l.isWaste || getCat(l.categoryId)?.type === 'WASTE');
    
    const coreLogs = logs.filter(l => {
        const cat = getCat(l.categoryId);
        return cat?.type === 'CORE' && !l.isWaste;
    });

    const totalMins = logs.reduce((acc, l) => acc + l.duration, 0);
    const wasteMins = wasteLogs.reduce((acc, l) => acc + l.duration, 0);
    const coreMins = coreLogs.reduce((acc, l) => acc + l.duration, 0);
    
    // Calculate Asset Quality (Purity weighted)
    // High Purity = 1.0, Normal = 0.7, Low = 0.3, None = 0.5
    const getPurityScore = (l: TimeLog) => {
        if (l.purity === 'high') return 1.0;
        if (l.purity === 'normal') return 0.7;
        if (l.purity === 'low') return 0.3;
        return 0.5;
    };
    
    const qualityWeightedMins = coreLogs.reduce((acc, l) => acc + (l.duration * getPurityScore(l)), 0);
    // Asset Quality Index (0-100)
    const assetQualityScore = coreMins > 0 ? Math.min(100, Math.round((qualityWeightedMins / coreMins) * 100)) : 0;
    
    // 2. Human Readable Log Format
    const logLines = logs.map(l => {
        const time = new Date(l.startTime).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
        const catName = getCat(l.categoryId)?.name || l.categoryId;
        
        const sub = l.subCategoryIds?.length ? `(${l.subCategoryIds.map(sid => {
            const name = getCat(sid)?.name || sid;
            const dur = l.subCategoryDurations?.[sid];
            return dur ? `${name}:${dur}m` : name;
        }).join(', ')})` : '';

        const wasteMark = l.isWaste ? (lang === 'zh' ? '[⚠️被收割]' : '[⚠️Drift]') : '';
        const purityMark = l.purity ? `[Purity:${l.purity.toUpperCase()}]` : ''; 
        
        const title = l.title.length > 25 ? l.title.substring(0, 25) + '..' : l.title;
        return `${time} | ${l.duration.toFixed(0)}m | [${catName}] ${title} ${sub} ${wasteMark} ${purityMark}`;
    });

    // 3. Construct Prompts - ASSET ADVISOR PERSONA
    
    let systemInstruction = '';
    let userPrompt = '';

    const commonPhilosophy = `
[CORE PHILOSOPHY: ATTENTION ASSETS]
1. **Attention > Time > Money**: Time passes automatically. You can only manage your ATTENTION.
2. **Investment vs. Drift**:
   - "Growth/Core": High-yield investment.
   - "Connection": Investment in happiness/relationships (True Love).
   - "Sustain": Maintenance costs (Sleep, Commute).
   - "Drift/Waste": Being harvested by algorithms, gossip, or worry. (Liability).
3. **Purity Matters**: 1 hour of "Deep Focus" > 3 hours of "Distracted Work".
4. **Goal**: Maximize "Asset Quality" (High Purity Growth) and minimize "Drift".
`;

    if (lang === 'zh') {
        // --- CHINESE PROMPT ---
        systemInstruction = `你是一位智慧、理性且富有洞察力的“个人注意力资产顾问”。
${commonPhilosophy}
[你的角色]
不要像个考勤员一样盯着时间，要像个投资顾问一样分析“注意力投射的回报”。
指出用户把最宝贵的资产（注意力）投到了哪里。
如果是“凑热闹”、“随大流”或“操闲心”，请温和地指出这是“被收割”。
肯定“真爱”和“成长”的投入。

[用户价值观]
"${config.coreValues || '拒绝平庸，追求复利。'}"`;

        userPrompt = `
[输出要求]
请全程使用【中文】回答。
请直接输出纯 JSON 对象。

[本期备注]
"${reviewNotes || '无。'}"

[资产审计数据]
- 审计范围: ${dateRangeStr}
- 总资产(时长): ${totalMins.toFixed(0)}分钟
- 成长资产(Core): ${coreMins.toFixed(0)}分钟
- 资产流失(Drift): ${wasteMins.toFixed(0)}分钟
- 资产质量指数(Purity Score): ${assetQualityScore}/100

[资产流水]
${logLines.join('\n')}

[输出 JSON 格式]
{
  "score": number, // 0-100 基于“成长资产”的占比和“纯度”打分。
  "summary": "string", // 150字以内。像李笑来一样说话。分析注意力是否产生了复利？是否被廉价收割？
  "wasteAnalysis": "string", // 分析“流失/漂移”的原因。是主动休息（这是必要的），还是被算法/情绪劫持？
  "suggestion": "string" // 2-3条具体的行动建议，如何提高“专注纯度”或减少“漂移”。
}`;

    } else {
        // --- ENGLISH PROMPT ---
        systemInstruction = `You are a wise and rational "Attention Asset Advisor".
${commonPhilosophy}
[YOUR ROLE]
Do not act like a timekeeper. Act like an Investment Advisor for Attention.
Analyze where the user projected their most valuable asset.
Point out "Drift" (Gossip, Algorithms, Worrying) as "Being Harvested".
Celebrate investments in "Growth" and "Connection".

[USER VALUES]
"${config.coreValues || 'Reject mediocrity, seek compound interest.'}"`;

        userPrompt = `
[OUTPUT LANGUAGE]
Respond strictly in English.
Output ONLY raw JSON.

[USER NOTES]
"${reviewNotes || 'None.'}"

[ASSET AUDIT]
- Range: ${dateRangeStr}
- Total Asset: ${totalMins.toFixed(0)}m
- Growth Asset (Core): ${coreMins.toFixed(0)}m
- Leaked Asset (Drift): ${wasteMins.toFixed(0)}m
- Asset Quality (Purity): ${assetQualityScore}/100

[LOGS]
${logLines.join('\n')}

[OUTPUT JSON]
{
  "score": number, // 0-100 based on Growth allocation and Purity.
  "summary": "string", // <150 words. Analyze if attention generated compound interest or was harvested cheapily.
  "wasteAnalysis": "string", // Analyze "Drift". Was it necessary rest or algorithm hijacking?
  "suggestion": "string" // 2-3 actionable steps to increase Purity or reduce Drift.
}`;
    }

    // 4. Setup API
    const userKey = config.apiKey?.trim();
    const envKey = (import.meta as any).env?.VITE_API_KEY;
    const effectiveKey = userKey || envKey || FALLBACK_KEY;
    const model = config.model || 'gemini-2.5-flash';
    
    const url = `${BASE_URL}/models/${model}:generateContent?key=${effectiveKey}`;

    console.log(`[AI] Audit Request: ${model} (${lang})`);

    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{
                    parts: [{ text: systemInstruction + "\n\n" + userPrompt }]
                }],
                generationConfig: {
                    responseMimeType: "application/json"
                }
            })
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`API Error ${response.status}: ${errorText}`);
        }

        const data = await response.json();
        const rawContent = data.candidates?.[0]?.content?.parts?.[0]?.text;
        
        if (!rawContent) throw new Error("No content received from AI.");

        const cleanedContent = cleanJSON(rawContent);
        const result = JSON.parse(cleanedContent) as AnalysisResult;
        
        return {
            id: generateUUID(),
            timestamp: Date.now(),   
            score: typeof result.score === 'number' ? result.score : 0,
            summary: result.summary || 'No summary.',
            wasteAnalysis: result.wasteAnalysis || 'No analysis.',
            suggestion: result.suggestion || 'Keep tracking.',
            analysisDateRange: dateRangeStr
        };

    } catch (error: any) {
        console.error("AI Analysis Failed:", error);
        throw error;
    }
};
