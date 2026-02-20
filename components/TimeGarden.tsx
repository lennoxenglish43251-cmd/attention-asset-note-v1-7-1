


import React from 'react';
import { TimeLog } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { UNIT_MINUTES } from '../constants';
import { Cloud, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useCategories } from '../contexts/CategoryContext';

interface TimeGardenProps {
    logs: TimeLog[];
    variant?: 'card' | 'full'; 
    totalMins?: number;
    label?: string;
    onPlantClick?: (plant: PlantType) => void;
}

export interface PlantType {
    id: string;
    type: 'oak' | 'pine' | 'shrub' | 'sprout';
    scale: number; 
    delay: number;
    label: string;
    gx: number;
    gy: number;
}

// --- ISOMETRIC CONSTANTS ---
const TILE_WIDTH = 64; 
const TILE_HEIGHT = 32;
const BLOCK_DEPTH = 8; 

const TimeGarden: React.FC<TimeGardenProps> = ({ logs, variant = 'card', totalMins = 0, label = '', onPlantClick }) => {
    const { t } = useLanguage();
    const navigate = useNavigate();
    const { categories } = useCategories();

    const generateGardenData = () => {
        const items: Omit<PlantType, 'gx'|'gy'>[] = [];
        let delayCounter = 0;
        
        // --- NEW LOGIC: ASSET BASED PLANTING ---
        // 1. Oak (Ancient Tree): Requires 5 Units (1000m) of HIGH PURITY GROWTH Asset.
        // 2. Pine (Evergreen): Requires 1 Unit (200m) of CORE (Growth) Asset (Any Purity).
        // 3. Shrub: Requires 60m of CORE OR ROUTINE (Connection) Asset.
        // 4. Sprout: Leftovers.

        let highPurityGrowthMins = 0;
        let normalGrowthMins = 0;
        let connectionMins = 0;

        logs.forEach(l => {
            if (l.isWaste) return; // Drift doesn't grow anything (or maybe weeds later)
            
            const cat = categories.find(c => c.id === l.categoryId);
            if (!cat) return;

            if (cat.type === 'CORE') {
                if (l.purity === 'high') {
                    highPurityGrowthMins += l.duration;
                } else {
                    normalGrowthMins += l.duration;
                }
            } else if (cat.type === 'ROUTINE' || cat.type === 'MAINTENANCE') {
                connectionMins += l.duration;
            }
        });

        const OAK_COST = 5 * UNIT_MINUTES;
        const PINE_COST = 1 * UNIT_MINUTES;
        const SHRUB_COST = 60;

        // Calculate Yield
        const oaks = Math.floor(highPurityGrowthMins / OAK_COST);
        // Residual high purity flows into normal pool for Pines
        normalGrowthMins += (highPurityGrowthMins % OAK_COST);
        
        const pines = Math.floor(normalGrowthMins / PINE_COST);
        // Residual growth flows into shrub pool
        connectionMins += (normalGrowthMins % PINE_COST);
        
        const shrubs = Math.floor(connectionMins / SHRUB_COST);
        const sprouts = (connectionMins % SHRUB_COST) > 15 ? 1 : 0; // Only sprout if significant leftover

        const add = (count: number, type: PlantType['type'], scale: number, labelKey: string) => {
            for (let i = 0; i < count; i++) {
                items.push({
                    id: `plant-${items.length}`,
                    type,
                    scale,
                    delay: delayCounter * 30,
                    label: labelKey 
                });
                delayCounter++;
            }
        };

        add(oaks, 'oak', 1.3, 'oak');
        add(pines, 'pine', 1.2, 'pine');
        add(shrubs, 'shrub', 1.0, 'shrub');
        add(sprouts, 'sprout', 0.9, 'sprout');

        // FIXED GRID LOGIC
        const minSlots = 25; 
        const plantCount = items.length;
        const totalSlots = Math.max(minSlots, plantCount);
        
        const cols = Math.ceil(Math.sqrt(totalSlots));
        
        const gridItems: (PlantType | { id: string, gx: number, gy: number, isEmpty: true })[] = [];
        
        for (let i = 0; i < totalSlots; i++) {
             const gx = i % cols;
             const gy = Math.floor(i / cols);
             
             if (i < plantCount) {
                 gridItems.push({ ...items[i], gx, gy });
             } else {
                 gridItems.push({ id: `empty-${i}`, gx, gy, isEmpty: true });
             }
        }
        
        return { gridItems, cols, plantCount, totalGrowthMins: highPurityGrowthMins + normalGrowthMins };
    };

    // --- CARD MODE ---
    if (variant === 'card') {
        // Recalculate just for display number
        const growthMins = logs.reduce((acc, l) => {
             const cat = categories.find(c => c.id === l.categoryId);
             return (cat?.type === 'CORE' && !l.isWaste) ? acc + l.duration : acc;
        }, 0);
        
        return (
            <div 
                onClick={() => navigate('/garden')}
                className="bg-gradient-to-br from-emerald-50 to-teal-50 rounded-[2rem] p-6 border border-emerald-100 shadow-sm relative overflow-hidden min-h-[160px] flex items-center justify-between group cursor-pointer active:scale-[0.98] transition-transform"
            >
                <div className="relative z-10">
                     <h3 className="text-lg font-bold text-emerald-900 flex items-center gap-2 mb-2">
                         {t('timeGarden')}
                     </h3>
                     <p className="text-[10px] text-emerald-800/70 font-medium mb-4 max-w-[140px] leading-relaxed">{t('gardenDesc')}</p>
                     <div className="text-2xl font-black text-emerald-800 tabular-nums">{(growthMins/UNIT_MINUTES).toFixed(1)} <span className="text-xs font-bold text-emerald-600 opacity-60">{t('unitsShort')}</span></div>
                </div>
                
                <div className="absolute right-[-20px] bottom-[-40px] w-48 h-48 pointer-events-none">
                    <div className="relative w-full h-full transform scale-[0.7]">
                         <IsoBlock x={0} y={0} type="grass">
                            <div className="absolute bottom-[20px] left-1/2 -translate-x-1/2 z-20 w-[100px] h-[120px] flex items-end justify-center">
                                <TreePine3D />
                            </div>
                         </IsoBlock>
                    </div>
                </div>
            </div>
        );
    }

    // --- FULL MODE ---
    const { gridItems, cols, plantCount, totalGrowthMins } = generateGardenData();
    const scaleFactor = cols > 5 ? Math.max(0.5, 320 / (cols * 64)) : 1;
    const sceneHeight = (cols * 2) * (TILE_HEIGHT / 2) + 180;

    return (
        <div className="relative flex flex-col items-center w-full">
            <style>{`
                @keyframes float-island {
                    0%, 100% { transform: translateY(0px); }
                    50% { transform: translateY(-6px); }
                }
                @keyframes grow-pop {
                    0% { transform: scale(0); opacity: 0; }
                    60% { transform: scale(1.1); opacity: 1; }
                    100% { transform: scale(1); opacity: 1; }
                }
            `}</style>
            
             <div className="mb-2 text-center z-20 relative pointer-events-none">
                 <div className="bg-white/90 backdrop-blur-xl px-4 py-1.5 rounded-full border border-emerald-100 shadow-sm inline-flex items-center gap-2 pointer-events-auto">
                    <span className="text-sm font-black text-slate-800">{label}</span>
                    <div className="w-[1px] h-3 bg-slate-200"></div>
                    <span className="text-xs font-mono text-emerald-600 font-black">{(totalGrowthMins/UNIT_MINUTES).toFixed(1)} {t('unitsShort')}</span>
                 </div>
            </div>

            <div 
                className="relative w-full flex justify-center overflow-visible"
                style={{ 
                    height: `${sceneHeight * scaleFactor}px`,
                    marginTop: '100px', 
                    animation: `float-island 8s ease-in-out infinite`
                }}
            >
                <div 
                    className="relative"
                    style={{ 
                        transform: `scale(${scaleFactor})`,
                        transformOrigin: 'top center',
                        left: '0px'
                    }}
                > 
                    <div className="absolute top-[40px] left-[-20%] w-[140%] h-[80%] bg-emerald-900/10 blur-3xl rounded-full pointer-events-none"></div>

                    {gridItems.map((item) => {
                        const isPlant = 'type' in item;
                        return (
                            <IsoBlock 
                                key={isPlant ? `block-${item.id}` : `empty-${item.id}`}
                                x={item.gx} 
                                y={item.gy} 
                                type={isPlant ? "grass" : "lawn"} 
                                delay={isPlant ? item.delay : 0}
                            >
                                {isPlant && (
                                    <div 
                                        className="absolute pointer-events-none flex justify-center items-end"
                                        style={{
                                            bottom: `${BLOCK_DEPTH + 4}px`, 
                                            left: '50%',
                                            transform: 'translateX(-50%)',
                                            width: '0px', 
                                            height: '0px',
                                            zIndex: 50
                                        }}
                                    >
                                        <div 
                                            className="relative pointer-events-auto origin-bottom"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onPlantClick?.(item);
                                            }}
                                            style={{
                                                animation: `grow-pop 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) forwards ${item.delay}ms`,
                                                opacity: 0
                                            }}
                                        >   
                                            <div className="transition-transform duration-300 hover:scale-110 hover:-translate-y-2 cursor-pointer drop-shadow-lg active:scale-95">
                                                {item.type === 'oak' && <TreeOak3D scale={item.scale * 0.9} />}
                                                {item.type === 'pine' && <TreePine3D scale={item.scale * 0.9} />}
                                                {item.type === 'shrub' && <Shrub3D scale={item.scale * 0.9} />}
                                                {item.type === 'sprout' && <Sprout3D scale={item.scale * 0.9} />}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </IsoBlock>
                        );
                    })}
                </div>
            </div>
            
            {plantCount === 0 && (
                <div className="absolute top-[40%] left-1/2 -translate-x-1/2 text-emerald-800/40 font-bold text-center pointer-events-none">
                     <Cloud size={48} className="mx-auto mb-2 opacity-50"/>
                     <p className="text-xs">{t('gardenEmpty')}</p>
                </div>
            )}
        </div>
    );
};

