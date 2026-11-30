import type { Meta, StoryObj } from '@storybook/react-vite';
import { RestaurantCard } from '@/components/library/RestaurantCard';
import { CardGrid } from './CardGrid';

const names = ['رستوران نمونه ۱', 'رستوران نمونه ۲', 'رستوران نمونه ۳'];

const meta = {
  title: 'Site/CardGrid',
  parameters: { app: 'site', frame: 'full' },
} satisfies Meta;
export default meta;
type S = StoryObj<typeof meta>;

export const Restaurants: S = {
  render: () => (
    <CardGrid label="رستوران‌ها">
      {names.map((name) => (
        <RestaurantCard
          key={name}
          r={{ name, sub: 'ایرانی', art: 'dk-chelo', eta: '۲۵–۳۵', feeText: 'رایگان', free: true }}
        />
      ))}
    </CardGrid>
  ),
};
