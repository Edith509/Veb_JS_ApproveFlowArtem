'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { ApiError, apiRequest, statusBadgeClass, statusLabel } from '@/lib/api';
import { Category, RequestDetail } from '@/lib/types';
import { useAuthSocket } from './AuthSocketProvider';
import {
  ConflictBanner,
  ErrorState,
  ForbiddenState,
  LoadingState,
  UnauthenticatedState,
} from './StateViews';

interface Props {
  mode: 'create' | 'edit';
  requestId?: string;
}

export function RequestEditorClient({ mode, requestId }: Props) {
  const router = useRouter();
  const { token, user, isAuthenticated, reconnectTick } = useAuthSocket();

  const [categories, setCategories] = useState<Category[]>([]);
  const [serverRequest, setServerRequest] = useState<RequestDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<ApiError | null>(null);

  // Form fields
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [content, setContent] = useState('');
  const [organization, setOrganization] = useState('');
  const [inn, setInn] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('RUB');
  const [accountNumber, setAccountNumber] = useState('');
  const [reqComment, setReqComment] = useState('');

  const [guardVersion, setGuardVersion] = useState<number>(1);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [conflictMsg, setConflictMsg] = useState<string | null>(null);
  const [refreshingConflict, setRefreshingConflict] = useState(false);

  const loadInitial = useCallback(
    async (preserveFormValues = false) => {
      if (!token) return;
      if (!preserveFormValues) setLoading(true);
      setLoadError(null);

      try {
        const cats = await apiRequest<Category[]>('/categories', { token });
        setCategories(cats);

        if (mode === 'create') {
          if (!preserveFormValues && cats.length > 0) {
            setCategoryId((prev) => prev || cats[0].id);
          }
          setLoading(false);
          return;
        }

        if (!requestId) return;
        const detail = await apiRequest<RequestDetail>(`/requests/${requestId}`, { token });
        setServerRequest(detail);
        setGuardVersion(detail.guardVersion);

        if (!preserveFormValues) {
          setTitle(detail.title);
          setCategoryId(detail.categoryId);
          setOrganization(detail.requisites.organization);
          setInn(detail.requisites.inn);
          setAmount(String(detail.requisites.amount));
          setCurrency(detail.requisites.currency);
          setAccountNumber(detail.requisites.accountNumber || '');
          setReqComment(detail.requisites.comment || '');
          const latestVersion = detail.versions[detail.versions.length - 1];
          setContent(latestVersion?.content || '');
        }
      } catch (err) {
        setLoadError(
          err instanceof ApiError
            ? err
            : new ApiError(500, 'UNKNOWN', 'Ошибка загрузки формы'),
        );
      } finally {
        setLoading(false);
      }
    },
    [token, mode, requestId],
  );

  useEffect(() => {
    if (isAuthenticated && user?.role === 'author') {
      loadInitial(false);
    } else {
      setLoading(false);
    }
  }, [isAuthenticated, user?.role, loadInitial]);

  // On Socket.IO reconnect, refresh server metadata without overwriting unsaved form inputs
  useEffect(() => {
    if (isAuthenticated && user?.role === 'author' && reconnectTick > 0) {
      loadInitial(true);
    }
  }, [reconnectTick, isAuthenticated, user?.role, loadInitial]);

  if (!isAuthenticated) {
    return <UnauthenticatedState />;
  }

  if (user?.role !== 'author') {
    return (
      <ForbiddenState message="Создание и редактирование заявок доступно только пользователям с ролью author." />
    );
  }

  if (loading) {
    return <LoadingState text="Загрузка данных заявки…" />;
  }

  if (loadError) {
    if (loadError.status === 403) {
      return <ForbiddenState message={loadError.message} />;
    }
    return <ErrorState message={loadError.message} onRetry={() => loadInitial(false)} />;
  }

  const isReturnedNewVersion = mode === 'edit' && serverRequest?.status === 'returned';
  const isEditable =
    mode === 'create' ||
    serverRequest?.status === 'draft' ||
    serverRequest?.status === 'returned';

  const handleRefreshKeepDraft = async () => {
    if (!token || !requestId) return;
    setRefreshingConflict(true);
    try {
      const fresh = await apiRequest<RequestDetail>(`/requests/${requestId}`, { token });
      setServerRequest(fresh);
      setGuardVersion(fresh.guardVersion);
      setConflictMsg(null);
      setSubmitError(null);
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : 'Не удалось обновить данные');
    } finally {
      setRefreshingConflict(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;

    setSubmitting(true);
    setSubmitError(null);
    setFieldErrors({});
    setConflictMsg(null);

    const requisitesPayload = {
      organization,
      inn,
      amount: Number(amount),
      currency,
      accountNumber,
      comment: reqComment,
    };

    try {
      if (mode === 'create') {
        const created = await apiRequest<RequestDetail>('/requests', {
          method: 'POST',
          token,
          body: {
            title,
            categoryId,
            content,
            requisites: requisitesPayload,
          },
        });
        router.push(`/requests/${created.id}`);
        return;
      }

      if (!requestId) return;

      if (isReturnedNewVersion) {
        const updated = await apiRequest<RequestDetail>(`/requests/${requestId}/versions`, {
          method: 'POST',
          token,
          body: {
            title,
            categoryId,
            content,
            requisites: requisitesPayload,
            guardVersion,
          },
        });
        router.push(`/requests/${updated.id}`);
      } else {
        const updated = await apiRequest<RequestDetail>(`/requests/${requestId}`, {
          method: 'PATCH',
          token,
          body: {
            title,
            categoryId,
            content,
            requisites: requisitesPayload,
            guardVersion,
          },
        });
        router.push(`/requests/${updated.id}`);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setConflictMsg(err.message);
        } else {
          setSubmitError(err.message);
          setFieldErrors(err.fields);
        }
      } else {
        setSubmitError('Не удалось сохранить заявку');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const previousVersion =
    serverRequest?.versions[serverRequest.versions.length - 1] ?? null;

  return (
    <div>
      <div className="pageHeader">
        <div>
          <h1 className="pageTitle">
            {mode === 'create'
              ? 'Новая заявка (Версия 1)'
              : isReturnedNewVersion
                ? `Создание версии ${serverRequest.currentVersionNumber + 1} после возврата`
                : `Редактирование черновика (v${serverRequest?.currentVersionNumber ?? 1})`}
          </h1>
          {serverRequest && (
            <div className="row" style={{ marginTop: 6 }}>
              <span className={statusBadgeClass(serverRequest.status)}>
                {statusLabel(serverRequest.status)}
              </span>
              <span className="muted" style={{ fontSize: '0.84rem' }}>
                guardVersion: {guardVersion}
              </span>
            </div>
          )}
        </div>
        <Link
          href={mode === 'edit' && requestId ? `/requests/${requestId}` : '/requests'}
          className="btn"
        >
          ← Назад
        </Link>
      </div>

      {!isEditable && serverRequest && (
        <div className="alert alertInfo">
          Заявка находится в статусе <strong>{statusLabel(serverRequest.status)}</strong> и недоступна для редактирования.
        </div>
      )}

      {isReturnedNewVersion && serverRequest && (
        <div className="alert alertWarning">
          <strong>Заявка возвращена проверяющим:</strong>{' '}
          {serverRequest.lastReturnReason || 'Причина не указана'}
          <div style={{ marginTop: 6, fontSize: '0.88rem' }}>
            Текст версии v{serverRequest.currentVersionNumber} неизменяем (immutable). Сохранение создаст новую версию{' '}
            <strong>v{serverRequest.currentVersionNumber + 1}</strong>; после повторной отправки согласование начнется заново с Этапа 1.
          </div>
        </div>
      )}

      {conflictMsg && (
        <ConflictBanner
          message={conflictMsg}
          onRefreshKeepDraft={handleRefreshKeepDraft}
          refreshing={refreshingConflict}
        />
      )}

      {submitError && (
        <div className="alert alertError" role="alert">
          {submitError}
        </div>
      )}

      {isReturnedNewVersion && previousVersion && (
        <div className="card" style={{ marginBottom: 16, background: 'var(--surface-muted)' }}>
          <div style={{ fontWeight: 600, marginBottom: 6 }}>
            Зафиксированная версия v{previousVersion.versionNumber} (только чтение)
          </div>
          <pre
            style={{
              margin: 0,
              whiteSpace: 'pre-wrap',
              fontFamily: 'inherit',
              fontSize: '0.9rem',
            }}
          >
            {previousVersion.content}
          </pre>
        </div>
      )}

      <form className="card" onSubmit={handleSubmit}>
        <div className="grid2">
          <div className="field">
            <label htmlFor="req-title">Заголовок заявки</label>
            <input
              id="req-title"
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={!isEditable}
              required
            />
            {fieldErrors.title && <span className="fieldError">{fieldErrors.title}</span>}
          </div>

          <div className="field">
            <label htmlFor="req-category">Категория</label>
            <select
              id="req-category"
              className="select"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              disabled={!isEditable}
              required
            >
              <option value="">Выберите категорию</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name} ({cat.code})
                </option>
              ))}
            </select>
            {fieldErrors.categoryId && <span className="fieldError">{fieldErrors.categoryId}</span>}
          </div>
        </div>

        <h3 style={{ margin: '10px 0 12px', fontSize: '1rem' }}>Реквизиты (requisites)</h3>
        <div className="grid2">
          <div className="field">
            <label htmlFor="req-org">Организация</label>
            <input
              id="req-org"
              className="input"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              placeholder="ООО «Альфа Поставка»"
              disabled={!isEditable}
              required
            />
            {fieldErrors['requisites.organization'] && (
              <span className="fieldError">{fieldErrors['requisites.organization']}</span>
            )}
          </div>

          <div className="field">
            <label htmlFor="req-inn">ИНН (10 или 12 цифр)</label>
            <input
              id="req-inn"
              className="input"
              value={inn}
              onChange={(e) => setInn(e.target.value)}
              placeholder="7707083893"
              disabled={!isEditable}
              required
            />
            {fieldErrors['requisites.inn'] && (
              <span className="fieldError">{fieldErrors['requisites.inn']}</span>
            )}
          </div>
        </div>

        <div className="grid3">
          <div className="field">
            <label htmlFor="req-amount">Сумма</label>
            <input
              id="req-amount"
              type="number"
              min="0"
              step="0.01"
              className="input"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              disabled={!isEditable}
              required
            />
            {fieldErrors['requisites.amount'] && (
              <span className="fieldError">{fieldErrors['requisites.amount']}</span>
            )}
          </div>

          <div className="field">
            <label htmlFor="req-currency">Валюта</label>
            <select
              id="req-currency"
              className="select"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              disabled={!isEditable}
            >
              <option value="RUB">RUB</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="KZT">KZT</option>
            </select>
            {fieldErrors['requisites.currency'] && (
              <span className="fieldError">{fieldErrors['requisites.currency']}</span>
            )}
          </div>

          <div className="field">
            <label htmlFor="req-account">Расчетный счет (опц.)</label>
            <input
              id="req-account"
              className="input"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              disabled={!isEditable}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="req-reqcomment">Комментарий к реквизитам (опц.)</label>
          <input
            id="req-reqcomment"
            className="input"
            value={reqComment}
            onChange={(e) => setReqComment(e.target.value)}
            disabled={!isEditable}
          />
        </div>

        <div className="field">
          <label htmlFor="req-content">
            {isReturnedNewVersion
              ? `Текст новой версии v${(serverRequest?.currentVersionNumber ?? 1) + 1}`
              : 'Текст заявки'}
          </label>
          <textarea
            id="req-content"
            className="textarea"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Подробное обоснование заявки (минимум 10 символов)…"
            disabled={!isEditable}
            required
          />
          {fieldErrors.content && <span className="fieldError">{fieldErrors.content}</span>}
        </div>

        <div className="row" style={{ marginTop: 18 }}>
          <button
            type="submit"
            className="btn btnPrimary"
            disabled={!isEditable || submitting}
          >
            {submitting
              ? 'Сохранение…'
              : mode === 'create'
                ? 'Создать черновик'
                : isReturnedNewVersion
                  ? `Создать версию v${(serverRequest?.currentVersionNumber ?? 1) + 1}`
                  : 'Сохранить изменения'}
          </button>
          <Link href="/requests" className="btn">
            Отмена
          </Link>
        </div>
      </form>
    </div>
  );
}
