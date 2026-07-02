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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MantineProvider theme={theme}>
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
