import type { Meta, StoryObj } from '@storybook/react-vite';
import { EarnBalance } from '..';

const meta = {
  title: 'Courier/EarnBalance',
  component: EarnBalance,
  parameters: { app: 'courier' },
  args: {
    balance: '۱٬۳۲۰٬۰۰۰ تومان',
    cash: '۵۹۸٬۰۰۰ تومان',
    dokoon: '۷۲۲٬۰۰۰ تومان',
    note: 'نقدی که از مشتری می‌گیرید از طلب شما کم می‌شود و روزهای ۱۰، ۲۰ و ۳۰ هر ماه تسویه می‌شود.',
  },
} satisfies Meta<typeof EarnBalance>;
export default meta;
type S = StoryObj<typeof meta>;

export const Default: S = {};
