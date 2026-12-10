'use client';

import Link from 'next/link';
import React, { useCallback, useEffect, useState } from 'react';
import { ApiError, apiRequest, formatMoney, statusBadgeClass, statusLabel } from '@/lib/api';
import { RequestDetail } from '@/lib/types';
import { useAuthSocket } from './AuthSocketProvider';
import {
  ConflictBanner,
  ErrorState,
  ForbiddenState,
  LoadingState,
  UnauthenticatedState,
} from './StateViews';

export function RequestDetailClient({ requestId }: { requestId: string }) {
  const { token, user, isAuthenticated, realtimeTick } = useAuthSocket();

  const [detail, setDetail] = useState<RequestDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [conflictMsg, setConflictMsg] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<RequestDetail>(`/requests/${requestId}`, { token });
      setDetail(res);
      setConflictMsg(null);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err
          : new ApiError(500, 'UNKNOWN', 'Не удалось загрузить карточку заявки'),
      );
    } finally {
      setLoading(false);
    }
  }, [token, requestId]);

  useEffect(() => {
    if (isAuthenticated) {
      loadDetail();
    } else {
      setLoading(false);
    }
  }, [isAuthenticated, loadDetail, realtimeTick]);

  if (!isAuthenticated) {
    return <UnauthenticatedState />;
  }

  if (loading && !detail) {
    return <LoadingState text="Загрузка карточки заявки…" />;
  }

  if (error) {
    if (error.status === 403) {
      return <ForbiddenState message={error.message} />;
    }
    return (
      <ErrorState
        title={error.status === 404 ? '404 — Заявка не найдена' : 'Ошибка загрузки'}
        message={error.message}
        onRetry={loadDetail}
      />
    );
  }

  if (!detail) return null;

  const isAuthorOwner = user?.role === 'author' && detail.authorId === user.id;

  const handleSubmitForReview = async () => {
    if (!token) return;
    setSubmitting(true);
    setActionError(null);
    setConflictMsg(null);
    try {
      const updated = await apiRequest<RequestDetail>(`/requests/${detail.id}/submit`, {
        method: 'POST',
        token,
        body: { guardVersion: detail.guardVersion },
      });
      setDetail(updated);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflictMsg(err.message);
      } else {
        setActionError(err instanceof ApiError ? err.message : 'Не удалось отправить заявку');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div className="pageHeader">
        <div>
          <h1 className="pageTitle">{detail.title}</h1>
          <div className="row" style={{ marginTop: 8 }}>
            <span className={statusBadgeClass(detail.status)}>
              {statusLabel(detail.status)}
            </span>
            <span className="muted" style={{ fontSize: '0.86rem' }}>
              Версия v{detail.currentVersionNumber}
            </span>
            <span className="muted" style={{ fontSize: '0.86rem' }}>
              guardVersion: {detail.guardVersion}
            </span>
            {detail.currentStage && (
              <span className="badge badgeInReview">
                Активный этап: {detail.currentStage} из 2
              </span>
            )}
          </div>
        </div>

        <div className="row">
          <Link href="/requests" className="btn">
            ← К списку
          </Link>
          {isAuthorOwner && detail.status === 'draft' && (
            <>
              <Link href={`/requests/${detail.id}/edit`} className="btn">
                Редактировать черновик
              </Link>
              <button
                type="button"
                className="btn btnPrimary"
                disabled={submitting}
                onClick={handleSubmitForReview}
              >
                {submitting ? 'Отправка…' : 'Отправить на согласование'}
              </button>
            </>
          )}
          {isAuthorOwner && detail.status === 'returned' && (
            <Link href={`/requests/${detail.id}/edit`} className="btn btnWarning">
              Создать версию v{detail.currentVersionNumber + 1}
            </Link>
          )}
        </div>
      </div>

      {conflictMsg && (
        <ConflictBanner message={conflictMsg} onRefreshKeepDraft={loadDetail} />
      )}

      {actionError && <ErrorState message={actionError} onRetry={loadDetail} />}

      {detail.status === 'returned' && detail.lastReturnReason && (
        <div className="alert alertWarning">
          <strong>Причина возврата:</strong> {detail.lastReturnReason}
        </div>
      )}

      {/* 2-Stage Progress */}
      <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ margin: '0 0 12px', fontSize: '1rem' }}>Прогресс согласования</h3>
        <div className="grid2">
          {[1, 2].map((stageNum) => {
            const stageApprovals = detail.approvals.filter(
              (a) => a.versionNumber === detail.currentVersionNumber && a.stageNumber === stageNum,
            );
            const latest = stageApprovals[stageApprovals.length - 1];
            const isCurrent = detail.status === 'in_review' && detail.currentStage === stageNum;
            return (
              <div
                key={stageNum}
                style={{
                  border: `1px solid ${isCurrent ? 'var(--primary)' : 'var(--border)'}`,
                  background: isCurrent ? 'var(--primary-soft)' : 'var(--surface-muted)',
                  borderRadius: 8,
                  padding: 14,
                }}
              >
                <div className="spaceBetween">
                  <strong>Этап {stageNum}</strong>
                  {latest ? (
                    <span className={statusBadgeClass(latest.status)}>
                      {statusLabel(latest.status)}
                    </span>
                  ) : (
                    <span className="muted" style={{ fontSize: '0.82rem' }}>
                      Не запущен
                    </span>
                  )}
                </div>
                {latest && (
                  <div className="muted" style={{ fontSize: '0.83rem', marginTop: 6 }}>
                    Проверяющий: {latest.reviewerName || latest.reviewerEmail || latest.reviewerId}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Requisites & Meta */}
      <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ margin: '0 0 12px', fontSize: '1rem' }}>Реквизиты и параметры</h3>
        <div className="grid3">
          <div>
            <div className="muted" style={{ fontSize: '0.8rem' }}>Категория</div>
            <strong>{detail.categoryName || detail.categoryCode || '—'}</strong>
          </div>
          <div>
            <div className="muted" style={{ fontSize: '0.8rem' }}>Организация</div>
            <strong>{detail.requisites.organization}</strong>
          </div>
          <div>
            <div className="muted" style={{ fontSize: '0.8rem' }}>ИНН</div>
            <strong>{detail.requisites.inn}</strong>
          </div>
          <div>
            <div className="muted" style={{ fontSize: '0.8rem' }}>Сумма</div>
            <strong>{formatMoney(detail.requisites.amount, detail.requisites.currency)}</strong>
          </div>
          <div>
            <div className="muted" style={{ fontSize: '0.8rem' }}>Расчетный счет</div>
            <strong>{detail.requisites.accountNumber || '—'}</strong>
          </div>
          <div>
            <div className="muted" style={{ fontSize: '0.8rem' }}>Автор</div>
            <strong>{detail.authorName || detail.authorEmail || detail.authorId}</strong>
          </div>
        </div>
        {detail.requisites.comment && (
          <div style={{ marginTop: 12, fontSize: '0.9rem' }}>
            <span className="muted">Комментарий к реквизитам: </span>
            {detail.requisites.comment}
          </div>
        )}
      </div>

      {/* Versions History */}
      <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ margin: '0 0 12px', fontSize: '1rem' }}>
          История версий ({detail.versions.length})
        </h3>
        {detail.versions.map((ver) => (
          <div
            key={ver.id}
            style={{
              border: '1px solid var(--border)',
              borderRadius: 8,
              padding: 14,
              marginBottom: 10,
              background:
                ver.versionNumber === detail.currentVersionNumber
                  ? 'var(--surface)'
                  : 'var(--surface-muted)',
            }}
          >
            <div className="spaceBetween" style={{ marginBottom: 8 }}>
              <div className="row">
                <strong>Версия v{ver.versionNumber}</strong>
                {ver.versionNumber === detail.currentVersionNumber && (
                  <span className="badge badgeInReview">Текущая</span>
                )}
                {ver.isImmutable ? (
                  <span className="badge badgeDraft">Иммутабельна</span>
                ) : (
                  <span className="badge badgeApproved">Редактируемый черновик</span>
                )}
              </div>
              <span className="muted" style={{ fontSize: '0.8rem' }}>
                {new Date(ver.createdAt).toLocaleString('ru-RU')}
              </span>
            </div>
            <pre
              style={{
                margin: 0,
                whiteSpace: 'pre-wrap',
                fontFamily: 'inherit',
                fontSize: '0.92rem',
              }}
            >
              {ver.content}
            </pre>
          </div>
        ))}
      </div>

      {/* Approvals Timeline */}
      <div className="card">
        <h3 style={{ margin: '0 0 12px', fontSize: '1rem' }}>
          История решений ({detail.approvals.length})
        </h3>
        {detail.approvals.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            Заявка еще не отправлялась на согласование.
          </p>
        ) : (
          <div className="tableWrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Версия</th>
                  <th>Этап</th>
                  <th>Проверяющий</th>
                  <th>Решение</th>
                  <th>Причина / Комментарий</th>
                  <th>Дата</th>
                </tr>
              </thead>
              <tbody>
                {detail.approvals.map((app) => (
                  <tr key={app.id}>
                    <td>v{app.versionNumber}</td>
                    <td>Этап {app.stageNumber}</td>
                    <td>{app.reviewerName || app.reviewerEmail || app.reviewerId}</td>
                    <td>
                      <span className={statusBadgeClass(app.status)}>
                        {statusLabel(app.status)}
                      </span>
                    </td>
                    <td>
                      {app.reason && (
                        <div>
                          <strong>Причина возврата:</strong> {app.reason}
                        </div>
                      )}
                      {app.comment && <div>{app.comment}</div>}
                      {!app.reason && !app.comment && '—'}
                    </td>
                    <td style={{ whiteSpace: 'nowrap', fontSize: '0.82rem' }}>
                      {app.decidedAt
                        ? new Date(app.decidedAt).toLocaleString('ru-RU')
                        : 'Ожидает'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
