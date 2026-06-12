import { createBrowserRouter } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { LoginPage, RegisterPage, ForgotPasswordPage } from '../pages/Login';
import { VerifyPage } from '../pages/Verify/VerifyPage';
import { ResetPasswordPage } from '../pages/ResetPassword/ResetPasswordPage';
import { AccountPage } from '../pages/account/AccountPage';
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

  // Trasa chroniona — dostęp tylko dla zalogowanych (inaczej redirect na logowanie)
  {
    path: '/konto',
    element: (
      <ProtectedRoute>
        <AccountPage />
      </ProtectedRoute>
    ),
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
