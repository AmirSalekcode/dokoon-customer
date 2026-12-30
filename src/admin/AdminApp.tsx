import { useEffect, useLayoutEffect, useState } from 'react';
import { ApiError, type ErrorKind } from '@/api/errors';
import { Button } from '@/components/base/Button';
import { ToastHost } from '@/components/base/Toast';
import { ErrorPage } from '@/components/library/ErrorPage';
import { LoadingState } from '@/components/library/LoadingState';
import { ArtSprite } from '@/components/primitives/ArtSprite';
import { ERROR_CONTENT } from '@/errors/errorContent';
import d from './components/AdminDialog.module.css';
import { AdminDialog } from './components/AdminDialog';
import { access } from './auth/access';
import { loadMe, signOut, startIdleTimer, useAdminSession } from './auth/session';
import ActivityLogPage from './pages/ActivityLogPage';
import DashboardPage from './dashboard/DashboardPage';
import CustomerProfilePage from './customers/CustomerProfilePage';
import CustomersPage from './customers/CustomersPage';
import DishPhotosPage from './review/DishPhotosPage';
import ShebaRequestsPage from './review/ShebaRequestsPage';
import CourierProfilePage from './couriers/CourierProfilePage';
import CouriersPage from './couriers/CouriersPage';
import OrderDetailPage from './orders/OrderDetailPage';
import AllOrdersPage from './orders/AllOrdersPage';
import LiveOrdersPage from './orders/LiveOrdersPage';
import BannersPage from './marketing/BannersPage';
import DiscountCodesPage from './marketing/DiscountCodesPage';
import LoginPage from './pages/LoginPage';
import SettingsPage from './settings/SettingsPage';
import AdminsPage from './admins/AdminsPage';
import FleetsPage from './fleets/FleetsPage';
import ContentPage from './content/ContentPage';
import RefundsPage from './payments/RefundsPage';
import ReviewsPage from './reviews/ReviewsPage';
import CitiesPage from './cities/CitiesPage';
import SupportSettingsPage from './support/SupportSettingsPage';
import TicketDetailPage from './support/TicketDetailPage';
import TicketsPage from './support/TicketsPage';
import DebtsPage from './finance/DebtsPage';
import PaymentDetailPage from './payments/PaymentDetailPage';
import MismatchesPage from './payments/MismatchesPage';
import PaymentRulesPage from './payments/PaymentRulesPage';
import PaymentsPage from './payments/PaymentsPage';
import FinanceSettingsPage from './finance/FinanceSettingsPage';
import GatewaysPage from './finance/GatewaysPage';
import SettlementsPage from './finance/SettlementsPage';
import RequestDetailPage from './requests/RequestDetailPage';
import RequestsPage from './requests/RequestsPage';
import RestaurantProfilePage from './restaurants/RestaurantProfilePage';
import RestaurantsPage from './restaurants/RestaurantsPage';
import { goUrl, initAdminRouter, pathOf, ROUTES, safeAfter, useAdminRouter } from './router/router';
import { AdminShell } from './shell/AdminShell';

function errorPage(kind: ErrorKind, retry: () => void) {
  const c = ERROR_CONTENT[kind];
  return <ErrorPage code={c.code} title={c.title} text={c.text} d={c.d} cta={c.cta} onPrimary={retry} />;
}

