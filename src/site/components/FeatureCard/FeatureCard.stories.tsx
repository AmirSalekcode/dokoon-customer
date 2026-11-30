import type { Meta, StoryObj } from '@storybook/react-vite';
import { FeatureCard } from './FeatureCard';

const meta = {
  title: 'Site/FeatureCard',
  component: FeatureCard,
  parameters: { app: 'site' },
  args: {
    icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
    title: 'تحویل سریع',
    text: 'غذای گرم، دم در خانه.',
    art: 'dk-burger',
  },
} satisfies Meta<typeof FeatureCard>;
export default meta;
type S = StoryObj<typeof meta>;

export const Plain: S = {};
export const Orange: S = { args: { tone: 'orange' } };
export const Dark: S = { args: { tone: 'dark' } };
export const Soft: S = { args: { tone: 'soft' } };
