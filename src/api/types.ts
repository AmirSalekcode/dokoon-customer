import type { components, paths } from './schema';

type S = components['schemas'];

export type ApiErrorBody = S['Error'];
export type AppConfig = S['AppConfig'];
export type City = S['City'];
export type LatLng = S['LatLng'];
export type AuthResult = S['AuthResult'];
export type User = S['User'];
export type Settings = S['Settings'];
export type AddressInput = S['AddressInput'];
/** Body of `POST /partner-requests`: `extra` has one shape per kind (KAN-173). */
export type PartnerRequestBody = NonNullable<
  paths['/partner-requests']['post']['requestBody']
>['content']['application/json'];
export type Address = S['Address'];
export type Home = S['Home'];
export type RestaurantCard = S['RestaurantCard'];
export type Restaurant = S['Restaurant'];
export type RestaurantPage = S['RestaurantPage'];
/**
 * Per-food discount / festival (D-131). PROPOSAL in docs/contract-notes.md §39, not yet in
 * contract/dokoon-openapi.yaml: typed locally until the backend agrees, then replaced by the generated type.
 * While a discount runs, `Food.price` is what the customer pays and `Food.oldPrice` is the base price.
 */
export interface FoodDiscount {
  /** Whole percent off, rounded down (1..90). */
  percent: number;
  label: 'special' | 'festival';
  endsAt: string | null;
}
export type Food = S['Food'] & { discount?: FoodDiscount | null };
export type MenuCategory = Omit<S['MenuCategory'], 'foods'> & { foods?: Food[] };
export type FoodHit = Omit<S['FoodHit'], 'food'> & { food?: Food };
export type OptionGroup = S['OptionGroup'];
export type Review = S['Review'];
export type ReviewPage = S['ReviewPage'];
export type Campaign = S['Campaign'];
export type Promo = S['Promo'];
export type OrderDraft = S['OrderDraft'];
export type Quote = S['Quote'];
export type PaymentInit = S['PaymentInit'];
export type CreateOrderResult = S['CreateOrderResult'];
export type OrderStatus = S['OrderStatus'];
export type Order = S['Order'];
export type OrderPage = S['OrderPage'];
export type NotificationPage = S['NotificationPage'];
// Delivery method and support (KAN-249, D-207..D-222).
export type DeliveryProvider = S['DeliveryProvider'];
export type FulfillmentType = S['FulfillmentType'];
export type FulfillmentOption = S['FulfillmentOption'];
export type PickupInfo = S['PickupInfo'];
export type OrderStage = S['OrderStage'];
// Courier dispatch and no-courier choice (KAN-273, D-245..D-247).
export type OrderDispatch = S['OrderDispatch'];
export type NoCourierOption = S['NoCourierOption'];
export type NoCourierChoiceInput = S['NoCourierChoiceInput'];
export type SupportHours = S['SupportHours'];
export type SupportSettings = S['SupportSettings'];
export type SupportInfo = S['SupportInfo'];
export type TicketReason = S['TicketReason'];
export type SupportTicket = S['SupportTicket'];
export type SupportTicketDetail = S['SupportTicketDetail'];
export type SupportTicketPage = S['SupportTicketPage'];
export type TicketCreate = S['TicketCreate'];
export type TicketMessageInput = S['TicketMessageInput'];
