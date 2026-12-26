import type { Meta, StoryObj } from '@storybook/react-vite';
import { StatsStrip } from './StatsStrip';
import { BRAND } from '@/brand';

// Story-only sample figures; the site shows server figures or nothing.
const meta = {
  title: 'Site/StatsStrip',
  component: StatsStrip,
  parameters: { app: 'site', frame: 'full' },
  args: {
    label: `${BRAND.name} در یک نگاه`,
    stats: [
      { value: 1200, suffix: '+', label: 'سفارش', icon: 'M4 10l1-5h14l1 5M5 10v9h14v-9' },
      { value: 35, label: 'رستوران', icon: 'M4 10l1-5h14l1 5M5 10v9h14v-9' },
    ],
  },
} satisfies Meta<typeof StatsStrip>;
export default meta;
type S = StoryObj<typeof meta>;

export const Default: S = {};
