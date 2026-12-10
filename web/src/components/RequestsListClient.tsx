'use client';

import Link from 'next/link';
import React, { useCallback, useEffect, useState } from 'react';
import { ApiError, apiRequest, formatMoney, statusBadgeClass, statusLabel } from '@/lib/api';
import { Category, PaginatedResponse, RequestListItem } from '@/lib/types';
import { useAuthSocket } from './AuthSocketProvider';
import {
  EmptyState,
  ErrorState,
  ForbiddenState,
  LoadingState,
  UnauthenticatedState,
} from './StateViews';

export function RequestsListClient() {
  const { token, user, isAuthenticated, realtimeTick } = useAuthSocket();

  const [status, setStatus] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const limit = 10;

  const [categories, setCategories] = useState<Category[]>([]);
  const [data, setData] = useState<PaginatedResponse<RequestListItem> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const loadCategories = useCallback(async () => {
    if (!token) return;
    try {
      const list = await apiRequest<Category[]>('/categories', { token });
      setCategories(list);
    } catch {
      // Categories filter is non-blocking
    }
  }, [token]);

  const loadRequests = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
      });
      if (status) params.set('status', status);
      if (categoryId) params.set('categoryId', categoryId);
      if (search.trim()) params.set('search', search.trim());

      const res = await apiRequest<PaginatedResponse<RequestListItem>>(
        `/requests?${params.toString()}`,
        { token },
      );
      setData(res);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err
          : new ApiError(500, 'UNKNOWN', 'Не удалось загрузить заявки'),
      );
    } finally {
      setLoading(false);
    }
  }, [token, page, status, categoryId, search]);

  useEffect(() => {
    if (isAuthenticated) {
      loadCategories();
    }
  }, [isAuthenticated, loadCategories]);

  useEffect(() => {
    if (isAuthenticated) {
      loadRequests();
    }
  }, [isAuthenticated, loadRequests, realtimeTick]);

  if (!isAuthenticated) {
    return <UnauthenticatedState />;
  }

  if (error?.status === 403) {
    return <ForbiddenState message={error.message} />;
  }

  return (
    <div>
      <div className="pageHeader">
        <div>
          <h1 className="pageTitle">
            {user?.role === 'author' ? 'Мои заявки' : 'Реестр заявок'}
          </h1>
          <p className="pageSubtitle">
            Последовательное согласование в 2 этапа с историей версий
          </p>
        </div>
        {user?.role === 'author' && (
          <Link href="/requests/new" className="btn btnPrimary">
            + Новая заявка
          </Link>
        )}
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="grid3">
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="filter-status">Статус</label>
            <select
              id="filter-status"
              className="select"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Все статусы</option>
              <option value="draft">Черновик (draft)</option>
              <option value="in_review">На согласовании (in_review)</option>
              <option value="returned">Возвращена (returned)</option>
              <option value="approved">Согласована (approved)</option>
              <option value="rejected">Отклонена (rejected)</option>
            </select>
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="filter-category">Категория</label>
            <select
              id="filter-category"
              className="select"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Все категории</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name} ({cat.code})
                </option>
              ))}
            </select>
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="filter-search">Поиск по заголовку</label>
            <input
              id="filter-search"
              type="text"
              className="input"
              placeholder="Введите фрагмент заголовка…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>
      </div>

      {error && <ErrorState message={error.message} onRetry={loadRequests} />}

      {loading && !data ? (
        <LoadingState text="Загрузка списка заявок…" />
      ) : data && data.items.length === 0 ? (
        <EmptyState
          title="Заявки не найдены"
          description="По текущим фильтрам нет ни одной заявки."
          actionHref={user?.role === 'author' ? '/requests/new' : undefined}
          actionLabel={user?.role === 'author' ? 'Создать первую заявку' : undefined}
        />
      ) : data ? (
        <div className="card" style={{ padding: 0 }}>
          <div className="tableWrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Заголовок</th>
                  <th>Категория</th>
                  <th>Сумма</th>
                  <th>Версия</th>
                  <th>Статус / Этап</th>
                  <th>Обновлена</th>
                  <th>Действия</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <Link
                        href={`/requests/${item.id}`}
                        style={{ fontWeight: 600, color: 'var(--primary)' }}
                      >
                        {item.title}
                      </Link>
                      <div className="muted" style={{ fontSize: '0.8rem' }}>
                        {item.requisites.organization} · ИНН {item.requisites.inn}
                      </div>
                    </td>
                    <td>{item.categoryName || item.categoryCode || '—'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {formatMoney(item.requisites.amount, item.requisites.currency)}
                    </td>
                    <td>v{item.currentVersionNumber}</td>
                    <td>
                      <span className={statusBadgeClass(item.status)}>
                        {statusLabel(item.status)}
                      </span>
                      {item.currentStage && (
                        <div className="muted" style={{ fontSize: '0.78rem', marginTop: 4 }}>
                          Этап {item.currentStage} из 2
                        </div>
                      )}
                    </td>
                    <td style={{ whiteSpace: 'nowrap', fontSize: '0.83rem' }}>
                      {new Date(item.updatedAt).toLocaleString('ru-RU')}
                    </td>
                    <td>
                      <div className="row">
                        <Link href={`/requests/${item.id}`} className="btn btnSm">
                          Открыть
                        </Link>
                        {user?.role === 'author' &&
                          (item.status === 'draft' || item.status === 'returned') && (
                            <Link
                              href={`/requests/${item.id}/edit`}
                              className="btn btnPrimary btnSm"
                            >
                              {item.status === 'returned' ? 'Новая версия' : 'Редактировать'}
                            </Link>
                          )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div
            className="spaceBetween"
            style={{ padding: '14px 18px', borderTop: '1px solid var(--border)' }}
          >
            <span className="muted" style={{ fontSize: '0.86rem' }}>
              Всего: {data.total} · Страница {data.page} из {data.totalPages}
            </span>
            <div className="row">
              <button
                type="button"
                className="btn btnSm"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Назад
              </button>
              <button
                type="button"
                className="btn btnSm"
                disabled={page >= data.totalPages || loading}
                onClick={() => setPage((p) => p + 1)}
              >
                Вперед
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
