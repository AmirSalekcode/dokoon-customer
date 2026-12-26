import { lazy, Suspense, useLayoutEffect, type ComponentType } from 'react';
import { PageContainer } from '../components/PageContainer/PageContainer';
import { loadSession, useSiteSession } from '../auth/session';
import { Skeleton, skeletonFor } from '../components/Skeleton/Skeleton';
import { SiteErrorPage } from '../errors/SiteErrorPage';
import { useRouter } from './router';
import { ROUTES, type RouteName } from './routes';
import { BRAND } from '@/brand';

/** Screens, each in its own chunk (D-159); they lay out their own containers. */
const PAGES: Partial<Record<RouteName, { Page: ComponentType }>> = {
  home: { Page: lazy(() => import('../pages/home/HomePage')) },
  login: { Page: lazy(() => import('../pages/auth/LoginPage')) },
  otp: { Page: lazy(() => import('../pages/auth/OtpPage')) },
  setup: { Page: lazy(() => import('../pages/auth/SetupPage')) },
  rolemis: { Page: lazy(() => import('../pages/auth/RoleMismatchPage')) },
  noowner: { Page: lazy(() => import('../pages/auth/NoOwnerPage')) },
  restaurants: { Page: lazy(() => import('../pages/restaurants/RestaurantsPage')) },
  search: { Page: lazy(() => import('../pages/search/SearchPage')) },
  restaurant: { Page: lazy(() => import('../pages/restaurant/RestaurantPage')) },
  restinfo: { Page: lazy(() => import('../pages/restaurant/RestaurantInfoPage')) },
  offers: { Page: lazy(() => import('../pages/offers/OffersPage')) },
  campaign: { Page: lazy(() => import('../pages/offers/CampaignPage')) },
  cart: { Page: lazy(() => import('../pages/cart/CartPage')) },
  account: { Page: lazy(() => import('../pages/account/AccountPage')) },
  editprof: { Page: lazy(() => import('../pages/account/EditProfilePage')) },
  settings: { Page: lazy(() => import('../pages/account/SettingsPage')) },
  favs: { Page: lazy(() => import('../pages/account/FavoritesPage')) },
  invite: { Page: lazy(() => import('../pages/account/InvitePage')) },
  rateapp: { Page: lazy(() => import('../pages/account/RateAppPage')) },
  promos: { Page: lazy(() => import('../pages/account/PromosPage')) },
  notifs: { Page: lazy(() => import('../pages/account/NotificationsPage')) },
  addresses: { Page: lazy(() => import('../pages/addresses/AddressesPage')) },
  addaddr: { Page: lazy(() => import('../pages/addresses/AddAddressPage')) },
  checkout: { Page: lazy(() => import('../pages/checkout/CheckoutPage')) },
  gateway: { Page: lazy(() => import('../pages/payment/GatewayPage')) },
  payreturn: { Page: lazy(() => import('../pages/payment/PayReturnPage')) },
  paid: { Page: lazy(() => import('../pages/payment/PaidPage')) },
  payfail: { Page: lazy(() => import('../pages/payment/PayFailPage')) },
  orders: { Page: lazy(() => import('../pages/orders/OrdersPage')) },
  track: { Page: lazy(() => import('../pages/orders/TrackPage')) },
  rateorder: { Page: lazy(() => import('../pages/orders/RateOrderPage')) },
  cancel: { Page: lazy(() => import('../pages/orders/CancelPage')) },
  report: { Page: lazy(() => import('../pages/support/ReportRedirect')) },
  about: { Page: lazy(() => import('../pages/static/AboutPage')) },
  support: { Page: lazy(() => import('../pages/static/SupportPage')) },
  newticket: { Page: lazy(() => import('../pages/support/NewTicketPage')) },
  ticket: { Page: lazy(() => import('../pages/support/TicketPage')) },
  terms: { Page: lazy(() => import('../pages/static/LegalPage')) },
  privacy: { Page: lazy(() => import('../pages/static/LegalPage')) },
  partnerTerms: { Page: lazy(() => import('../pages/static/LegalPage')) },
  cookies: { Page: lazy(() => import('../pages/static/LegalPage')) },
  social: { Page: lazy(() => import('../pages/static/SocialsPage')) },
  install: { Page: lazy(() => import('../pages/static/InstallPage')) },
  faq: { Page: lazy(() => import('../pages/static/FaqPage')) },
  apply: { Page: lazy(() => import('../pages/apply/ApplyPage')) },
  // The owner's panel: one shell for every /panel/* URL (KAN-159).
  panel: { Page: lazy(() => import('../panel/PanelPage')) },
  panelShift: { Page: lazy(() => import('../panel/PanelPage')) },
  panelOrder: { Page: lazy(() => import('../panel/PanelPage')) },
  panelMenu: { Page: lazy(() => import('../panel/PanelPage')) },
  panelFood: { Page: lazy(() => import('../panel/PanelPage')) },
  panelHours: { Page: lazy(() => import('../panel/PanelPage')) },
  panelSettings: { Page: lazy(() => import('../panel/PanelPage')) },
  panelAccount: { Page: lazy(() => import('../panel/PanelPage')) },
  panelReports: { Page: lazy(() => import('../panel/PanelPage')) },
  panelSettlements: { Page: lazy(() => import('../panel/PanelPage')) },
  panelSettlement: { Page: lazy(() => import('../panel/PanelPage')) },
};

/**
 * Renders the page of the current URL. Screens arrive in the later site epics; until then each route is a
 * placeholder.
 */
export function RouterView() {
  const url = useRouter((s) => s.url);
  const match = useRouter((s) => s.match);
  const pending = useRouter((s) => s.pending);
  const scrollY = useRouter((s) => s.scrollY);
  const sessionError = useSiteSession((s) => s.error);

  useLayoutEffect(() => {
    window.scrollTo?.(0, scrollY);
  }, [url, scrollY]);

  if (!match) {
    return (
      <PageContainer>
        <div data-route="notfound">
          <SiteErrorPage kind="e404" />
        </div>
      </PageContainer>
    );
  }
  if (pending) {
    const { auth } = ROUTES[match.name];
    // The session could not be read: say so instead of pretending the user is a guest.
    if (sessionError && auth !== 'public')
      return (
        <PageContainer>
          <SiteErrorPage kind={sessionError} onRetry={() => void loadSession(auth)} />
        </PageContainer>
      );
    return (
      <PageContainer>
        <div data-route="pending">
          <Skeleton variant={skeletonFor(match.name)} inset={false} />
        </div>
      </PageContainer>
    );
  }

  const screen = PAGES[match.name];
  const page = (
    <div data-route={match.name}>
      <Suspense fallback={<Skeleton variant={skeletonFor(match.name)} />}>
        {screen ? (
          <screen.Page key={match.name.startsWith('panel') ? 'panel' : match.name} />
        ) : (
          <h1>{BRAND.name}</h1>
        )}
      </Suspense>
    </div>
  );
  // Pages bring their own container.
  return screen ? page : <PageContainer>{page}</PageContainer>;
}
