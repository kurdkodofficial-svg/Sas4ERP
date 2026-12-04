import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import { ReleasePortal } from './release/ReleasePortal.tsx';
import App from './App.tsx';
import './index.css';

// The release portal is the public front page; the full ERP remains
// reachable at #/app (configurable via VITE_ERP_APP_URL).
const isErpRoute = window.location.hash === '#/app' || window.location.pathname.startsWith('/app');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isErpRoute ? <App /> : <ReleasePortal />}
  </StrictMode>,
);
