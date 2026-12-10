'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useMemo, useState } from 'react';
import { ApiError, apiRequest } from '@/lib/api';
import { AuthUser } from '@/lib/types';
import { useAuthSocket } from './AuthSocketProvider';

interface AuthResponse {
  accessToken: string;
  user: AuthUser;
}

export function RegisterForm() {
  const router = useRouter();
  const { setSession } = useAuthSocket();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const passwordBytes = useMemo(() => new TextEncoder().encode(password).length, [password]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFieldErrors({});

    if (password.length < 10) {
      setFieldErrors({ password: 'Пароль должен содержать минимум 10 символов' });
      return;
    }
    if (passwordBytes > 72) {
      setFieldErrors({ password: `Пароль превышает ограничение bcrypt (72 байта UTF-8, сейчас ${passwordBytes})` });
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiRequest<AuthResponse>('/auth/register', {
        method: 'POST',
        body: { fullName, email, password },
      });
      setSession(data.accessToken, data.user);
      router.push('/requests');
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
        setFieldErrors(err.fields);
      } else {
        setErrorMsg('Неожиданная ошибка регистрации');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ maxWidth: 460, margin: '24px auto' }}>
      <div className="card">
        <h1 className="pageTitle" style={{ marginBottom: 6 }}>
          Регистрация автора
        </h1>
        <p className="muted" style={{ marginTop: 0, marginBottom: 18, fontSize: '0.88rem' }}>
          Новым пользователям автоматически назначается роль <strong>author</strong>.
        </p>

        {errorMsg && (
          <div className="alert alertError" role="alert">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="reg-fullname">ФИО</label>
            <input
              id="reg-fullname"
              type="text"
              className="input"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Иван Петров"
              required
            />
            {fieldErrors.fullName && <span className="fieldError">{fieldErrors.fullName}</span>}
          </div>

          <div className="field">
            <label htmlFor="reg-email">Email</label>
            <input
              id="reg-email"
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ivan@company.ru"
              required
            />
            {fieldErrors.email && <span className="fieldError">{fieldErrors.email}</span>}
          </div>

          <div className="field">
            <label htmlFor="reg-password">Пароль</label>
            <input
              id="reg-password"
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <span className="fieldHint">
              Минимум 10 символов, не более 72 байт UTF-8 (сейчас: {password.length} симв. / {passwordBytes} байт)
            </span>
            {fieldErrors.password && <span className="fieldError">{fieldErrors.password}</span>}
          </div>

          <button
            type="submit"
            className="btn btnPrimary"
            style={{ width: '100%' }}
            disabled={submitting}
          >
            {submitting ? 'Создание аккаунта…' : 'Зарегистрироваться'}
          </button>
        </form>

        <p style={{ marginTop: 16, marginBottom: 0, fontSize: '0.88rem' }}>
          Уже есть аккаунт?{' '}
          <Link href="/login" style={{ color: 'var(--primary)', fontWeight: 600 }}>
            Войти
          </Link>
        </p>
      </div>
    </div>
  );
}
