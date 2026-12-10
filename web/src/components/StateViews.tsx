'use client';

import Link from 'next/link';

export function LoadingState({ text = 'Загрузка данных…' }: { text?: string }) {
  return (
    <div className="card" style={{ textAlign: 'center', padding: '40px 20px' }}>
      <p className="muted" style={{ margin: 0 }}>
        {text}
      </p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionHref,
  actionLabel,
}: {
  title: string;
  description: string;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <div className="card" style={{ textAlign: 'center', padding: '40px 20px' }}>
      <h3 style={{ margin: '0 0 8px' }}>{title}</h3>
      <p className="muted" style={{ margin: '0 0 16px' }}>
        {description}
      </p>
      {actionHref && actionLabel && (
        <Link href={actionHref} className="btn btnPrimary">
          {actionLabel}
        </Link>
      )}
    </div>
  );
}

export function ErrorState({
  title = 'Ошибка загрузки',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="alert alertError">
      <div className="spaceBetween">
        <div>
          <strong>{title}</strong>
          <div style={{ marginTop: 4 }}>{message}</div>
        </div>
        {onRetry && (
          <button type="button" className="btn btnSm" onClick={onRetry}>
            Повторить
          </button>
        )}
      </div>
    </div>
  );
}

export function ForbiddenState({
  message = 'У вашей учетной записи недостаточно прав для просмотра этого раздела.',
}: {
  message?: string;
}) {
  return (
    <div className="card" style={{ padding: '32px 24px', borderColor: '#fecaca' }}>
      <h2 style={{ margin: '0 0 8px', color: 'var(--danger)' }}>403 — Доступ запрещен</h2>
      <p className="muted" style={{ margin: '0 0 16px' }}>
        {message}
      </p>
      <Link href="/requests" className="btn">
        Перейти к заявкам
      </Link>
    </div>
  );
}

export function UnauthenticatedState() {
  return (
    <div className="card" style={{ padding: '32px 24px' }}>
      <h2 style={{ margin: '0 0 8px' }}>Требуется вход в систему</h2>
      <p className="muted" style={{ margin: '0 0 16px' }}>
        Токен авторизации хранится только в памяти вкладки. Войдите в систему, чтобы продолжить работу.
      </p>
      <div className="row">
        <Link href="/login" className="btn btnPrimary">
          Войти
        </Link>
        <Link href="/register" className="btn">
          Регистрация
        </Link>
      </div>
    </div>
  );
}

export function ConflictBanner({
  message,
  onRefreshKeepDraft,
  refreshing = false,
}: {
  message: string;
  onRefreshKeepDraft: () => void;
  refreshing?: boolean;
}) {
  return (
    <div className="alert alertWarning" role="alert">
      <div className="spaceBetween">
        <div>
          <strong>409 Conflict — Конфликт версий</strong>
          <div style={{ marginTop: 4 }}>{message}</div>
        </div>
        <button
          type="button"
          className="btn btnWarning btnSm"
          disabled={refreshing}
          onClick={onRefreshKeepDraft}
        >
          {refreshing ? 'Обновление…' : 'Обновить данные без потери текста формы'}
        </button>
      </div>
    </div>
  );
}
