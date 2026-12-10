'use client';

import Link from 'next/link';
import { useAuthSocket } from './AuthSocketProvider';

export function HomeClient() {
  const { isAuthenticated, user } = useAuthSocket();

  return (
    <div className="card" style={{ padding: 28 }}>
      <h1 className="pageTitle" style={{ marginBottom: 8 }}>
        ApproveFlow — система последовательного согласования заявок
      </h1>
      <p className="muted" style={{ marginTop: 0, marginBottom: 20 }}>
        Двухэтапное согласование с оптимистичной блокировкой (MongoDB Transactions), иммутабельными
        версиями после возврата, персональными уведомлениями Socket.IO, GraphQL и потоковым CSV-экспортом.
      </p>

      {isAuthenticated && user ? (
        <div>
          <p style={{ marginTop: 0 }}>
            Вы вошли как <strong>{user.fullName}</strong> (<code>{user.role}</code>).
          </p>
          <div className="row">
            <Link href="/requests" className="btn btnPrimary">
              Перейти к заявкам
            </Link>
            {user.role === 'author' && (
              <Link href="/requests/new" className="btn">
                Создать новую заявку
              </Link>
            )}
            {user.role === 'reviewer' && (
              <Link href="/approvals" className="btn">
                Открыть очередь согласований
              </Link>
            )}
            {user.role === 'admin' && (
              <Link href="/admin/categories" className="btn">
                Управление категориями
              </Link>
            )}
            {(user.role === 'admin' || user.role === 'reviewer') && (
              <Link href="/reports" className="btn">
                Отчеты и CSV
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div className="row">
          <Link href="/login" className="btn btnPrimary">
            Войти в систему
          </Link>
          <Link href="/register" className="btn">
            Регистрация автора
          </Link>
        </div>
      )}
    </div>
  );
}
