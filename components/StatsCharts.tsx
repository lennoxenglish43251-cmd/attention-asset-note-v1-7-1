
import React, { useRef, useLayoutEffect } from 'react';
import { BarChart, Bar, Line, ComposedChart, XAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { useLanguage } from '../contexts/LanguageContext';
import { Maximize2 } from 'lucide-react';
import { Category } from '../types';

// --- Interfaces ---

export interface ChartDataPoint {
  name: string;
  value: number;
  color?: string;
}

interface DistributionChartProps {
  data: ChartDataPoint[];
  centerLabel?: string; // New: Localized label
}

interface TrendChartProps {
  // Data now allows dynamic keys for categories (e.g., c_growth: 2.5)
  data: ({ date: string; units: number } & Record<string, any>)[];
  granularity?: 'day' | 'week' | 'month' | 'quarter' | 'year';
  onExpand?: () => void;
  showBar?: boolean;
  showLine?: boolean;
  isStacked?: boolean; // New toggle
  categories?: Category[]; // Needed for color and order
  isFullscreen?: boolean; // New: Optimize for fullscreen
}

interface EnergyChartProps {
    data: { hour: number; minutes: number }[];
}

interface HeatmapProps {
    data: { date: string; value: number }[]; // YYYY-MM-DD, minutes
    color: string;
}

// --- Helper Functions for Pie Chart ---

function getCoordinatesForPercent(percent: number) {
  const x = Math.cos(2 * Math.PI * percent);
  const y = Math.sin(2 * Math.PI * percent);
  return [x, y];
}

const PieSlice: React.FC<{
  startPercent: number;
  endPercent: number;
  color: string;
  radius?: number;
}> = ({ startPercent, endPercent, color, radius = 1 }) => {
  const [startX, startY] = getCoordinatesForPercent(startPercent);
  const [endX, endY] = getCoordinatesForPercent(endPercent);
  const largeArcFlag = endPercent - startPercent > 0.5 ? 1 : 0;

  const pathData = [
    `M 0 0`,
    `L ${startX * radius} ${startY * radius}`,
    `A ${radius} ${radius} 0 ${largeArcFlag} 1 ${endX * radius} ${endY * radius}`,
    `L 0 0`,
  ].join(' ');

  return <path d={pathData} fill={color} stroke="white" strokeWidth="0.02" />;
};

// --- Custom Tooltip Component (Fixes Duplicate Issue) ---
const CustomTooltip = ({ active, payload, label, isStacked, categories }: any) => {
    const { t } = useLanguage();
    
    if (active && payload && payload.length) {
        // Find the 'units' payload which represents the total (Line chart usually carries this or the main bar)
        // In stacked mode, we iterate all payloads.
        
        // Find total units (usually from the Line or summing up)
        const totalUnitPayload = payload.find((p: any) => p.dataKey === 'units');
        const totalVal = totalUnitPayload ? totalUnitPayload.value : 0;

        return (
            <div className="bg-white p-3 rounded-xl shadow-lg border border-gray-100 z-50 min-w-[120px]">
                <div className="text-[10px] font-bold text-slate-400 mb-2">{label}</div>
                
                {/* Total */}
                <div className="flex items-center gap-2 mb-2 pb-2 border-b border-gray-50">
                    <div className="w-2 h-2 rounded-full bg-slate-800"></div>
                    <span className="text-xs font-bold text-slate-700">
                        {t('totalDuration')}: <span className="font-mono">{Number(totalVal).toFixed(2)}</span>
                    </span>
                </div>

                {/* Stacked Details */}
                {isStacked && categories && (
                    <div className="flex flex-col gap-1">
                        {payload.map((entry: any) => {
                            // Skip the 'units' line and ensure we only show categories with value > 0
                            if (entry.dataKey === 'units' || entry.value <= 0) return null;
                            const cat = categories.find((c: any) => c.id === entry.dataKey);
                            if (!cat) return null;

                            return (
                                <div key={entry.dataKey} className="flex items-center justify-between gap-3 text-[10px]">
                                    <div className="flex items-center gap-1.5">
                                        <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: entry.color }}></div>
                                        <span className="text-gray-500 max-w-[80px] truncate">{cat.name}</span>
                                    </div>
                                    <span className="font-mono font-bold text-slate-600">{Number(entry.value).toFixed(2)}</span>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        );
    }
    return null;
};

// --- Components ---

export const DistributionChart: React.FC<DistributionChartProps> = ({ data, centerLabel = 'Hours' }) => {
  const total = data.reduce((sum, item) => sum + item.value, 0);

  if (total === 0) {
    return (
      <div className="h-64 w-full flex flex-col items-center justify-center text-gray-300">
        <div className="w-32 h-32 rounded-full border-4 border-gray-100 flex items-center justify-center mb-2">
          <span className="text-[10px] font-bold">NO DATA</span>
        </div>
      </div>
    );
  }

  let currentPercent = 0;

  return (
    <div className="w-full flex flex-col items-center justify-center">
      {/* 
          Fixed Height Container for the Chart Graphic 
          shrink-0 ensures it never gets smaller regardless of legend size
      */}
      <div className="w-full h-64 relative shrink-0">
        <svg
          viewBox="-1.2 -1.2 2.4 2.4"
          className="w-full h-full"
          style={{ transform: 'rotate(-90deg)' }}
        >
          {data.map((item, index) => {
            const percent = item.value / total;
            const start = currentPercent;
            currentPercent += percent;
            return (
              <PieSlice
                key={index}
                startPercent={start}
                endPercent={currentPercent}
                color={item.color || '#ccc'}
                radius={1}
              />
            );
          })}
          {/* Inner Circle for Donut Effect */}
          <circle cx="0" cy="0" r="0.6" fill="white" />
        </svg>
        
        {/* Center Text */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
             <span className="text-2xl font-black text-slate-800 tracking-tighter">{(total / 60).toFixed(1)}</span>
             <span className="text-[10px] font-bold text-gray-400 uppercase">{centerLabel}</span>
        </div>
      </div>

      {/* Legend Container - Flows naturally below */}
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-3 mt-6 px-2 w-full border-t border-gray-50 pt-6">
        {data.map((item, idx) => (
          <div key={idx} className="flex items-center gap-1.5 bg-gray-50 px-2 py-1 rounded-lg border border-gray-100">
            <div
              className="w-2.5 h-2.5 rounded-full shadow-sm shrink-0"
              style={{ backgroundColor: item.color }}
            />
            <span className="text-[10px] font-bold text-slate-600 truncate max-w-[100px]">
              {item.name}
            </span>
            <span className="text-[10px] text-gray-400 font-mono ml-1">
              {Math.round((item.value / total) * 100)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const TrendChart: React.FC<TrendChartProps> = ({ 
    data, 
    granularity = 'day', 
    onExpand,
    showBar = true,
    showLine = true,
    isStacked = false,
    categories = [],
    isFullscreen = false
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
      // Logic: If content is wider than container (overflowing), scroll to end.
      if (scrollRef.current) {
          const { scrollWidth, clientWidth } = scrollRef.current;
          if (scrollWidth > clientWidth) {
              scrollRef.current.scrollLeft = scrollWidth;
          }
      }
  }, [data, isFullscreen]); // Add isFullscreen to deps to adjust when expanding

  if (!data || data.length === 0) {
    return <div className="h-64 w-full flex items-center justify-center text-gray-300 text-xs">No Data</div>;
  }

  // Calculate width logic:
  const isWide = granularity === 'week' || granularity === 'month' || granularity === 'quarter' || granularity === 'year';
  // Increase bar width in fullscreen to ensure better scrollability and visibility
  const barWidth = isWide ? (isFullscreen ? 80 : 60) : (isFullscreen ? 50 : 35);
  const minContentWidth = data.length * barWidth;

  return (
    <div className="w-full h-full flex flex-col relative rounded-2xl">
        {/* Force remove outline from Recharts wrapper */}
        <style>{`
            .recharts-wrapper { outline: none !important; }
            .recharts-surface { outline: none !important; }
            *:focus { outline: none !important; } 
        `}</style>

        {onExpand && (
            <button 
                onClick={onExpand}
                className="absolute top-0 right-0 z-10 p-2 text-gray-400 hover:text-indigo-600 bg-white/50 backdrop-blur-sm rounded-bl-xl transition-all"
            >
                <Maximize2 size={16} />
            </button>
        )}

       <div 
            ref={scrollRef} 
            // REMOVED 'scroll-smooth' because it can interfere with touch drag feel on some devices
            // ADDED touch-action: pan-x via style to explicitely allow horizontal scrolling (which is element's x-axis)
            className="flex-1 overflow-x-auto no-scrollbar relative w-full h-full"
            style={{ touchAction: 'pan-x' }}
       >
           <div 
                style={{ 
                    // KEY CHANGE: minWidth 100% ensures it fills space when data is small.
                    // width is set to calculation to force scroll when data is large.
                    minWidth: '100%', 
                    width: `${minContentWidth}px`, 
                    height: '100%', 
                    minHeight: '200px'
                }} 
                className="relative px-2"
           >
                <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={data} margin={{ top: 20, right: 0, left: -20, bottom: 0 }}>
                        <defs>
                            <linearGradient id="colorUnits" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.8}/>
                                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.2}/>
                            </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        {/* 
                            KEY FIX: XAxis padding prevents the first and last bars/lines from being cut off. 
                            'gap' ensures ticks don't overlap.
                        */}
                        <XAxis 
                            dataKey="date" 
                            axisLine={false} 
                            tickLine={false} 
                            tick={{ fontSize: isFullscreen ? 11 : 9, fill: '#94a3b8', fontWeight: 'bold' }}
                            interval={granularity === 'day' ? (isFullscreen ? 1 : 2) : 0} 
                            dy={10}
                            padding={{ left: 20, right: 20 }}
                        />
                        <Tooltip 
                            content={<CustomTooltip isStacked={isStacked} categories={categories} />} 
                            cursor={false} 
                            allowEscapeViewBox={{ x: true, y: true }}
                        />
                        
                        {showBar && (
                            !isStacked ? (
                                // ORIGINAL: Single Blue Gradient Bar
                                <Bar 
                                    dataKey="units" 
                                    fill="url(#colorUnits)" 
                                    barSize={isWide ? (isFullscreen ? 50 : 40) : (isFullscreen ? 30 : 20)} 
                                    radius={[4, 4, 0, 0]}
                                    activeBar={{ fill: '#6366f1', strokeWidth: 0 }}
                                />
                            ) : (
                                // NEW: Stacked Bar based on Categories
                                categories.map((cat, index) => {
                                    return (
                                        <Bar 
                                            key={cat.id}
                                            dataKey={cat.id}
                                            stackId="a"
                                            fill={cat.color}
                                            barSize={isWide ? (isFullscreen ? 50 : 40) : (isFullscreen ? 30 : 20)}
                                            radius={[0, 0, 0, 0]} 
                                            stroke="white" 
                                            strokeWidth={1}
                                        />
                                    );
                                })
                            )
                        )}
                        
                        {showLine && (
                            <Line 
                                type="monotone" 
                                dataKey="units" 
                                stroke={isStacked ? "#1e293b" : "#6366f1"} 
                                strokeWidth={3}
                                dot={{ r: 2, fill: isStacked ? "#1e293b" : "#6366f1", strokeWidth: 0 }}
                                activeDot={{ r: 6, stroke: '#e0e7ff', strokeWidth: 3 }}
                            />
                        )}
                    </ComposedChart>
                </ResponsiveContainer>
           </div>
       </div>
    </div>
  );
};

export const ContributionHeatmap: React.FC<HeatmapProps> = ({ data, color }) => {
    const { t } = useLanguage();
    // Generate dates for the last 365 days
    const today = new Date();
    const dates: string[] = [];
    for (let i = 0; i < 365; i++) {
        const d = new Date(today);
        d.setDate(today.getDate() - (364 - i));
        dates.push(d.toISOString().split('T')[0]);
    }

    const valueMap = new Map<string, number>(data.map(d => [d.date, d.value] as [string, number]));
    const MAX_MINS = 600;

    // --- FIX: AUTO SCROLL TO END (TODAY) ---
    const scrollContainerRef = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollLeft = scrollContainerRef.current.scrollWidth;
        }
    }, [data]);

    return (
        <div ref={scrollContainerRef} className="w-full overflow-x-auto no-scrollbar pb-2 scroll-smooth">
            {/* 
                min-w-max wrapper ensures the labels AND the grid scale together.
                If grid is wider than screen, labels will align with grid edges.
            */}
            <div className="min-w-max pb-1">
                <div className="flex gap-[2px]">
                    {/* We create columns of weeks. 53 columns x 7 rows. */}
                    {Array.from({ length: 53 }).map((_, colIndex) => (
                        <div key={colIndex} className="flex flex-col gap-[2px]">
                            {Array.from({ length: 7 }).map((_, rowIndex) => {
                                const dayIndex = colIndex * 7 + rowIndex;
                                if (dayIndex >= dates.length) return null;
                                
                                const dateStr = dates[dayIndex];
                                const val = valueMap.get(dateStr) || 0;
                                
                                const opacity = Math.min(1, Math.max(0.1, val / MAX_MINS));
                                const bgColor = val > 0 ? color : '#f1f5f9'; 
                                
                                return (
                                    <div 
                                        key={dateStr}
                                        className="w-2.5 h-2.5 rounded-[2px]"
                                        style={{ 
                                            backgroundColor: bgColor, 
                                            opacity: val > 0 ? 0.3 + (opacity * 0.7) : 1 
                                        }}
                                        title={`${dateStr}: ${val} mins`}
                                    />
                                );
                            })}
                        </div>
                    ))}
                </div>
                {/* Labels INSIDE the min-w-max container ensures they stick to the grid boundaries */}
                <div className="flex justify-between text-[9px] text-gray-400 mt-2 px-0.5 w-full">
                    <span>{t('oneYearAgo')}</span>
                    <span>{t('today')}</span>
                </div>
            </div>
        </div>
    );
};

export const EnergyBarChart: React.FC<EnergyChartProps> = ({ data }) => {
    if (!data || data.length === 0) return <div className="text-center text-gray-300 text-xs py-10">No Energy Data</div>;

    return (
        <ResponsiveContainer width="100%" height={160}>
            <BarChart data={data}>
                <XAxis 
                    dataKey="hour" 
                    tick={{fontSize: 10}} 
                    interval={3} 
                    axisLine={false}
                    tickLine={false}
                />
                <Tooltip 
                    cursor={{fill: '#f8fafc'}}
                    contentStyle={{borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}}
                    labelStyle={{fontSize: '10px', color: '#64748b', fontWeight: 'bold'}}
                    itemStyle={{fontSize: '12px', color: '#16a34a', fontWeight: 'bold'}}
                />
                <Bar dataKey="minutes" fill="#4ade80" radius={[4, 4, 0, 0]} />
            </BarChart>
        </ResponsiveContainer>
    );
};
