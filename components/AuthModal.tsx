
import React, { useState } from 'react';
import { X, Eye, EyeOff, LogIn, UserPlus, AlertTriangle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';

interface AuthModalProps {
    isOpen: boolean;
    onClose: () => void;
}

type AuthMode = 'login' | 'register';

const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose }) => {
    const { t } = useLanguage();
    const { login, register } = useAuth();
    
    const [mode, setMode] = useState<AuthMode>('login');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setIsLoading(true);

        try {
            if (mode === 'register') {
                if (password !== confirmPassword) {
                    throw new Error(t('passwordsDoNotMatch'));
                }
                if (password.length < 6) {
                    throw new Error(t('passwordTooShort'));
                }
                await register(username, password);
            } else {
                await login(username, password);
            }
            onClose();
        } catch (err: any) {
            setError(err.message === "UNAUTHORIZED" ? t('authFailed') : (err.message || t('authError')));
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in pb-safe">
            <div className="bg-white w-full max-w-sm rounded-3xl p-8 shadow-2xl animate-in zoom-in-95 relative overflow-hidden">
                {/* Decorative BG */}
                <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-50 rounded-full blur-3xl -translate-y-10 translate-x-10 pointer-events-none"></div>

                <div className="flex justify-between items-center mb-6 relative z-10">
                    <h2 className="text-xl font-black text-slate-800 flex items-center gap-2">
                        {mode === 'login' ? <LogIn className="text-indigo-500"/> : <UserPlus className="text-purple-500"/>}
                        {t(mode === 'login' ? 'login' : 'register')}
                    </h2>
                    <button onClick={onClose} className="p-2 bg-gray-50 rounded-full hover:bg-gray-100 transition-colors">
                        <X size={18} className="text-gray-500"/>
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4 relative z-10">
                    <div>
                        <label className="text-xs font-bold text-gray-400 uppercase ml-1 mb-1 block">{t('username')}</label>
                        <input 
                            type="text" 
                            value={username}
                            onChange={e => setUsername(e.target.value)}
                            className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm font-bold text-slate-700 outline-none focus:border-indigo-500 transition-colors"
                            placeholder={t('usernamePlaceholder')}
                            required
                        />
                    </div>

                    <div className="relative">
                        <label className="text-xs font-bold text-gray-400 uppercase ml-1 mb-1 block">{t('password')}</label>
                        <input 
                            type={showPassword ? "text" : "password"}
                            value={password}
                            onChange={e => setPassword(e.target.value)}
                            className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm font-bold text-slate-700 outline-none focus:border-indigo-500 transition-colors pr-10"
                            placeholder="******"
                            required
                        />
                        <button 
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3 top-[28px] text-gray-400 hover:text-gray-600 transition-colors"
                        >
                            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                    </div>

                    {mode === 'register' && (
                        <div className="animate-in slide-in-from-top-2">
                            <label className="text-xs font-bold text-gray-400 uppercase ml-1 mb-1 block">{t('confirmPassword')}</label>
                            <input 
                                type="password" 
                                value={confirmPassword}
                                onChange={e => setConfirmPassword(e.target.value)}
                                className={`w-full bg-gray-50 border rounded-xl px-4 py-3 text-sm font-bold text-slate-700 outline-none transition-colors ${password && confirmPassword && password !== confirmPassword ? 'border-red-200 bg-red-50' : 'border-gray-200 focus:border-indigo-500'}`}
                                placeholder="******"
                                required
                            />
                        </div>
                    )}

                    {error && (
                        <div className="bg-red-50 text-red-500 p-3 rounded-xl text-xs font-bold flex items-center gap-2 animate-pulse">
                            <AlertTriangle size={14} /> {error}
                        </div>
                    )}

                    <button 
                        type="submit" 
                        disabled={isLoading}
                        className={`w-full py-4 rounded-2xl font-bold text-white shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2 ${mode === 'login' ? 'bg-indigo-600 shadow-indigo-200' : 'bg-purple-600 shadow-purple-200'}`}
                    >
                        {isLoading ? t('processing') : t(mode === 'login' ? 'loginBtn' : 'registerBtn')}
                    </button>
                </form>

                <div className="mt-6 text-center">
                    <button 
                        onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}
                        className="text-xs font-bold text-gray-400 hover:text-indigo-500 transition-colors"
                    >
                        {mode === 'login' ? t('needAccount') : t('haveAccount')}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default AuthModal;
