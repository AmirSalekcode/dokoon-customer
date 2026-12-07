import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { axeViolations } from '@/site/test/axe';
import { InstallGuide } from './InstallGuide';
import { installGuides } from './installGuides';
import { scrollToSection } from '../../router/section';

const sha = 'b'.repeat(64);
const full = {
  pwaUrl: 'https://app.example.test/',
  apkUrl: 'https://dl.example.test/dokoon.apk',
  apkSha256: sha,
  bazaarUrl: 'https://bazaar.example.test/x',
  myketUrl: 'https://myket.example.test/x',
};

describe('InstallGuide', () => {
  // KAN-198: Android comes first and holds every Android way (Bazaar, Myket, direct APK).
  it('builds the Android and iPhone guides from the config', async () => {
    const { container } = render(<InstallGuide guides={installGuides(full)} label="راهنمای نصب" />);
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['اندروید', 'آیفون']);
    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getByRole('link', { name: /بازار/ })).toHaveAttribute('href', full.bazaarUrl);
    expect(within(panel).getByRole('link', { name: /مایکت/ })).toHaveAttribute('href', full.myketUrl);
    expect(within(panel).getByRole('link', { name: /دانلود مستقیم/ })).toHaveAttribute('href', full.apkUrl);
    expect(screen.getByText(sha)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'آیفون' }));
    expect(screen.getByRole('link', { name: 'باز کردن نسخه‌ی وب' })).toHaveAttribute('href', full.pwaUrl);
    expect(await axeViolations(container)).toEqual([]);
  });

  it('opens the tab a section link names (#install-ios, #install-android)', () => {
    render(<InstallGuide guides={installGuides(full)} label="راهنمای نصب" anchor="install" />);
    act(() => scrollToSection('install-ios'));
    expect(screen.getByRole('tab', { name: 'آیفون' })).toHaveAttribute('aria-selected', 'true');
    act(() => scrollToSection('install-android'));
    expect(screen.getByRole('tab', { name: 'اندروید' })).toHaveAttribute('aria-selected', 'true');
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
    expect(guides.map((g) => g.id)).toEqual(['android', 'ios']);
    render(<InstallGuide guides={guides} label="راهنمای نصب" />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    // The Android ways are still listed, marked as coming soon.
    expect(screen.getAllByText('به‌زودی')).toHaveLength(3);
  });
});
