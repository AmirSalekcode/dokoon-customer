import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { DateRangePicker, checkRange, pickDay, RANGE_ORDER_MSG, type DateRange } from './DateRangePicker';
import { DestinationSelect, isDestinationComplete, type Destination } from './DestinationSelect';
import { BANNER_IMAGE, checkImage, sniffImageType } from './imageCheck';
import { ImageUpload } from './ImageUpload';
import { safeImageUrl } from './safeImageUrl';

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPG = [0xff, 0xd8, 0xff, 0xe0];
const WEBP = [...'RIFF']
  .map((c) => c.charCodeAt(0))
  .concat(
    [0, 0, 0, 0],
    [...'WEBP'].map((c) => c.charCodeAt(0)),
  );
const file = (bytes: number[], name: string, type: string, size = 1000) =>
  new File([new Uint8Array(bytes), new Uint8Array(Math.max(0, size - bytes.length))], name, { type });
const sized = (width: number, height: number) => async () => ({ width, height });

describe('image checks (banner 3:1, ≤2 MB, JPG/PNG/WebP)', () => {
  it('reads the type from the bytes', async () => {
    expect(await sniffImageType(file(PNG, 'a.png', 'image/png'))).toBe('image/png');
    expect(await sniffImageType(file(JPG, 'a.jpg', 'image/jpeg'))).toBe('image/jpeg');
    expect(await sniffImageType(file(WEBP, 'a.webp', 'image/webp'))).toBe('image/webp');
  });

  it('accepts a 1200×400 PNG', async () => {
    const r = await checkImage(file(PNG, 'banner.png', 'image/png'), BANNER_IMAGE, sized(1200, 400));
    expect(r).toEqual({ ok: true, type: 'image/png', width: 1200, height: 400 });
  });

  it('refuses a file over 2 MB', async () => {
    const big = file(PNG, 'big.png', 'image/png', 2 * 1024 * 1024 + 1);
    expect(await checkImage(big, BANNER_IMAGE, sized(1200, 400))).toEqual({
      ok: false,
      message: 'حجم عکس بیشتر از ۲ مگابایت است.',
    });
  });

  it('refuses a wrong type even when the name and the declared type say image', async () => {
    const php = file(
      [...'<?php echo 1;'].map((c) => c.charCodeAt(0)),
      'photo.png',
      'image/png',
    );
    expect(await checkImage(php, BANNER_IMAGE, sized(1200, 400))).toEqual({
      ok: false,
      message: 'فقط عکس JPG، PNG، WebP قابل قبول است.',
    });
    const gif = file(
      [...'GIF89a'].map((c) => c.charCodeAt(0)),
      'a.gif',
      'image/gif',
    );
    expect((await checkImage(gif, BANNER_IMAGE, sized(1200, 400))).ok).toBe(false);
  });

  it.each([
    [1212, 400, true],
    [1180, 400, true],
    [1230, 400, false],
    [1000, 400, false],
    [400, 400, false],
  ])('ratio %i×%i → %s (±2%)', async (w, h, ok) => {
    const r = await checkImage(file(JPG, 'b.jpg', 'image/jpeg'), BANNER_IMAGE, sized(w, h));
    expect(r.ok).toBe(ok);
    if (!r.ok) expect(r.message).toContain('نسبت عکس باید ۳ به ۱ باشد');
  });

  it('a malicious file name changes nothing and is never rendered', async () => {
    const name = '"><img src=x onerror=alert(1)>../../etc/passwd.php.png';
    const r = await checkImage(file(PNG, name, 'image/png'), BANNER_IMAGE, sized(1200, 400));
    expect(r.ok).toBe(true);
  });

  it('an unreadable image is refused', async () => {
    const r = await checkImage(file(PNG, 'x.png', 'image/png'), BANNER_IMAGE, async () => {
      throw new Error('decode');
    });
    expect(r).toEqual({ ok: false, message: 'خواندن عکس انجام نشد؛ فایل دیگری انتخاب کنید.' });
  });

  it('safeImageUrl keeps http(s) only', () => {
    expect(safeImageUrl('https://cdn.example/b.jpg')).toBe('https://cdn.example/b.jpg');
    expect(safeImageUrl('javascript:alert(1)')).toBeUndefined();
    expect(safeImageUrl('data:image/png;base64,AAA')).toBeUndefined();
  });
});

describe('ImageUpload', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:preview'), revokeObjectURL: vi.fn() }),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  function Harness({ readSize }: { readSize: () => Promise<{ width: number; height: number }> }) {
    const [value, setValue] = useState<File | null>(null);
    return (
      <ImageUpload
        label="عکس بنر"
        hint="اندازه‌ی پیشنهادی ۱۲۰۰×۴۰۰"
        rule={BANNER_IMAGE}
        value={value}
        onChange={setValue}
        readSize={readSize}
      />
    );
  }

  it('shows a Persian error and keeps no file when a check fails', async () => {
    render(<Harness readSize={sized(800, 800)} />);
    await userEvent.upload(screen.getByLabelText('عکس بنر'), file(PNG, 'sq.png', 'image/png'));
    expect(await screen.findByRole('alert')).toHaveTextContent('نسبت عکس باید ۳ به ۱ باشد');
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('a good image shows its preview and can be removed', async () => {
    const name = '<b>evil</b>.png';
    render(<Harness readSize={sized(1200, 400)} />);
    await userEvent.upload(screen.getByLabelText('عکس بنر'), file(PNG, name, 'image/png'));
    expect(await screen.findByRole('img', { name: 'پیش‌نمایش عکس بنر' })).toHaveAttribute(
      'src',
      'blob:preview',
    );
    expect(document.querySelector('b')).toBeNull();
    expect(screen.queryByText(name)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'حذف عکس' }));
    expect(screen.queryByRole('img')).toBeNull();
  });
});

