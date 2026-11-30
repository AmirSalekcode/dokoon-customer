import type { Meta, StoryObj } from '@storybook/react-vite';
import { Marquee } from './Marquee';

const meta = {
  title: 'Site/Marquee',
  component: Marquee,
  parameters: { app: 'site', frame: 'full' },
  args: {
    label: 'غذاهای محبوب',
    items: [
      { art: 'dk-burger', label: 'برگر' },
      { art: 'dk-pizza', label: 'پیتزا' },
      { art: 'dk-kebab', label: 'کباب' },
      { art: 'dk-chelo', label: 'چلو' },
    ],
  },
} satisfies Meta<typeof Marquee>;
export default meta;
type S = StoryObj<typeof meta>;

export const Default: S = {};
