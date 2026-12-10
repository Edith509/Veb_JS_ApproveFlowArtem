'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { ApiError, apiRequest } from '@/lib/api';
import { AuthUser } from '@/lib/types';
import { useAuthSocket } from './AuthSocketProvider';

interface AuthResponse {
  accessToken: string;
  user: AuthUser;
}

const DEMO_ACCOUNTS = [
  { label: 'Автор', email: 'author@approveflow.local', pass: 'AuthorPass123!' },
  { label: 'Проверяющий (Этап 1)', email: 'reviewer1@approveflow.local', pass: 'Reviewer1Pass!' },
  { label: 'Проверяющий (Этап 2)', email: 'reviewer2@approveflow.local', pass: 'Reviewer2Pass!' },
  { label: 'Администратор', email: 'admin@approveflow.local', pass: 'AdminPass123!' },
];

export function LoginForm() {
  const router = useRouter();
  const { setSession } = useAuthSocket();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setFieldErrors({});

    try {
      const data = await apiRequest<AuthResponse>('/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      setSession(data.accessToken, data.user);
      if (data.user.role === 'reviewer') {
        router.push('/approvals');
      } else if (data.user.role === 'admin') {
        router.push('/admin/categories');
      } else {
        router.push('/requests');
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
        setFieldErrors(err.fields);
      } else {
        setErrorMsg('Неожиданная ошибка входа');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ maxWidth: 460, margin: '24px auto' }}>
      <div className="card">
        <h1 className="pageTitle" style={{ marginBottom: 6 }}>
          Вход в ApproveFlow
        </h1>
        <p className="muted" style={{ marginTop: 0, marginBottom: 18, fontSize: '0.88rem' }}>
          JWT-токен действует 60 минут и хранится только в памяти вкладки.
        </p>

        {errorMsg && (
          <div className="alert alertError" role="alert">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="user@approveflow.local"
              required
            />
            {fieldErrors.email && <span className="fieldError">{fieldErrors.email}</span>}
          </div>

          <div className="field">
            <label htmlFor="login-password">Пароль</label>
            <input
              id="login-password"
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            {fieldErrors.password && <span className="fieldError">{fieldErrors.password}</span>}
          </div>

          <button
            type="submit"
            className="btn btnPrimary"
            style={{ width: '100%' }}
            disabled={submitting}
          >
            {submitting ? 'Вход…' : 'Войти'}
          </button>
        </form>

        <p style={{ marginTop: 16, marginBottom: 0, fontSize: '0.88rem' }}>
          Нет аккаунта?{' '}
          <Link href="/register" style={{ color: 'var(--primary)', fontWeight: 600 }}>
            Зарегистрироваться как автор
          </Link>
        </p>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div style={{ fontWeight: 600, fontSize: '0.86rem', marginBottom: 10 }}>
          Быстрая подстановка seed-аккаунтов:
        </div>
        <div className="row">
          {DEMO_ACCOUNTS.map((acc) => (
            <button
              key={acc.email}
              type="button"
              className="btn btnSm"
              onClick={() => {
                setEmail(acc.email);
                setPassword(acc.pass);
              }}
            >
              {acc.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
