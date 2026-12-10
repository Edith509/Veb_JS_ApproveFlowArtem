'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthSocket } from './AuthSocketProvider';
import styles from './Header.module.css';

const ROLE_LABELS: Record<string, string> = {
  author: 'Автор',
  reviewer: 'Проверяющий',
  admin: 'Администратор',
};

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, logout, socketStatus, notice, clearNotice } = useAuthSocket();

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  const wsLabel =
    socketStatus === 'connected'
      ? 'WS: Подключен'
      : socketStatus === 'reconnecting'
        ? 'WS: Переподключение…'
        : socketStatus === 'connecting'
          ? 'WS: Подключение…'
          : 'WS: Отключен';

  const wsDotClass =
    socketStatus === 'connected'
      ? styles.dotConnected
      : socketStatus === 'reconnecting' || socketStatus === 'connecting'
        ? styles.dotReconnecting
        : styles.dotDisconnected;

  const linkClass = (href: string) =>
    pathname === href || (href !== '/' && pathname.startsWith(`${href}/`))
      ? `${styles.navLink} ${styles.navLinkActive}`
      : styles.navLink;

  return (
    <>
      <header className={styles.header}>
        <div className={styles.inner}>
          <div className={styles.brandGroup}>
            <Link href="/" className={styles.brand}>
              ApproveFlow
            </Link>
            <nav className={styles.nav} aria-label="Основная навигация">
              <Link href="/requests" className={linkClass('/requests')}>
                Заявки
              </Link>
              <Link href="/approvals" className={linkClass('/approvals')}>
                Согласования
              </Link>
              <Link href="/reports" className={linkClass('/reports')}>
                Отчеты
              </Link>
              <Link href="/admin/categories" className={linkClass('/admin/categories')}>
                Категории
              </Link>
            </nav>
          </div>

          <div className={styles.right}>
            <span className={styles.wsPill} title="Статус реального времени Socket.IO">
              <span className={`${styles.dot} ${wsDotClass}`} />
              {wsLabel}
            </span>

            {isAuthenticated && user ? (
              <>
                <div className={styles.userChip}>
                  <strong>{user.fullName}</strong>
                  <span className={styles.userRole}>
                    {ROLE_LABELS[user.role] || user.role}
                    {user.reviewerStage ? ` · Этап ${user.reviewerStage}` : ''}
                  </span>
                </div>
                <button type="button" className="btn btnSm" onClick={handleLogout}>
                  Выйти
                </button>
              </>
            ) : (
              <div className="row">
                <Link href="/login" className="btn btnSm">
                  Вход
                </Link>
                <Link href="/register" className="btn btnPrimary btnSm">
                  Регистрация
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {notice && (
        <div className={styles.toast} role="status">
          <div>
            <div className={styles.toastTitle}>{notice.title}</div>
            <div className={styles.toastDetails}>{notice.details}</div>
          </div>
          <button
            type="button"
            className={styles.toastClose}
            onClick={clearNotice}
            aria-label="Закрыть уведомление"
          >
            ✕
          </button>
        </div>
      )}
    </>
  );
}
