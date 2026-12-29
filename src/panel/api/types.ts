import type { components } from './schema';

/** Restaurant contract types (restaurant/dokoon-restaurant-openapi.yaml, `npm run api:gen:panel`). */
type S = components['schemas'];

export type ApiErrorBody = S['ApiError'];
export type RestaurantAuth = S['RestaurantAuth'];
export type RestaurantStatus = NonNullable<RestaurantAuth['status']>;
export type RegistrationRequest = S['RegistrationRequest'];
export type RegistrationStatus = S['RegistrationStatus'];
export type DocType = S['DocType'];
export type RestaurantProfile = S['RestaurantProfile'];
export type DayHours = S['DayHours'];
export type RestaurantSettings = S['RestaurantSettings'];
export type OrderItem = S['OrderItem'];
export type Order = S['Order'];
export type OrderStatus = NonNullable<Order['status']>;
export type MenuCategory = S['MenuCategory'];
export type OptionItem = S['OptionItem'];
export type OptionGroup = S['OptionGroup'];
export type Food = S['Food'];
export type FoodInput = S['FoodInput'];
export type FoodDiscount = S['FoodDiscount'];
export type Report = S['Report'];
export type Settlement = S['Settlement'];
export type Notification = S['Notification'];
export type RejectReason = S['RejectReason'];
// Courier rescue, own-courier availability and partner terms (KAN-273, D-248..D-251).
export type ProviderChange = S['ProviderChange'];
export type LoghmechiCourierQuote = S['LoghmechiCourierQuote'];
export type PartnerTerms = S['PartnerTerms'];
// Delivery method, finance, debt and support (KAN-249, D-207..D-222).
export type DeliveryProvider = S['DeliveryProvider'];
export type FulfillmentType = S['FulfillmentType'];
export type OrderAction = S['OrderAction'];
export type Recipient = S['Recipient'];
export type OrderFinance = S['OrderFinance'];
export type FinanceAdjustment = S['FinanceAdjustment'];
export type DebtBalance = S['DebtBalance'];
export type PaymentInit = S['PaymentInit'];
export type SupportSettings = S['SupportSettings'];
export type TicketReason = S['TicketReason'];
export type SupportTicket = S['SupportTicket'];
export type SupportTicketDetail = S['SupportTicketDetail'];
export type SupportTicketPage = S['SupportTicketPage'];
export type TicketCreate = S['TicketCreate'];
export type TicketMessageInput = S['TicketMessageInput'];
