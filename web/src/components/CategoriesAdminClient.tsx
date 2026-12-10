'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ApiError, apiRequest } from '@/lib/api';
import { Category } from '@/lib/types';
import { useAuthSocket } from './AuthSocketProvider';
import {
  EmptyState,
  ErrorState,
  ForbiddenState,
  LoadingState,
  UnauthenticatedState,
} from './StateViews';

export function CategoriesAdminClient() {
  const { token, user, isAuthenticated, reconnectTick } = useAuthSocket();

  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const loadCategories = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const list = await apiRequest<Category[]>('/categories?includeInactive=true', { token });
      setCategories(list);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err
          : new ApiError(500, 'UNKNOWN', 'Не удалось загрузить категории'),
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (isAuthenticated && user?.role === 'admin') {
      loadCategories();
    }
  }, [isAuthenticated, user?.role, loadCategories, reconnectTick]);

  if (!isAuthenticated) {
    return <UnauthenticatedState />;
  }

  if (user?.role !== 'admin') {
    return (
      <ForbiddenState message="Управление справочником категорий доступно только администратору (admin)." />
    );
  }

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setCode('');
    setDescription('');
    setIsActive(true);
    setFormError(null);
    setFieldErrors({});
  };

  const startEdit = (cat: Category) => {
    setEditingId(cat.id);
    setName(cat.name);
    setCode(cat.code);
    setDescription(cat.description || '');
    setIsActive(cat.isActive);
    setFormError(null);
    setFieldErrors({});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;

    setSaving(true);
    setFormError(null);
    setFieldErrors({});

    try {
      if (editingId) {
        await apiRequest(`/categories/${editingId}`, {
          method: 'PATCH',
          token,
          body: { name, code, description, isActive },
        });
      } else {
        await apiRequest('/categories', {
          method: 'POST',
          token,
          body: { name, code, description, isActive },
        });
      }
      resetForm();
      await loadCategories();
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
        setFieldErrors(err.fields);
      } else {
        setFormError('Не удалось сохранить категорию');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!token) return;
    try {
      await apiRequest(`/categories/${id}`, { method: 'DELETE', token });
      if (editingId === id) resetForm();
      await loadCategories();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Не удалось удалить категорию');
    }
  };

  return (
    <div>
      <div className="pageHeader">
        <div>
          <h1 className="pageTitle">Управление категориями</h1>
          <p className="pageSubtitle">
            Справочник кешируется в памяти сервера (Map, TTL 60 сек) и сбрасывается при изменениях
          </p>
        </div>
      </div>

      <form className="card" style={{ marginBottom: 18 }} onSubmit={handleSubmit}>
        <h3 style={{ margin: '0 0 12px', fontSize: '1rem' }}>
          {editingId ? 'Редактировать категорию' : 'Новая категория'}
        </h3>

        {formError && (
          <div className="alert alertError" role="alert">
            {formError}
          </div>
        )}

        <div className="grid2">
          <div className="field">
            <label htmlFor="cat-name">Название</label>
            <input
              id="cat-name"
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Маркетинг и мероприятия"
              required
            />
            {fieldErrors.name && <span className="fieldError">{fieldErrors.name}</span>}
          </div>

          <div className="field">
            <label htmlFor="cat-code">Код (латиница, цифры, _ и -)</label>
            <input
              id="cat-code"
              className="input"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="MARKETING"
              required
            />
            {fieldErrors.code && <span className="fieldError">{fieldErrors.code}</span>}
          </div>
        </div>

        <div className="field">
          <label htmlFor="cat-desc">Описание</label>
          <input
            id="cat-desc"
            className="input"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Краткое описание категории…"
          />
        </div>

        <div className="row" style={{ marginBottom: 14 }}>
          <label className="row" style={{ cursor: 'pointer', fontSize: '0.9rem' }}>
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            Активна для выбора в заявках
          </label>
        </div>

        <div className="row">
          <button type="submit" className="btn btnPrimary" disabled={saving}>
            {saving ? 'Сохранение…' : editingId ? 'Сохранить изменения' : 'Добавить категорию'}
          </button>
          {editingId && (
            <button type="button" className="btn" onClick={resetForm}>
              Отмена
            </button>
          )}
        </div>
      </form>

      {error && <ErrorState message={error.message} onRetry={loadCategories} />}

      {loading && categories.length === 0 ? (
        <LoadingState text="Загрузка категорий…" />
      ) : categories.length === 0 ? (
        <EmptyState
          title="Категории отсутствуют"
          description="Добавьте первую категорию с помощью формы выше."
        />
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <div className="tableWrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Код</th>
                  <th>Название</th>
                  <th>Описание</th>
                  <th>Статус</th>
                  <th>Действия</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((cat) => (
                  <tr key={cat.id}>
                    <td>
                      <code>{cat.code}</code>
                    </td>
                    <td>
                      <strong>{cat.name}</strong>
                    </td>
                    <td>{cat.description || '—'}</td>
                    <td>
                      <span className={cat.isActive ? 'badge badgeApproved' : 'badge badgeDraft'}>
                        {cat.isActive ? 'Активна' : 'Отключена'}
                      </span>
                    </td>
                    <td>
                      <div className="row">
                        <button
                          type="button"
                          className="btn btnSm"
                          onClick={() => startEdit(cat)}
                        >
                          Изменить
                        </button>
                        <button
                          type="button"
                          className="btn btnDanger btnSm"
                          onClick={() => handleDelete(cat.id)}
                        >
                          Удалить
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
