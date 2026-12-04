import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import { ReleasePortal } from './release/ReleasePortal.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ReleasePortal />
  </StrictMode>,
);
