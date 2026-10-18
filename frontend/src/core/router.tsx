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
import { MessagesLayout } from '../pages/Account/messages/MessagesLayout';
import { MessagesEmpty } from '../pages/Account/messages/MessagesEmpty';
import { ConversationView } from '../pages/Account/messages/ConversationView';
import { AdminThreadView } from '../pages/Account/messages/AdminThreadView';
import { EventsPage } from '../pages/Account/events/EventsPage';
import { EventForm } from '../pages/Account/events/EventForm';
import { ReviewsPage } from '../pages/Account/reviews/ReviewsPage';
import { AnnouncementsPage } from '../pages/Account/announcements/AnnouncementsPage';
import { LocationPage } from '../pages/Account/location/LocationPage';
import { SettingsPage } from '../pages/Account/settings/SettingsPage';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { RequireFarmer } from './auth/RequireFarmer';
import { RequireAdmin } from './auth/RequireAdmin';
import { RedirectAdminHome } from './auth/RedirectAdminHome';
import { AdminLayout } from '../pages/Admin/AdminLayout';
import { AdminOverviewPage } from '../pages/Admin/overview/AdminOverviewPage';
import { AdminUsersPage } from '../pages/Admin/users/AdminUsersPage';
import { AdminMessagesPage } from '../pages/Admin/messages/AdminMessagesPage';
import { AdminModerationPage } from '../pages/Admin/moderation/AdminModerationPage';
import { AdminReportsPage } from '../pages/Admin/reports/AdminReportsPage';
import { AdminBroadcastsPage } from '../pages/Admin/broadcasts/AdminBroadcastsPage';
import { AdminAuditLogPage } from '../pages/Admin/audit/AdminAuditLogPage';
import { AdminStatsPage } from '../pages/Admin/stats/AdminStatsPage';
import { AdminAnalyticsPage } from '../pages/Admin/analytics/AdminAnalyticsPage';
import { StudioPage } from '../pages/Admin/marketing/studio/StudioPage';
import { PostEditorPage } from '../pages/Admin/marketing/studio/PostEditorPage';
import { AssistantPage } from '../pages/Admin/marketing/assistant/AssistantPage';
import { RadarPage } from '../pages/Admin/marketing/radar/RadarPage';
import { AiModelsPage } from '../pages/Admin/marketing/ai/AiModelsPage';
import { AdminOfferEditPage } from '../pages/Admin/moderation/AdminOfferEditPage';
import { AdminEventEditPage } from '../pages/Admin/moderation/AdminEventEditPage';
import { OffersPage } from '../pages/Offers/OffersPage';
import { OfferPage } from '../pages/Offers/OfferPage';
import { FarmerPage } from '../pages/Farmer/FarmerPage';
import { EventsPage as PublicEventsPage } from '../pages/Events/EventsPage';
import { EventDetailPage } from '../pages/Events/EventDetailPage';
import { ReservationScanPage } from '../pages/Reservation/ReservationScanPage';
import { FavoritesPage } from '../pages/Favorites/FavoritesPage';
import { landingRoutes } from '../pages/Landing/routes';