// --- PLANT DETAIL MODAL ---
export const PlantDetailModal: React.FC<{ plant: PlantType; onClose: () => void }> = ({ plant, onClose }) => {
    const { t } = useLanguage();
    const titleKey = `plant_${plant.type}_title`;
    const descKey = `plant_${plant.type}_desc`;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-emerald-900/40 backdrop-blur-md p-6 animate-in fade-in duration-200 pb-safe" onClick={onClose}>
            <div 
                onClick={(e) => e.stopPropagation()} 
                className="bg-white w-full max-w-xs rounded-[2rem] p-6 shadow-2xl animate-in zoom-in-95 relative border-4 border-emerald-50 text-center"
            >
                <button 
                    onClick={onClose} 
                    className="absolute top-3 right-3 p-2 bg-gray-50 rounded-full hover:bg-gray-100 text-gray-400 transition-colors z-20 active:scale-90"
                >
                    <X size={16}/>
                </button>

                <div className="bg-gradient-to-b from-emerald-50 to-teal-100/50 rounded-2xl p-6 mb-4 flex items-center justify-center relative overflow-hidden shadow-inner mt-2">
                     <div className="relative z-10 transform scale-150 drop-shadow-xl">
                        {plant.type === 'oak' && <TreeOak3D scale={1.2} />}
                        {plant.type === 'pine' && <TreePine3D scale={1.2} />}
                        {plant.type === 'shrub' && <Shrub3D scale={1.2} />}
                        {plant.type === 'sprout' && <Sprout3D scale={1.2} />}
                     </div>
                </div>

                <h2 className="text-xl font-black text-emerald-900 mb-2">{t(titleKey)}</h2>
                <div className="w-12 h-1 bg-emerald-200 rounded-full mx-auto mb-4"></div>
                <p className="text-xs text-slate-600 font-medium leading-relaxed mb-4">
                    {t(descKey)}
                </p>
                
                <button 
                    onClick={onClose}
                    className="w-full py-3 bg-emerald-600 text-white rounded-xl font-bold text-xs shadow-lg shadow-emerald-200 active:scale-95 transition-all"
                >
                    {t('confirm')}
                </button>
            </div>
        </div>
    );
};

