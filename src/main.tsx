import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import './index.css';
import { brand } from './config/brand';
import App from './App';
import { registerSW } from 'virtual:pwa-register';

// Aplica a marca (cores e fonte) a partir de src/config/brand.ts
const root = document.documentElement;
root.style.setProperty('--brand-primary', brand.primary);
root.style.setProperty('--brand-secondary', brand.secondary);
root.style.setProperty('--brand-font', brand.fontFamily);
document.title = brand.appName;

registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Ferramentas de depuração (só em desenvolvimento)
if (import.meta.env.DEV) {
  void import('./data/store').then((m) => Object.assign(window, { __dkasa: m }));
}
