'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { AuthUser } from '@/lib/types';

export type SocketStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export interface RealtimeNotice {
  id: number;
  title: string;
  details: string;
}

interface AuthSocketContextValue {
  token: string | null;
  user: AuthUser | null;
  isAuthenticated: boolean;
  setSession: (token: string, user: AuthUser) => void;
  logout: () => void;
  socketStatus: SocketStatus;
  realtimeTick: number;
  reconnectTick: number;
  notice: RealtimeNotice | null;
  clearNotice: () => void;
}

const AuthSocketContext = createContext<AuthSocketContextValue | null>(null);

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:3001';

export function AuthSocketProvider({ children }: { children: React.ReactNode }) {
  // Strictly in-memory JWT storage (no localStorage, sessionStorage, or cookies)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [socketStatus, setSocketStatus] = useState<SocketStatus>('disconnected');
  const [realtimeTick, setRealtimeTick] = useState(0);
  const [reconnectTick, setReconnectTick] = useState(0);
  const [notice, setNotice] = useState<RealtimeNotice | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const wasConnectedRef = useRef(false);

  const setSession = useCallback((nextToken: string, nextUser: AuthUser) => {
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const logout = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    wasConnectedRef.current = false;
    setToken(null);
    setUser(null);
    setSocketStatus('disconnected');
    setNotice(null);
  }, []);

  const clearNotice = useCallback(() => setNotice(null), []);

  useEffect(() => {
    if (!token) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      wasConnectedRef.current = false;
      setSocketStatus('disconnected');
      return;
    }

    setSocketStatus('connecting');
    const socket = io(WS_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketStatus('connected');
      if (wasConnectedRef.current) {
        // Reconnected after drop -> automatically trigger REST refetch across views
        setReconnectTick((n) => n + 1);
        setRealtimeTick((n) => n + 1);
      }
      wasConnectedRef.current = true;
    });

    socket.on('disconnect', () => {
      setSocketStatus('reconnecting');
    });

    socket.io.on('reconnect_attempt', () => {
      setSocketStatus('reconnecting');
    });

    socket.io.on('reconnect', () => {
      setSocketStatus('connected');
      setReconnectTick((n) => n + 1);
      setRealtimeTick((n) => n + 1);
    });

    socket.on('connect_error', (err) => {
      if (err?.message === 'UNAUTHORIZED') {
        setSocketStatus('disconnected');
      } else {
        setSocketStatus('reconnecting');
      }
    });

    socket.on('request.changed', (payload: any) => {
      setRealtimeTick((n) => n + 1);
      setNotice({
        id: Date.now(),
        title: 'Статус заявки обновлен',
        details: `Заявка ${payload?.requestId?.slice(-6) || ''} → ${payload?.status || ''} (v${payload?.currentVersionNumber ?? '?'})`,
      });
    });

    socket.on('approval.pending', (payload: any) => {
      setRealtimeTick((n) => n + 1);
      setNotice({
        id: Date.now(),
        title: `Новое согласование (Этап ${payload?.stageNumber ?? '?'})`,
        details: payload?.requestTitle
          ? `«${payload.requestTitle}» (версия ${payload.versionNumber})`
          : 'Поступила заявка в очередь проверки',
      });
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
      wasConnectedRef.current = false;
    };
  }, [token]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  return (
    <AuthSocketContext.Provider
      value={{
        token,
        user,
        isAuthenticated: Boolean(token && user),
        setSession,
        logout,
        socketStatus,
        realtimeTick,
        reconnectTick,
        notice,
        clearNotice,
      }}
    >
      {children}
    </AuthSocketContext.Provider>
  );
}

export function useAuthSocket() {
  const ctx = useContext(AuthSocketContext);
  if (!ctx) {
    throw new Error('useAuthSocket must be used within AuthSocketProvider');
  }
  return ctx;
}
