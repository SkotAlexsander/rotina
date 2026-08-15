import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// Tipografia local — nada é buscado na rede (ver §5 da auditoria).
import '@fontsource-variable/plus-jakarta-sans';

import '@ui/tokens.css';
import '@ui/global.css';

import { ProvedorDoApp } from '@estado/AppContext';
import { registrarServiceWorker } from '@servicos/notificador';
import { App } from './App';

const raiz = document.getElementById('raiz');
if (!raiz) throw new Error('Elemento #raiz não encontrado no index.html');

createRoot(raiz).render(
  <StrictMode>
    <ProvedorDoApp>
      <App />
    </ProvedorDoApp>
  </StrictMode>,
);

// Libera as transições de tema só depois da primeira pintura, senão o app
// "desbota" ao abrir.
requestAnimationFrame(() => {
  document.documentElement.setAttribute('data-tema-pronto', '');
});

/*
 * O service worker entra DEPOIS da primeira pintura.
 *
 * Registrar antes disputaria banda e processamento com o que a Marina está
 * esperando ver. Ele serve para a SEGUNDA abertura (offline e aviso em segundo
 * plano) — não tem pressa nenhuma na primeira.
 */
void registrarServiceWorker();