/** Admin panel app (KAN-207/209/211): session, sign-in guard, idle expiry; signed-in pages live in the shell. */
export function AdminApp() {
  const { route, url, query } = useAdminRouter();
  const { status, me } = useAdminSession();
  const [failed, setFailed] = useState<ErrorKind | null>(null);

  const load = () =>
    loadMe().catch((e: unknown) => setFailed(e instanceof ApiError && e.kind ? e.kind : 'e500'));
  const retry = () => {
    setFailed(null);
    void load();
  };
  useLayoutEffect(() => {
    const stopRouter = initAdminRouter();
    const stopIdle = startIdleTimer();
    void load();
    return () => {
      stopRouter();
      stopIdle();
    };
  }, []);

  const guarded = route !== null && ROUTES[route].roles !== null;
  useEffect(() => {
    if (status === 'signedOut' && guarded) goUrl(pathOf('login', { after: url }), 'replace');
    if (status === 'signedIn' && route === 'login') goUrl(safeAfter(query.get('after')), 'replace');
  }, [status, guarded, route, url, query]);

  let page;
  if (failed) page = errorPage(failed, retry);
  else if (status === 'unknown') page = <LoadingState variant="list" />;
  else if (route === null) page = errorPage('e404', () => goUrl('/'));
  else if (route === 'login') page = status === 'signedIn' ? null : <LoginPage />;
  else if (route === 'forbidden' || access(ROUTES[route].roles, me) === 'forbidden')
    page = errorPage('e403', () => goUrl('/'));
  else if (route === 'order') page = <OrderDetailPage />;
  else if (route === 'orders') page = <AllOrdersPage />;
  else if (route === 'live') page = <LiveOrdersPage />;
  else if (route === 'payments') page = <PaymentsPage />;
  else if (route === 'payment') page = <PaymentDetailPage />;
  else if (route === 'paymentMismatches') page = <MismatchesPage />;
  else if (route === 'refunds') page = <RefundsPage />;
  else if (route === 'reviews') page = <ReviewsPage />;
  else if (route === 'content') page = <ContentPage />;
  else if (route === 'paymentRules') page = <PaymentRulesPage />;
  else if (route === 'supportSettings') page = <SupportSettingsPage />;
  else if (route === 'tickets') page = <TicketsPage />;
  else if (route === 'ticket') page = <TicketDetailPage />;
  else if (route === 'banners') page = <BannersPage />;
  else if (route === 'discountCodes') page = <DiscountCodesPage />;
  else if (route === 'gateways') page = <GatewaysPage />;
  else if (route === 'finance') page = <FinanceSettingsPage />;
  else if (route === 'settlements') page = <SettlementsPage kind="RESTAURANT" />;
  else if (route === 'settlementsCourier') page = <SettlementsPage kind="COURIER" />;
  else if (route === 'restaurantDebts') page = <DebtsPage />;
  else if (route === 'settings') page = <SettingsPage />;
  else if (route === 'fleets') page = <FleetsPage />;
  else if (route === 'admins') page = <AdminsPage />;
  else if (route === 'cities') page = <CitiesPage />;
  else if (route === 'log') page = <ActivityLogPage />;
  else if (route === 'restaurantRequests') page = <RequestsPage key="r" kind="RESTAURANT" />;
  else if (route === 'courierRequests') page = <RequestsPage key="c" kind="COURIER" />;
  else if (route === 'request') page = <RequestDetailPage />;
  else if (route === 'customers') page = <CustomersPage />;
  else if (route === 'customer') page = <CustomerProfilePage />;
  else if (route === 'shebaRequests') page = <ShebaRequestsPage />;
  else if (route === 'dishPhotos') page = <DishPhotosPage />;
  else if (route === 'couriers') page = <CouriersPage />;
  else if (route === 'courier') page = <CourierProfilePage />;
  else if (route === 'restaurants') page = <RestaurantsPage />;
  else if (route === 'restaurant') page = <RestaurantProfilePage />;
  else page = <DashboardPage />;
  const shelled = !failed && status === 'signedIn' && route !== 'login';

  return (
    <div data-app="admin">
      <ArtSprite />
      {shelled ? <AdminShell>{page}</AdminShell> : page}
      {status === 'expired' ? (
        <AdminDialog title="نشست شما منقضی شد" role="alertdialog">
          <p className={d.text}>برای امنیت، پس از ۱۵ دقیقه بی‌فعالیتی از حساب خارج شدید. دوباره وارد شوید.</p>
          <div className={d.actions}>
            <Button
              onClick={() => {
                signOut();
                goUrl(pathOf('login', { after: url }), 'replace');
              }}
            >
              ورود دوباره
            </Button>
          </div>
        </AdminDialog>
      ) : null}
      <ToastHost placement="page" />
    </div>
  );
}