// --- IMPROVED 3D ASSETS ---

const TreePine3D = ({ scale = 1 }) => (
    <svg width={70 * scale} height={100 * scale} viewBox="0 0 70 100" className="overflow-visible" style={{filter: 'drop-shadow(2px 6px 4px rgba(0,0,0,0.15))'}}>
        <path d="M32 85 L38 85 L40 95 L30 95 Z" fill="#4E342E" />
        <path d="M10 85 L35 55 L35 85 Z" fill="#15803d" /> 
        <path d="M60 85 L35 55 L35 85 Z" fill="#14532d" />
        <path d="M15 65 L35 35 L35 65 Z" fill="#16a34a" />
        <path d="M55 65 L35 35 L35 65 Z" fill="#15803d" />
        <path d="M20 45 L35 15 L35 45 Z" fill="#22c55e" />
        <path d="M50 45 L35 15 L35 45 Z" fill="#16a34a" />
        <path d="M35 15 L20 45" stroke="#4ade80" strokeWidth="0.5" strokeOpacity="0.5" />
    </svg>
);

const TreeOak3D = ({ scale = 1 }) => (
    <svg width={80 * scale} height={90 * scale} viewBox="0 0 80 90" className="overflow-visible" style={{filter: 'drop-shadow(2px 6px 5px rgba(0,0,0,0.15))'}}>
        <path d="M36 70 L44 70 L48 88 L32 88 Z" fill="#5D4037" />
        <path d="M40 70 L40 88" stroke="#3E2723" strokeWidth="2" opacity="0.5" />
        <circle cx="25" cy="50" r="16" fill="#166534" /> 
        <circle cx="55" cy="50" r="16" fill="#14532d" />
        <path d="M15 45 Q40 10 65 45 Q40 80 15 45" fill="#15803d" />
        <path d="M25 40 Q40 20 55 40" fill="#22c55e" />
        <path d="M55 40 Q40 60 25 40" fill="#16a34a" />
        <circle cx="30" cy="35" r="4" fill="#4ade80" opacity="0.3" />
        <circle cx="50" cy="35" r="3" fill="#4ade80" opacity="0.2" />
    </svg>
);

