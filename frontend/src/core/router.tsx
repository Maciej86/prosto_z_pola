import { createBrowserRouter } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { LoginPage, RegisterPage, ForgotPasswordPage } from '../pages/Login';
import { VerifyPage } from '../pages/Verify/VerifyPage';
import { ResetPasswordPage } from '../pages/ResetPassword/ResetPasswordPage';
import { AccountLayout } from '../pages/Account/AccountLayout';
import { OverviewPage } from '../pages/Account/overview/OverviewPage';
import { OffersList } from '../pages/Account/offer/OffersList';
import { OfferForm } from '../pages/Account/offer/OfferForm';
import { ReservationsPage } from '../pages/Account/reservations/ReservationsPage';
import { EventsPage } from '../pages/Account/events/EventsPage';
import { ReviewsPage } from '../pages/Account/reviews/ReviewsPage';
import { LocationPage } from '../pages/Account/location/LocationPage';
import { SettingsPage } from '../pages/Account/settings/SettingsPage';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { OffersPage } from '../pages/public/offers/OffersPage';
import { OfferPage } from '../pages/public/offers/OfferPage';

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
      { index: true, element: <OverviewPage /> },
      { path: 'oferty', element: <OffersList /> },
      { path: 'oferty/nowa', element: <OfferForm /> },
      { path: 'oferty/:id/edytuj', element: <OfferForm /> },
      { path: 'rezerwacje', element: <ReservationsPage /> },
      { path: 'wydarzenia', element: <EventsPage /> },
      { path: 'opinie', element: <ReviewsPage /> },
      { path: 'lokalizacja', element: <LocationPage /> },
      { path: 'ustawienia', element: <SettingsPage /> },
    ],
  },

  // Strony publiczne we wspólnej ramce z nawigacją
  {
    element: <Layout />,
    children: [
      { path: '/', element: <OffersPage /> },
      { path: '/oferta/:id', element: <OfferPage /> },
    ],
  },
]);
