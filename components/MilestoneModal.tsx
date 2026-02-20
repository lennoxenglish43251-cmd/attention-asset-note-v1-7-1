
import React from 'react';
import { Achievement } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { Trophy, X, Star } from 'lucide-react';

interface MilestoneModalProps {
    achievement: Achievement;
    onClose: () => void;
}

const MilestoneModal: React.FC<MilestoneModalProps> = ({ achievement, onClose }) => {
    const { t, language } = useLanguage();

    // Random encouragement
    const msgKey = `encourage_${Math.floor(Math.random() * 3) + 1}`;
    const encouragement = t(msgKey);

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-md p-6 animate-in fade-in duration-300">
            <div className="bg-white w-full max-w-xs rounded-[2rem] p-8 shadow-2xl animate-in zoom-in-95 relative overflow-hidden flex flex-col items-center text-center border-4 border-yellow-100">
                
                {/* Shine Effect */}
                <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-br from-white via-transparent to-transparent opacity-50 z-0 pointer-events-none"></div>
                <div className="absolute -top-10 -right-10 w-32 h-32 bg-yellow-200 rounded-full blur-3xl opacity-50 animate-pulse"></div>

                <div className="relative z-10">
                    <div className="text-[10px] font-black text-yellow-500 tracking-widest uppercase mb-4 bg-yellow-50 px-3 py-1 rounded-full inline-block border border-yellow-100 shadow-sm">
                        {t('achievementUnlocked')}
                    </div>

                    <div className="w-24 h-24 bg-gradient-to-br from-amber-300 to-orange-400 rounded-full flex items-center justify-center text-5xl shadow-lg shadow-orange-200 mb-6 mx-auto animate-bounce-small ring-4 ring-orange-100">
                        {achievement.icon}
                    </div>

                    <h2 className="text-2xl font-black text-slate-800 mb-2 leading-tight">
                        {t(achievement.title)}
                    </h2>
                    
                    <p className="text-sm text-slate-500 font-medium leading-relaxed mb-6">
                        {t(achievement.description)}
                    </p>

                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 mb-6 w-full">
                        <div className="flex items-center justify-center gap-2 text-xs font-bold text-slate-400">
                            <Star size={14} className="text-yellow-400 fill-yellow-400"/> {encouragement}
                        </div>
                    </div>

                    <button 
                        onClick={onClose}
                        className="w-full py-4 bg-slate-900 text-white font-bold rounded-2xl shadow-xl shadow-slate-300 active:scale-95 transition-all"
                    >
                        {t('confirm')}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default MilestoneModal;