const Shrub3D = ({ scale = 1 }) => (
    <svg width={40 * scale} height={40 * scale} viewBox="0 0 40 40" className="overflow-visible" style={{filter: 'drop-shadow(1px 3px 3px rgba(0,0,0,0.15))'}}>
        <path d="M5 25 Q20 5 35 25 Q20 40 5 25 Z" fill="#4d7c0f" />
        <path d="M20 25 L35 25 Q20 40 20 25" fill="#3f6212" />
        <ellipse cx="20" cy="20" rx="10" ry="6" fill="#65a30d" />
        <circle cx="15" cy="18" r="2" fill="#fecaca" />
        <circle cx="25" cy="22" r="1.5" fill="#fecaca" />
        <circle cx="20" cy="14" r="1.5" fill="#fecaca" />
    </svg>
);

const Sprout3D = ({ scale = 1 }) => (
    <svg width={30 * scale} height={30 * scale} viewBox="0 0 30 30" className="overflow-visible" style={{filter: 'drop-shadow(1px 2px 2px rgba(0,0,0,0.1))'}}>
        <path d="M15 28 C15 22 15 18 12 15" stroke="#65a30d" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M12 15 Q5 10 10 5 Q15 10 12 15" fill="#84cc16" />
        <path d="M12 15 Q20 12 22 8 Q18 18 12 15" fill="#65a30d" />
    </svg>
);

interface IsoBlockProps {
    x: number;
    y: number;
    type: 'grass' | 'lawn'; 
    delay?: number;
    children?: React.ReactNode;
}

const IsoBlock: React.FC<IsoBlockProps> = ({ x, y, type, delay = 0, children }) => {
    const left = (x - y) * (TILE_WIDTH / 2);
    const top = (x + y) * (TILE_HEIGHT / 2);
    const zIndex = x + y; 

    const isGrass = type === 'grass';
    
    const colors = isGrass ? {
        top: '#a7f3d0',   
        left: '#34d399',  
        right: '#10b981'  
    } : {
        top: '#ecfdf5',   
        left: '#d1fae5',  
        right: '#a7f3d0'  
    };

    return (
        <div 
            className="absolute group"
            style={{ 
                left: '50%',
                top: 0,
                transform: `translate(${left}px, ${top}px) translateX(-${TILE_WIDTH/2}px)`,
                zIndex: zIndex,
                width: TILE_WIDTH,
                height: TILE_HEIGHT + BLOCK_DEPTH,
            }}
        >
            <div 
                className="relative w-full h-full"
                style={{
                    animation: delay > 0 ? `grow-pop 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards ${delay}ms` : undefined,
                    opacity: delay > 0 ? 0 : 1,
                    transformOrigin: 'center bottom'
                }}
            >
                <svg width={TILE_WIDTH} height={TILE_HEIGHT + BLOCK_DEPTH} viewBox={`0 0 ${TILE_WIDTH} ${TILE_HEIGHT + BLOCK_DEPTH}`} className="overflow-visible drop-shadow-sm transition-all duration-300 group-hover:brightness-105">
                    <path d={`M${TILE_WIDTH/2} ${TILE_HEIGHT/2} L${TILE_WIDTH} 0 L${TILE_WIDTH} ${BLOCK_DEPTH} L${TILE_WIDTH/2} ${TILE_HEIGHT/2 + BLOCK_DEPTH} Z`} fill={colors.right} transform={`translate(0, ${TILE_HEIGHT/2})`} />
                    <path d={`M${TILE_WIDTH/2} ${TILE_HEIGHT/2} L0 0 L0 ${BLOCK_DEPTH} L${TILE_WIDTH/2} ${TILE_HEIGHT/2 + BLOCK_DEPTH} Z`} fill={colors.left} transform={`translate(0, ${TILE_HEIGHT/2})`} />
                    <path d={`M${TILE_WIDTH/2} 0 L${TILE_WIDTH} ${TILE_HEIGHT/2} L${TILE_WIDTH/2} ${TILE_HEIGHT} L0 ${TILE_HEIGHT/2} Z`} fill={colors.top} />
                    {!isGrass && (
                        <path 
                            d={`M${TILE_WIDTH/2} 6 L${TILE_WIDTH - 6} ${TILE_HEIGHT/2} L${TILE_WIDTH/2} ${TILE_HEIGHT - 6} L 6 ${TILE_HEIGHT/2} Z`} 
                            fill="#f0fdf4" 
                            opacity="0.6"
                        />
                    )}
                </svg>
                {children}
            </div>
        </div>
    );
};

export default TimeGarden;
