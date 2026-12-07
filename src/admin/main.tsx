import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/admin.css';
import { AdminApp } from './AdminApp';

// No inline script in admin.html (strict CSP). Light theme only: the theme store is never loaded (D-197).
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AdminApp />
  </StrictMode>,
);