export const router = createBrowserRouter([
  // Auth poza wspólnym layoutem (własne, pełnoekranowe widoki split-screen)
  { path: '/logowanie', element: <LoginPage /> },
  { path: '/rejestracja', element: <RegisterPage /> },
  { path: '/przypomnij-haslo', element: <ForgotPasswordPage /> },
  { path: '/reset-hasla', element: <ResetPasswordPage /> },
  { path: '/verify', element: <VerifyPage /> },

  // Podgląd rezerwacji po zeskanowaniu kodu QR — publiczny, chroni go tajny token.
  { path: '/r/:token', element: <ReservationScanPage /> },

  // Panel rolnika — trasa chroniona (inaczej redirect na logowanie). Ramka
  // (AppShell) + zagnieżdżone zakładki; każda ma własny URL.
  {
    path: '/konto',
    element: (
      <ProtectedRoute>
        <RedirectAdminHome>
          <AccountLayout />
        </RedirectAdminHome>
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <OverviewPage /> },
      // Zarządzanie ofertami — tylko rolnik; klient zostaje przerzucony na pulpit.
      {
        path: 'oferty',
        element: (
          <RequireFarmer>
            <OffersList />
          </RequireFarmer>
        ),
      },
      {
        path: 'oferty/nowa',
        element: (
          <RequireFarmer>
            <OfferForm />
          </RequireFarmer>
        ),
      },
      {
        path: 'oferty/:id/edytuj',
        element: (
          <RequireFarmer>
            <OfferForm />
          </RequireFarmer>
        ),
      },
      { path: 'rezerwacje', element: <ReservationsPage /> },
      {
        path: 'wiadomosci',
        element: <MessagesLayout />,
        children: [
          { index: true, element: <MessagesEmpty /> },
          { path: 'administracja', element: <AdminThreadView /> },
          { path: ':id', element: <ConversationView /> },
        ],
      },
      { path: 'wydarzenia', element: <EventsPage /> },
      {
        path: 'wydarzenia/nowe',
        element: (
          <RequireFarmer>
            <EventForm />
          </RequireFarmer>
        ),
      },
      {
        path: 'wydarzenia/:id/edytuj',
        element: (
          <RequireFarmer>
            <EventForm />
          </RequireFarmer>
        ),
      },
      { path: 'opinie', element: <ReviewsPage /> },
      { path: 'ogloszenia', element: <AnnouncementsPage /> },
      { path: 'lokalizacja', element: <LocationPage /> },
      { path: 'ustawienia', element: <SettingsPage /> },
    ],
  },

  // Panel admina — trasa chroniona tylko dla roli admin.
  {
    path: '/admin',
    element: (
      <ProtectedRoute>
        <RequireAdmin>
          <AdminLayout />
        </RequireAdmin>
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <AdminOverviewPage /> },
      { path: 'uzytkownicy', element: <AdminUsersPage /> },
      { path: 'moderacja', element: <AdminModerationPage /> },
      { path: 'moderacja/oferty/:id/edycja', element: <AdminOfferEditPage /> },
      { path: 'moderacja/wydarzenia/:id/edycja', element: <AdminEventEditPage /> },
      { path: 'wiadomosci', element: <AdminMessagesPage /> },
      { path: 'zgloszenia', element: <AdminReportsPage /> },
      { path: 'ogloszenia', element: <AdminBroadcastsPage /> },
      { path: 'audit', element: <AdminAuditLogPage /> },
      { path: 'statystyki', element: <AdminStatsPage /> },
      { path: 'analityka', element: <AdminAnalyticsPage /> },
      // Narzędzia marketingowe
      { path: 'studio', element: <StudioPage /> },
      { path: 'studio/:id', element: <PostEditorPage /> },
      { path: 'asystent', element: <AssistantPage /> },
      { path: 'radar', element: <RadarPage /> },
      { path: 'modele-ai', element: <AiModelsPage /> },
    ],
  },

  // Strony publiczne we wspólnej ramce z nawigacją
  {
    element: <Layout />,
    children: [
      { path: '/', element: <OffersPage /> },
      { path: '/wydarzenia', element: <PublicEventsPage /> },
      { path: '/wydarzenia/:slugId', element: <EventDetailPage /> },
      { path: '/oferta/:id', element: <OfferPage /> },
      { path: '/gospodarstwo/:slugId', element: <FarmerPage /> },
      { path: '/ulubione', element: <FavoritesPage /> },
      // Landingi (/o-nas, /kupuj, /sprzedawaj) + regulamin, prywatność, kontakt — w tej samej
      // ramce; ładowane leniwie i prerenderowane do statycznego HTML (scripts/prerender.mjs).
      ...landingRoutes,
    ],
  },
]);
