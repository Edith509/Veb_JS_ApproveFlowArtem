const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

export interface UnifiedErrorPayload {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
  };
}

export class ApiError extends Error {
  status: number;
  code: string;
  fields: Record<string, string>;

  constructor(
    status: number,
    code: string,
    message: string,
    fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Не удалось подключиться к серверу API');
  }

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json().catch(() => null)
    : null;

  if (!res.ok) {
    const errObj = (data as UnifiedErrorPayload | null)?.error;
    throw new ApiError(
      res.status,
      errObj?.code || 'HTTP_ERROR',
      errObj?.message || `Ошибка сервера (HTTP ${res.status})`,
      errObj?.fields || {},
    );
  }

  return data as T;
}

export async function downloadCsvReport(token: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/reports/export.csv`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Не удалось подключиться к серверу для скачивания CSV');
  }

  if (!res.ok) {
    const data = await res.json().catch(() => null);
    const errObj = (data as UnifiedErrorPayload | null)?.error;
    throw new ApiError(
      res.status,
      errObj?.code || 'EXPORT_FAILED',
      errObj?.message || `Не удалось экспортировать CSV (HTTP ${res.status})`,
      errObj?.fields || {},
    );
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'approveflow-requests.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function statusLabel(status: string): string {
  switch (status) {
    case 'draft':
      return 'Черновик';
    case 'in_review':
      return 'На согласовании';
    case 'returned':
      return 'Возвращена';
    case 'approved':
      return 'Согласована';
    case 'rejected':
      return 'Отклонена';
    case 'pending':
      return 'Ожидает решения';
    default:
      return status;
  }
}

export function statusBadgeClass(status: string): string {
  switch (status) {
    case 'draft':
      return 'badge badgeDraft';
    case 'in_review':
    case 'pending':
      return 'badge badgeInReview';
    case 'returned':
      return 'badge badgeReturned';
    case 'approved':
      return 'badge badgeApproved';
    case 'rejected':
      return 'badge badgeRejected';
    default:
      return 'badge badgeDraft';
  }
}

export function formatMoney(amount: number, currency: string): string {
  return `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(amount)} ${currency}`;
}
