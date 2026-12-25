import { inboxAccounts } from './inbox-accounts.ts';
import { inboxBookings } from './inbox-bookings.ts';
import { inboxOrders } from './inbox-orders.ts';
import { inboxPeople } from './inbox-people.ts';
import { inboxReading } from './inbox-reading.ts';
import { promosFoodTravel } from './promos-food-travel.ts';
import { promosServicesMakers } from './promos-services-makers.ts';
import { promosShops } from './promos-shops.ts';
import type { Sample } from './types.ts';

export const samples: Sample[] = [
  ...promosShops,
  ...promosFoodTravel,
  ...promosServicesMakers,
  ...inboxOrders,
  ...inboxBookings,
  ...inboxAccounts,
  ...inboxPeople,
  ...inboxReading,
];
