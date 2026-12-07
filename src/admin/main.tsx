import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/admin.css';
import { AdminApp } from './AdminApp';

// No inline script in admin.html (strict CSP). Light theme only: the theme store is never loaded (D-197).
async function start() {
  // Written out literally so the production build drops the mock API and its demo data.
  if (import.meta.env.MODE === 'mock') await (await import('./mocks/browser')).startAdminMocks();
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <AdminApp />
    </StrictMode>,
  );
}
void start();
