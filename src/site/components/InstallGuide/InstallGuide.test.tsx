import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axeViolations } from '@/site/test/axe';
import { InstallGuide } from './InstallGuide';
import { installGuides } from './installGuides';

const sha = 'b'.repeat(64);
const full = {
  pwaUrl: 'https://app.example.test/',
  apkUrl: 'https://dl.example.test/dokoon.apk',
  apkSha256: sha,
  bazaarUrl: 'https://bazaar.example.test/x',
  myketUrl: 'https://myket.example.test/x',
};

describe('InstallGuide', () => {
  it('builds the iPhone, direct APK and store guides from the config', async () => {
    const { container } = render(<InstallGuide guides={installGuides(full)} label="راهنمای نصب" />);
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'آیفون',
      'نصب مستقیم اندروید',
      'بازار و مایکت',
    ]);
    expect(screen.getByRole('link', { name: 'باز کردن نسخه‌ی وب' })).toHaveAttribute('href', full.pwaUrl);

    fireEvent.click(screen.getByRole('tab', { name: 'نصب مستقیم اندروید' }));
    expect(screen.getByRole('link', { name: 'دانلود APK' })).toHaveAttribute('href', full.apkUrl);
    expect(screen.getByText(sha)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'بازار و مایکت' }));
    expect(screen.getByRole('link', { name: 'دریافت از بازار' })).toHaveAttribute('href', full.bazaarUrl);
    expect(screen.getByRole('link', { name: 'دریافت از مایکت' })).toBeInTheDocument();
    expect(await axeViolations(container)).toEqual([]);
  });

  it('moves between tabs with the arrow keys (RTL: left goes forward)', () => {
    render(<InstallGuide guides={installGuides(full)} label="راهنمای نصب" />);
    const [first, second] = screen.getAllByRole('tab');
    fireEvent.keyDown(first, { key: 'ArrowLeft' });
    expect(second).toHaveAttribute('aria-selected', 'true');
    expect(second).toHaveFocus();
  });

  it('shows no link or checksum that is not configured', () => {
    const empty = {
      pwaUrl: undefined,
      apkUrl: undefined,
      apkSha256: undefined,
      bazaarUrl: undefined,
      myketUrl: undefined,
    };
    const guides = installGuides(empty);
    expect(guides.map((g) => g.id)).toEqual(['ios']);
    render(<InstallGuide guides={guides} label="راهنمای نصب" />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
