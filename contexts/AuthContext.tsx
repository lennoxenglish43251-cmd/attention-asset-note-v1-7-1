
import React, { createContext, useContext, useState, useEffect } from 'react';
import { cloud, clientSideHash } from '../services/cloud';

interface User {
    id: string;
    username: string;
}

interface AuthContextType {
    user: User | null;
    isLoading: boolean;
    login: (username: string, password: string) => Promise<void>;
    register: (username: string, password: string) => Promise<void>;
    logout: (localOnly?: boolean) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        cloud.me().then((data) => {
            if (data && data.user) {
                setUser(data.user);
            }
        }).finally(() => setIsLoading(false));
    }, []);

    const login = async (u: string, p: string) => {
        const hash = await clientSideHash(p, u);
        const res = await cloud.login(u, hash);
        setUser(res.user);
    };

    const register = async (u: string, p: string) => {
        const hash = await clientSideHash(p, u);
        const res = await cloud.register(u, hash);
        setUser(res.user);
    };

    const logout = async (localOnly = false) => {
        if (!localOnly) {
            try {
                await cloud.logout();
            } catch (e) {
                console.error("Logout API failed", e);
            }
        }
        setUser(null);
    };

    return (
        <AuthContext.Provider value={{ user, isLoading, login, register, logout }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) throw new Error("useAuth must be used within AuthProvider");
    return context;
};
