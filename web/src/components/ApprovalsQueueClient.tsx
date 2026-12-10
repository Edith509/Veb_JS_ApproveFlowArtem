'use client';

import Link from 'next/link';
import React, { useCallback, useEffect, useState } from 'react';
import { ApiError, apiRequest, formatMoney, statusBadgeClass, statusLabel } from '@/lib/api';
import { ApprovalQueueItem, PaginatedResponse } from '@/lib/types';
import { useAuthSocket } from './AuthSocketProvider';
import {
  ConflictBanner,
  EmptyState,
  ErrorState,
  ForbiddenState,
  LoadingState,
  UnauthenticatedState,
} from './StateViews';

export function ApprovalsQueueClient() {
  const { token, user, isAuthenticated, realtimeTick } = useAuthSocket();

  const [statusFilter, setStatusFilter] = useState('pending');
  const [data, setData] = useState<PaginatedResponse<ApprovalQueueItem> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  // Per-row comment / return reason inputs preserved across 409 conflicts
  const [comments, setComments] = useState<Record<string, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [conflictMsg, setConflictMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const qs = statusFilter ? `?status=${statusFilter}&limit=50` : '?limit=50';
      const res = await apiRequest<PaginatedResponse<ApprovalQueueItem>>(
        `/approvals${qs}`,
        { token },
      );
      setData(res);
      setConflictMsg(null);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err
          : new ApiError(500, 'UNKNOWN', 'Не удалось загрузить очередь согласований'),
      );
    } finally {
      setLoading(false);
    }
  }, [token, statusFilter]);

  useEffect(() => {
    if (isAuthenticated && user?.role === 'reviewer') {
      loadQueue();
    }
  }, [isAuthenticated, user?.role, loadQueue, realtimeTick]);

  if (!isAuthenticated) {
    return <UnauthenticatedState />;
  }

  if (user?.role !== 'reviewer') {
    return (
      <ForbiddenState message="Очередь согласования доступна только пользователям с ролью reviewer." />
    );
  }

  if (error?.status === 403) {
    return <ForbiddenState message={error.message} />;
  }

  const handleDecision = async (
    item: ApprovalQueueItem,
    action: 'approve' | 'reject' | 'return',
  ) => {
    if (!token) return;
    setActionError(null);
    setConflictMsg(null);

    const comment = (comments[item.id] || '').trim();
    const reason = (reasons[item.id] || '').trim();

    if (action === 'return' && reason.length < 3) {
      setActionError('Для возврата заявки необходимо указать причину (минимум 3 символа).');
      return;
    }

    setBusyId(item.id);
    try {
      const body: Record<string, unknown> = {
        guardVersion: item.request?.guardVersion,
      };
      if (comment) body.comment = comment;
      if (action === 'return') body.reason = reason;

      await apiRequest(`/approvals/${item.id}/${action}`, {
        method: 'POST',
        token,
        body,
      });

      await loadQueue();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflictMsg(err.message);
      } else {
        setActionError(err instanceof ApiError ? err.message : 'Ошибка выполнения действия');
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <div className="pageHeader">
        <div>
          <h1 className="pageTitle">Очередь согласования</h1>
          <p className="pageSubtitle">
            Проверяющий: {user.fullName}
            {user.reviewerStage ? ` (Этап ${user.reviewerStage})` : ''}
          </p>
        </div>

        <div className="row">
          <select
            className="select"
            style={{ width: 'auto' }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Фильтр статуса"
          >
            <option value="pending">Ожидают решения</option>
            <option value="">Все этапы</option>
            <option value="approved">Одобренные</option>
            <option value="returned">Возвращенные</option>
            <option value="rejected">Отклоненные</option>
          </select>
          <button type="button" className="btn" onClick={loadQueue} disabled={loading}>
            Обновить
          </button>
        </div>
      </div>

      {conflictMsg && (
        <ConflictBanner message={conflictMsg} onRefreshKeepDraft={loadQueue} />
      )}

      {actionError && <ErrorState title="Не удалось выполнить действие" message={actionError} />}

      {error && <ErrorState message={error.message} onRetry={loadQueue} />}

      {loading && !data ? (
        <LoadingState text="Загрузка очереди согласования…" />
      ) : data && data.items.length === 0 ? (
        <EmptyState
          title="Очередь пуста"
          description="Нет заявок, соответствующих выбранному фильтру."
        />
      ) : data ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {data.items.map((item) => {
            const isPending = item.status === 'pending';
            const isBusy = busyId === item.id;
            return (
              <div key={item.id} className="card">
                <div className="spaceBetween" style={{ marginBottom: 10 }}>
                  <div>
                    <Link
                      href={`/requests/${item.requestId}`}
                      style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--primary)' }}
                    >
                      {item.request?.title || `Заявка ${item.requestId}`}
                    </Link>
                    <div className="muted" style={{ fontSize: '0.84rem', marginTop: 4 }}>
                      Этап {item.stageNumber} из 2 · Версия v{item.versionNumber} · guardVersion:{' '}
                      {item.request?.guardVersion ?? '?'}
                      {item.request?.authorName ? ` · Автор: ${item.request.authorName}` : ''}
                    </div>
                  </div>
                  <span className={statusBadgeClass(item.status)}>
                    {statusLabel(item.status)}
                  </span>
                </div>

                {item.request?.requisites && (
                  <div className="muted" style={{ fontSize: '0.88rem', marginBottom: 12 }}>
                    {item.request.requisites.organization} (ИНН {item.request.requisites.inn}) —{' '}
                    <strong>
                      {formatMoney(
                        item.request.requisites.amount,
                        item.request.requisites.currency,
                      )}
                    </strong>
                    {item.request.categoryName ? ` · ${item.request.categoryName}` : ''}
                  </div>
                )}

                {isPending ? (
                  <div
                    style={{
                      borderTop: '1px solid var(--border)',
                      paddingTop: 12,
                      marginTop: 8,
                    }}
                  >
                    <div className="grid2">
                      <div className="field" style={{ marginBottom: 10 }}>
                        <label htmlFor={`comment-${item.id}`}>Комментарий (опционально)</label>
                        <input
                          id={`comment-${item.id}`}
                          className="input"
                          value={comments[item.id] || ''}
                          onChange={(e) =>
                            setComments((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          placeholder="Комментарий к решению…"
                        />
                      </div>
                      <div className="field" style={{ marginBottom: 10 }}>
                        <label htmlFor={`reason-${item.id}`}>
                          Причина возврата (обязательна для Return)
                        </label>
                        <input
                          id={`reason-${item.id}`}
                          className="input"
                          value={reasons[item.id] || ''}
                          onChange={(e) =>
                            setReasons((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          placeholder="Укажите, что нужно исправить в новой версии…"
                        />
                      </div>
                    </div>

                    <div className="row">
                      <button
                        type="button"
                        className="btn btnSuccess btnSm"
                        disabled={isBusy}
                        onClick={() => handleDecision(item, 'approve')}
                      >
                        {item.stageNumber === 1
                          ? 'Одобрить (→ Этап 2)'
                          : 'Одобрить окончательно'}
                      </button>
                      <button
                        type="button"
                        className="btn btnWarning btnSm"
                        disabled={isBusy}
                        onClick={() => handleDecision(item, 'return')}
                      >
                        Вернуть на доработку
                      </button>
                      <button
                        type="button"
                        className="btn btnDanger btnSm"
                        disabled={isBusy}
                        onClick={() => handleDecision(item, 'reject')}
                      >
                        Отклонить
                      </button>
                      <Link href={`/requests/${item.requestId}`} className="btn btnSm">
                        Карточка заявки
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="muted" style={{ fontSize: '0.86rem' }}>
                    {item.reason && (
                      <div>
                        <strong>Причина возврата:</strong> {item.reason}
                      </div>
                    )}
                    {item.comment && <div>Комментарий: {item.comment}</div>}
                    {item.decidedAt && (
                      <div>Решение принято: {new Date(item.decidedAt).toLocaleString('ru-RU')}</div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
