import { createBrowserRouter } from 'react-router-dom';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { OffersPage } from './pages/OffersPage';
import { OfferPage } from './pages/OfferPage';
import { AddOfferPage } from './pages/AddOfferPage';

export const router = createBrowserRouter([
  // Logowanie poza wspólnym layoutem (własny, pełnoekranowy widok)
  { path: '/logowanie', element: <LoginPage /> },

  // Strony publiczne we wspólnej ramce z nawigacją
  {
    element: <Layout />,
    children: [
      { path: '/', element: <OffersPage /> },
      { path: '/oferta/:id', element: <OfferPage /> },
      { path: '/dodaj', element: <AddOfferPage /> },
    ],
  },
]);
