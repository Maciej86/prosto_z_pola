import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { DatesProvider } from '@mantine/dates';
import { RouterProvider } from 'react-router-dom';
import '@mantine/core/styles.css';
import '@mantine/notifications/styles.css';
import '@mantine/tiptap/styles.css';
import '@mantine/dropzone/styles.css';
import '@mantine/dates/styles.css';
import '@mantine/charts/styles.css';
import 'dayjs/locale/pl';
import 'leaflet/dist/leaflet.css';
import './index.css';
import './core/i18n';
import { theme } from './core/theme';
import { router } from './core/router';
import { AuthProvider } from './core/auth/AuthContext';

const container = document.getElementById('root')!;

const mount = () =>
  createRoot(container).render(
    <StrictMode>
      <MantineProvider theme={theme} defaultColorScheme="light">
        <DatesProvider settings={{ locale: 'pl', firstDayOfWeek: 1 }}>
          {/* Powiadomienia wysuwają się od góry ekranu; autoClose dłuższy niż
              domyślne 4 s, żeby zdążyć przeczytać (pojedyncze powiadomienia mogą
              nadpisać ten czas własnym `autoClose`). */}
          <Notifications position="top-center" autoClose={6000} />
          <AuthProvider>
            <RouterProvider router={router} />
          </AuthProvider>
        </DatesProvider>
      </MantineProvider>
    </StrictMode>,
  );

// Prerenderowane landingi (gotowy HTML w #root): montujemy React dopiero, gdy leniwa
// trasa się wczyta — inaczej treść na moment by zniknęła (pusty fallback routera).
if (container.hasChildNodes() && !router.state.initialized) {
  const unsubscribe = router.subscribe((state) => {
    if (state.initialized) {
      unsubscribe();
      mount();
    }
  });
} else {
  mount();
}
