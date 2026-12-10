import type { Metadata } from 'next';
import React from 'react';
import { AuthSocketProvider } from '@/components/AuthSocketProvider';
import { Header } from '@/components/Header';
import './globals.css';

export const metadata: Metadata = {
  title: 'ApproveFlow — Система последовательного согласования заявок',
  description: 'Двухэтапное согласование заявок с версионированием, оптимистичной блокировкой и Socket.IO',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>
        <AuthSocketProvider>
          <Header />
          <main className="container">{children}</main>
        </AuthSocketProvider>
      </body>
    </html>
  );
}
