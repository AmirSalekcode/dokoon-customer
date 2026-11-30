import type { Meta, StoryObj } from '@storybook/react-vite';
import { CtaButton } from './CtaButton';

const meta = {
  title: 'Site/CtaButton',
  component: CtaButton,
  parameters: { app: 'site' },
  args: { children: 'سفارش غذا', href: '/restaurants' },
} satisfies Meta<typeof CtaButton>;
export default meta;
type S = StoryObj<typeof meta>;

export const Primary: S = {};
export const White: S = { args: { tone: 'white' } };
export const Dark: S = { args: { tone: 'dark' } };
export const Soft: S = { args: { tone: 'soft' } };
export const Ghost: S = { args: { tone: 'ghost' } };
export const Large: S = { args: { size: 'lg' } };
export const Disabled: S = { args: { disabled: true } };
