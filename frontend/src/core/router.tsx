import { createBrowserRouter } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { LoginPage, RegisterPage, ForgotPasswordPage } from '../pages/Login';
import { VerifyPage } from '../pages/Verify/VerifyPage';
import { ResetPasswordPage } from '../pages/ResetPassword/ResetPasswordPage';
import { AccountLayout } from '../pages/account/AccountLayout';
import { OverviewTab } from '../pages/account/tabs/OverviewTab';
import { OffersTab } from '../pages/account/tabs/OffersTab';
import { AddOfferTab } from '../pages/account/tabs/AddOfferTab';
import { ReservationsTab } from '../pages/account/tabs/ReservationsTab';
import { EventsTab } from '../pages/account/tabs/EventsTab';
import { ReviewsTab } from '../pages/account/tabs/ReviewsTab';
import { LocationTab } from '../pages/account/tabs/LocationTab';
import { SettingsTab } from '../pages/account/tabs/SettingsTab';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { OffersPage } from '../pages/OffersPage';
import { OfferPage } from '../pages/OfferPage';
import { AddOfferPage } from '../pages/AddOfferPage';

export const router = createBrowserRouter([
  // Auth poza wspólnym layoutem (własne, pełnoekranowe widoki split-screen)
  { path: '/logowanie', element: <LoginPage /> },
  { path: '/rejestracja', element: <RegisterPage /> },
  { path: '/przypomnij-haslo', element: <ForgotPasswordPage /> },
  { path: '/reset-hasla', element: <ResetPasswordPage /> },
  { path: '/verify', element: <VerifyPage /> },

  // Panel rolnika — trasa chroniona (inaczej redirect na logowanie). Ramka
  // (AppShell) + zagnieżdżone zakładki; każda ma własny URL.
  {
    path: '/konto',
    element: (
      <ProtectedRoute>
        <AccountLayout />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <OverviewTab /> },
      { path: 'oferty', element: <OffersTab /> },
      { path: 'oferty/nowa', element: <AddOfferTab /> },
      { path: 'rezerwacje', element: <ReservationsTab /> },
      { path: 'wydarzenia', element: <EventsTab /> },
      { path: 'opinie', element: <ReviewsTab /> },
      { path: 'lokalizacja', element: <LocationTab /> },
      { path: 'ustawienia', element: <SettingsTab /> },
    ],
  },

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