describe('date range', () => {
  it('end before start is an error; equal days are fine', () => {
    expect(checkRange({ from: '2026-11-24', to: '2026-11-20' })).toBe(RANGE_ORDER_MSG);
    expect(checkRange({ from: '2026-11-20', to: '2026-11-20' })).toBeNull();
    expect(checkRange({ from: '', to: '' })).toBeNull();
    expect(checkRange({ from: '2026-11-20', to: '' })).toBe('تاریخ شروع و پایان را انتخاب کنید.');
  });

  it('first tap = start, second = end; an earlier second tap moves the start', () => {
    let r: DateRange = { from: '', to: '' };
    r = pickDay(r, '2026-11-20');
    expect(r).toEqual({ from: '2026-11-20', to: '' });
    r = pickDay(r, '2026-11-18');
    expect(r).toEqual({ from: '2026-11-18', to: '' });
    r = pickDay(r, '2026-11-24');
    expect(r).toEqual({ from: '2026-11-18', to: '2026-11-24' });
    expect(pickDay(r, '2026-11-25')).toEqual({ from: '2026-11-25', to: '' });
  });

  it('picks a range on the calendar, never after today', async () => {
    const user = userEvent.setup();
    const NOW = Date.parse('2026-11-24T09:00:00Z');
    function Harness() {
      const [v, setV] = useState<DateRange>({ from: '', to: '' });
      return <DateRangePicker label="بازه‌ی گزارش" value={v} onChange={setV} now={NOW} daysBack={30} />;
    }
    render(<Harness />);
    const cal = screen.getByRole('group', { name: 'بازه‌ی گزارش' });
    expect(within(cal).getByRole('button', { name: 'چهارشنبه ۴ آذر ۱۴۰۵' })).toBeDisabled();
    await user.click(within(cal).getByRole('button', { name: 'یکشنبه ۱ آذر ۱۴۰۵' }));
    await user.click(within(cal).getByRole('button', { name: 'سه‌شنبه ۳ آذر ۱۴۰۵' }));
    expect(screen.getByText('از یکشنبه ۱ آذر ۱۴۰۵ تا سه‌شنبه ۳ آذر ۱۴۰۵')).toBeInTheDocument();
    expect(within(cal).getByRole('button', { name: 'دوشنبه ۲ آذر ۱۴۰۵' }).className).toMatch(/mid/);
    await user.click(screen.getByRole('button', { name: 'پاک کردن تاریخ' }));
    expect(screen.getByText('روز شروع را انتخاب کنید.')).toBeInTheDocument();
  });
});

describe('DestinationSelect', () => {
  const DATA = {
    restaurants: [{ id: 'r1', name: 'رستوران سنتی' }],
    categories: [{ id: 'kebab', name: 'کباب' }],
  };
  function Harness({ load }: { load: () => Promise<typeof DATA> }) {
    const [v, setV] = useState<Destination>({ kind: 'none' });
    return (
      <>
        <DestinationSelect value={v} onChange={setV} load={load} />
        <output>{`${v.kind}:${v.id ?? ''}:${isDestinationComplete(v)}`}</output>
      </>
    );
  }

  it('a restaurant destination takes its options from the API', async () => {
    const user = userEvent.setup();
    const load = vi.fn(async () => DATA);
    render(<Harness load={load} />);
    await user.selectOptions(screen.getByLabelText('وقتی مشتری روی بنر می‌زند کجا برود؟'), 'rest');
    expect(screen.getByText('rest::false')).toBeInTheDocument();
    await user.selectOptions(await screen.findByLabelText('کدام رستوران؟'), 'r1');
    expect(screen.getByText('rest:r1:true')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('وقتی مشتری روی بنر می‌زند کجا برود؟'), 'cat');
    expect(
      within(screen.getByLabelText('کدام دسته؟')).getByRole('option', { name: 'کباب' }),
    ).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('a failed load can be retried', async () => {
    const user = userEvent.setup();
    const load = vi
      .fn<() => Promise<typeof DATA>>()
      .mockRejectedValueOnce(new Error('x'))
      .mockResolvedValue(DATA);
    render(<Harness load={load} />);
    await user.selectOptions(screen.getByLabelText('وقتی مشتری روی بنر می‌زند کجا برود؟'), 'cat');
    await user.click(await screen.findByRole('button', { name: 'تلاش دوباره' }));
    await waitFor(() => expect(screen.getByLabelText('کدام دسته؟')).toBeInTheDocument());
  });
});
