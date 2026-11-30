import type { Meta, StoryObj } from '@storybook/react-vite';
import { SectionHead } from './SectionHead';

const meta = {
  title: 'Site/SectionHead',
  component: SectionHead,
  parameters: { app: 'site' },
  args: { eyebrow: 'سه قدم ساده', title: 'چطور کار می‌کند؟', text: 'انتخاب کن، سفارش بده، لذت ببر.' },
} satisfies Meta<typeof SectionHead>;
export default meta;
type S = StoryObj<typeof meta>;

export const Full: S = {};
export const TitleOnly: S = { args: { eyebrow: undefined, text: undefined } };
