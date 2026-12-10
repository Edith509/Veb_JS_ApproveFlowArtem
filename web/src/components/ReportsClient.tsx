'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ApiError, apiRequest, downloadCsvReport } from '@/lib/api';
import { ReportSummaryResponse } from '@/lib/types';
import { useAuthSocket } from './AuthSocketProvider';
import {
  EmptyState,
  ErrorState,
  ForbiddenState,
  LoadingState,
  UnauthenticatedState,
} from './StateViews';

export function ReportsClient() {
  const { token, user, isAuthenticated, reconnectTick } = useAuthSocket();

  const [report, setReport] = useState<ReportSummaryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const [downloading, setDownloading] = useState(false);
  const [csvError, setCsvError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<ReportSummaryResponse>('/reports/approvals', { token });
      setReport(data);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err
          : new ApiError(500, 'UNKNOWN', 'Не удалось загрузить отчет'),
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (isAuthenticated && (user?.role === 'admin' || user?.role === 'reviewer')) {
      loadReport();
    }
  }, [isAuthenticated, user?.role, loadReport, reconnectTick]);

  if (!isAuthenticated) {
    return <UnauthenticatedState />;
  }

  if (user?.role !== 'admin' && user?.role !== 'reviewer') {
    return (
      <ForbiddenState message="Просмотр отчетов и экспорт CSV доступны только ролям reviewer и admin." />
    );
  }

  const handleDownloadCsv = async () => {
    if (!token) return;
    setDownloading(true);
    setCsvError(null);
    try {
      await downloadCsvReport(token);
    } catch (err) {
      setCsvError(err instanceof ApiError ? err.message : 'Ошибка скачивания CSV');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div>
      <div className="pageHeader">
        <div>
          <h1 className="pageTitle">Отчеты и экспорт</h1>
          <p className="pageSubtitle">
            Обезличенная сводка через report-service и потоковый экспорт CSV с защитой от CSV-инъекций
          </p>
        </div>

        <div className="row">
          <button type="button" className="btn" onClick={loadReport} disabled={loading}>
            Обновить сводку
          </button>
          <button
            type="button"
            className="btn btnPrimary"
            disabled={downloading}
            onClick={handleDownloadCsv}
          >
            {downloading ? 'Формирование CSV…' : 'Скачать CSV (stream)'}
          </button>
        </div>
      </div>

      {csvError && (
        <ErrorState
          title="Ошибка экспорта CSV"
          message={csvError}
          onRetry={handleDownloadCsv}
        />
      )}

      {error?.status === 403 ? (
        <ForbiddenState message={error.message} />
      ) : error ? (
        <ErrorState
          title={
            error.status === 503
              ? '503 — Сервис отчетов временно недоступен'
              : 'Ошибка загрузки сводки'
          }
          message={error.message}
          onRetry={loadReport}
        />
      ) : loading && !report ? (
        <LoadingState text="Агрегация обезличенных фактов через report-service…" />
      ) : report && report.groups.length === 0 ? (
        <EmptyState
          title="Нет данных для отчета"
          description="После отправки заявок на согласование здесь появится сводная статистика."
        />
      ) : report ? (
        <>
          <div className="grid3" style={{ marginBottom: 16 }}>
            <div className="card">
              <div className="muted" style={{ fontSize: '0.82rem' }}>Обезличенных записей</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, marginTop: 4 }}>
                {report.totalFacts}
                <span className="muted" style={{ fontSize: '0.85rem', fontWeight: 400 }}>
                  {' '}
                  / {report.maxFactsLimit}
                </span>
              </div>
            </div>
            <div className="card">
              <div className="muted" style={{ fontSize: '0.82rem' }}>Групп в сводке</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, marginTop: 4 }}>
                {report.totalGroups}
              </div>
            </div>
            <div className="card">
              <div className="muted" style={{ fontSize: '0.82rem' }}>Общая сумма фактов</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 700, marginTop: 4 }}>
                {new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(
                  report.overallSum,
                )}
              </div>
            </div>
          </div>

          <div className="card" style={{ padding: 0 }}>
            <div className="tableWrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Группа (Категория / Этап / Статус)</th>
                    <th>Кол-во</th>
                    <th>Сумма</th>
                    <th>Среднее</th>
                    <th>Мин</th>
                    <th>Макс</th>
                  </tr>
                </thead>
                <tbody>
                  {report.groups.map((row) => (
                    <tr key={row.group}>
                      <td>
                        <strong>{row.group}</strong>
                      </td>
                      <td>{row.count}</td>
                      <td>{row.sum.toLocaleString('ru-RU')}</td>
                      <td>{row.avg.toLocaleString('ru-RU')}</td>
                      <td>{row.min.toLocaleString('ru-RU')}</td>
                      <td>{row.max.toLocaleString('ru-RU')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
