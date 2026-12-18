import { expect, type Page } from '@playwright/test';

/**
 * Page objects of the site journeys (KAN-177). Each one drives a page the way a person does (roles and
 * labels, no CSS selectors) and waits for a visible result instead of a fixed sleep.
 */

export const CUSTOMER_PHONE = '09131234567';
/** The mock owner account; it exists in mock builds only (D-149 demo data rule). */
export const OWNER_PHONE = '09130000001';
export const MOCK_CODE = '1234';

export class LoginPage {
  constructor(private readonly page: Page) {}

  async open(after?: string) {
    await this.page.goto(after ? `/login?after=${encodeURIComponent(after)}` : '/login');
  }

  async requestCode(phone: string, role: 'customer' | 'owner' = 'customer') {
    if (role === 'owner') await this.page.getByRole('radio', { name: 'رستوران‌دار هستم' }).check();
    await this.page.getByLabel('شماره‌ی موبایل').fill(phone);
    await this.page.getByRole('checkbox').check();
    await this.page.getByRole('button', { name: 'دریافت کد تأیید' }).click();
    await expect(this.page.getByRole('heading', { name: 'کد تأیید' })).toBeVisible();
  }

  async enterCode(code = MOCK_CODE) {
    await this.page.getByLabel('کد تأیید').fill(code);
  }

  /** Phone, code, done: the page then goes wherever the login flow sends it. */
  async signIn(phone: string, role: 'customer' | 'owner' = 'customer') {
    await this.requestCode(phone, role);
    await this.enterCode();
  }
}

export class Header {
  constructor(private readonly page: Page) {}

  private get banner() {
    return this.page.getByRole('banner');
  }

  /** The signed-in customer's name button (design: opens the account page). */
  greeting(name: string) {
    return this.banner.getByRole('link', { name, exact: true });
  }

  cart(count: string) {
    return this.banner.getByRole('link', { name: new RegExp(`سبد خرید، ${count} مورد`) });
  }

  async openAccount(name: string) {
    await this.greeting(name).click();
    await this.page.waitForURL(/\/account$/);
  }
}

export class FoodSheet {
  constructor(private readonly page: Page) {}

  get sheet() {
    return this.page.getByRole('dialog');
  }

  /** Picks the first option of every required group and adds the food to the cart. */
  async addWithFirstOptions() {
    await expect(this.sheet).toBeVisible();
    for (const group of await this.sheet.getByRole('radiogroup').all()) {
      await group.getByRole('radio').first().click();
    }
    await this.sheet.getByRole('button', { name: /افزودن به سبد/ }).click();
    await expect(this.sheet).toBeHidden();
  }
}

export class CheckoutPage {
  constructor(private readonly page: Page) {}

  /** From the cart page: continue, sign in as the customer and land on checkout. */
  async fromCart() {
    await this.page.getByRole('button', { name: /ادامه و تکمیل سفارش/ }).click();
    await new LoginPage(this.page).signIn(CUSTOMER_PHONE);
    await expect(this.page).toHaveURL(/\/checkout$/);
  }

  async addAddress(text = 'خیابان امام، کوچه‌ی ۱۲') {
    await this.page.getByRole('button', { name: 'افزودن آدرس' }).click();
    await this.page.getByLabel('آدرس کامل').fill(text);
    await this.page.getByLabel('نام گیرنده').fill('امیر');
    await this.page.getByLabel('موبایل گیرنده').fill(CUSTOMER_PHONE);
    await this.page.getByRole('button', { name: 'ذخیره‌ی آدرس' }).click();
    await expect(this.page).toHaveURL(/\/checkout$/);
    await expect(this.page.getByText(text)).toBeVisible();
    // The quote has arrived once the delivery time is shown.
    await expect(this.page.getByText(/ارسال حدود/)).toBeVisible();
  }

  async placeCash() {
    await this.page.getByRole('radio', { name: /پرداخت نقدی به پیک/ }).click();
    await this.page.getByRole('button', { name: /^ثبت سفارش(?! و پرداخت)/ }).click();
    await expect(this.page).toHaveURL(/\/orders\/[^/]+\/paid$/);
  }

  /** Online payment through the mock gateway simulator. */
  async placeOnline(outcome: 'ok' | 'fail') {
    await this.page.getByRole('button', { name: /^ثبت سفارش و پرداخت/ }).click();
    await this.gateway(outcome);
  }

  async gateway(outcome: 'ok' | 'fail') {
    await expect(this.page).toHaveURL(/\/pay\/gateway\?order=/);
    await this.page.getByRole('button', { name: outcome === 'ok' ? 'پرداخت موفق' : 'پرداخت ناموفق' }).click();
    await expect(this.page).toHaveURL(outcome === 'ok' ? /\/orders\/[^/]+\/paid$/ : /\/payfail$/);
  }
}

type Mocks = { stream: { emit: (m: unknown) => void }; addOrder: () => unknown };

export class PanelPage {
  constructor(private readonly page: Page) {}

  /** Owner sign-in towards `after`, then the «شروع شیفت» tap that the panel needs for sound. */
  async signIn(after = '/panel') {
    const login = new LoginPage(this.page);
    await login.open(after);
    await login.signIn(OWNER_PHONE, 'owner');
  }

  async startShift() {
    await this.page.getByRole('button', { name: 'شروع شیفت و فعال‌سازی صدا' }).click();
    await expect(this.page).toHaveURL(/\/panel$/);
    await expect(this.page.getByRole('status').filter({ hasText: 'متصل' })).toBeVisible();
  }

  nav(name: string) {
    return this.page.getByRole('navigation', { name: 'بخش‌های پنل' }).getByRole('link', { name });
  }

  /** A new order arrives on the live stream of the mock build. */
  async receiveOrder() {
    await this.page.evaluate(() => {
      const m = (window as unknown as { __dkSiteMocks: Mocks }).__dkSiteMocks;
      m.stream.emit({ event: 'order.created', data: m.addOrder() });
    });
  }
}
