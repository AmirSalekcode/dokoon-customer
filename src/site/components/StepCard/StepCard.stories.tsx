import type { Meta, StoryObj } from '@storybook/react-vite';
import { StepCard } from './StepCard';

const meta = {
  title: 'Site/StepCard',
  component: StepCard,
  parameters: { app: 'site' },
  args: { step: 1, art: 'dk-pizza', title: 'انتخاب رستوران', text: 'از رستوران‌های نزدیک شما.' },
} satisfies Meta<typeof StepCard>;
export default meta;
type S = StoryObj<typeof meta>;

export const Default: S = {};
