import { Platform } from 'react-native';
import Purchases, {
  PurchasesPackage,
  CustomerInfo,
  LOG_LEVEL,
} from 'react-native-purchases';

const API_KEY = Platform.select({
  ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY || '',
  default: '',
});

let initialized = false;

export async function initRevenueCat() {
  if (initialized || !API_KEY || API_KEY === 'your_revenuecat_ios_api_key') return;

  if (__DEV__) {
    Purchases.setLogLevel(LOG_LEVEL.DEBUG);
  }

  Purchases.configure({ apiKey: API_KEY });
  initialized = true;
}

export async function identifyUser(userId: string) {
  if (!initialized) return;
  await Purchases.logIn(userId);
}

export async function logOutUser() {
  if (!initialized) return;
  await Purchases.logOut();
}

export async function getOfferings() {
  const offerings = await Purchases.getOfferings();
  return offerings.current;
}

export async function purchasePackage(pkg: PurchasesPackage): Promise<CustomerInfo> {
  const { customerInfo } = await Purchases.purchasePackage(pkg);
  return customerInfo;
}

export async function restorePurchases(): Promise<CustomerInfo> {
  return await Purchases.restorePurchases();
}

export async function getCustomerInfo(): Promise<CustomerInfo> {
  return await Purchases.getCustomerInfo();
}

export function isSubscribed(info: CustomerInfo): boolean {
  return Object.keys(info.entitlements.active).length > 0;
}
