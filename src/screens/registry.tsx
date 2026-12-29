import { lazy, Suspense, type ComponentType } from 'react';
import { LoadingState } from '@/components/library/LoadingState';
import type { Route, ScreenId } from '@/nav/types';
import { ErrorScreen } from './ErrorScreen';
import { HomeScreen } from './HomeScreen';
import { SearchScreen } from './SearchScreen';
import { RestaurantsScreen } from './browse/RestaurantsScreen';
import { OffersScreen } from './browse/OffersScreen';
import { CampaignScreen } from './browse/CampaignScreen';
import { RestaurantScreen } from './RestaurantScreen';
import { RestInfoScreen } from './RestInfoScreen';
import { CartScreen } from './CartScreen';
import { CheckoutScreen } from './CheckoutScreen';
import { PaidScreen } from './PaidScreen';
import { GatewayScreen } from './GatewayScreen';
import { PayFailScreen } from './PayFailScreen';
import { CancelOrderScreen } from './order/CancelOrderScreen';
import { RateOrderScreen } from './order/RateOrderScreen';
import { OrdersScreen } from './account/OrdersScreen';
import { EditProfileScreen } from './account/EditProfileScreen';
import { AddressesScreen } from './account/AddressesScreen';
import { FavoritesScreen } from './account/FavoritesScreen';
import { NotificationsScreen } from './account/NotificationsScreen';
import { PromosScreen } from './account/PromosScreen';
import { SettingsScreen } from './account/SettingsScreen';
import { SupportScreen } from './more/SupportScreen';
import { NewTicketScreen } from './more/NewTicketScreen';
import { TicketScreen } from './more/TicketScreen';
import { InviteScreen } from './more/InviteScreen';
import { SocialScreen } from './more/SocialScreen';
import { RateAppScreen } from './more/RateAppScreen';
import { AboutScreen } from './more/AboutScreen';
import { LegalScreen } from './more/LegalScreen';
import { ApplyScreen } from './more/ApplyScreen';
import { SoonScreen } from './more/SoonScreen';
import { AccountScreen } from './AccountScreen';
import { SplashScreen } from './auth/SplashScreen';
import { OnboardScreen } from './auth/OnboardScreen';
import { CityScreen } from './auth/CityScreen';
import { LoginScreen } from './auth/LoginScreen';
import { OtpScreen } from './auth/OtpScreen';
import { SetupScreen } from './auth/SetupScreen';
import { PermsScreen } from './auth/PermsScreen';

export interface ScreenProps {
  route: Route;
}

/** Every ScreenId must map to a real screen — the type makes a missing one a compile error. */
// Not needed to paint the start page: their own chunks keep the first load small (Lighthouse budget).
const TrackLazy = lazy(() => import('./order/TrackScreen').then((m) => ({ default: m.TrackScreen })));
const TrackScreen = (props: ScreenProps) => (
  <Suspense fallback={<LoadingState variant="list" rows={3} />}>
    <TrackLazy {...props} />
  </Suspense>
);

const AddAddressLazy = lazy(() =>
  import('./AddAddressScreen').then((m) => ({ default: m.AddAddressScreen })),
);
const AddAddressScreen = (props: ScreenProps) => (
  <Suspense fallback={<LoadingState variant="list" rows={3} />}>
    <AddAddressLazy {...props} />
  </Suspense>
);

const SCREENS: Record<ScreenId, ComponentType<ScreenProps>> = {
  splash: SplashScreen,
  onboard: OnboardScreen,
  city: CityScreen,
  login: LoginScreen,
  otp: OtpScreen,
  setup: SetupScreen,
  perms: PermsScreen,
  home: HomeScreen,
  search: SearchScreen,
  restaurants: RestaurantsScreen,
  offers: OffersScreen,
  campaign: CampaignScreen,
  restaurant: RestaurantScreen,
  restinfo: RestInfoScreen,
  cart: CartScreen,
  checkout: CheckoutScreen,
  addaddr: AddAddressScreen,
  paid: PaidScreen,
  gateway: GatewayScreen,
  payfail: PayFailScreen,
  track: TrackScreen,
  cancel: CancelOrderScreen,
  rateorder: RateOrderScreen,
  orders: OrdersScreen,
  editprof: EditProfileScreen,
  addresses: AddressesScreen,
  favs: FavoritesScreen,
  notifs: NotificationsScreen,
  promos: PromosScreen,
  account: AccountScreen,
  settings: SettingsScreen,
  support: SupportScreen,
  newticket: NewTicketScreen,
  ticket: TicketScreen,
  invite: InviteScreen,
  social: SocialScreen,
  rateapp: RateAppScreen,
  about: AboutScreen,
  legal: LegalScreen,
  apply: ApplyScreen,
  soon: SoonScreen,
  error: ErrorScreen,
};

/** All screens (each must have a k6 script in perf/pages/<id>.js). */
export const IMPLEMENTED_SCREENS = Object.keys(SCREENS) as ScreenId[];

/** Tablet layout (D-88): list/grid screens get the wide column; all others a readable narrow one. */
const WIDE_SCREENS = new Set<ScreenId>([
  'home',
  'search',
  'restaurants',
  'offers',
  'campaign',
  'restaurant',
  'favs',
  'orders',
]);
export const layoutFor = (id: ScreenId): 'wide' | 'narrow' => (WIDE_SCREENS.has(id) ? 'wide' : 'narrow');

export function screenFor(id: ScreenId): ComponentType<ScreenProps> {
  return SCREENS[id];
}
