import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '@/api/errors';
import { useAdminRouter } from '../router/router';
import { DataTable, type Column, type DataTableProps } from './DataTable';
import { readListQuery, type ListQueryConfig } from './listQuery';
import { useListData, useListQuery, type ListPage } from './useList';

interface Row {
  id: string;
  name: string;
  phone: string;
  total: number;
  at: string;
}
const COLUMNS: Column<Row>[] = [
  { key: 'name', label: 'نام', mobile: 'primary', sortable: true },
  { key: 'phone', label: 'موبایل', mobile: 'secondary', format: 'raw' },
  { key: 'total', label: 'مبلغ', mobile: 'secondary', format: 'money', numeric: true, sortable: true },
  { key: 'at', label: 'زمان', mobile: 'hidden', format: 'datetime' },
];
const ROWS: Row[] = [
  { id: 'r1', name: 'رستوران الف', phone: '0913***0001', total: 125000, at: '2026-12-08T10:30:00Z' },
  { id: 'r2', name: 'رستوران ب', phone: '0913***0002', total: 9000, at: '2026-12-08T11:00:00Z' },
];
const CONFIG: ListQueryConfig = { sortable: ['name', 'total'], filters: { status: ['open', 'closed'] } };

function setup(over: Partial<DataTableProps<Row>> = {}) {
  const onQuery = vi.fn();
  const onRetry = vi.fn();
  const props: DataTableProps<Row> = {
    label: 'رستوران‌ها',
    columns: COLUMNS,
    rows: ROWS,
    total: 45,
    status: 'ready',
    rowKey: (r) => r.id,
    query: readListQuery(new URLSearchParams(''), CONFIG),
    onQuery,
    onRetry,
    empty: { title: 'رستورانی پیدا نشد', text: 'فیلترها را تغییر دهید.' },
    ...over,
  };
  render(<DataTable {...props} />);
  return { onQuery, onRetry };
}

const phoneWidth = (matches: boolean) =>
  vi.stubGlobal(
    'matchMedia',
    vi.fn((q: string) => ({ matches, media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );

describe('DataTable', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('renders a table with Persian numbers, money and dates', () => {
    setup();
    const table = screen.getByRole('table', { name: 'رستوران‌ها' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['نام', 'موبایل', 'مبلغ', 'زمان']);
    expect(within(table).getByText('۱۲۵٬۰۰۰ تومان')).toBeInTheDocument();
    expect(within(table).getByText('0913***0001')).toBeInTheDocument();
    expect(within(table).getAllByRole('row')[1].textContent).toMatch(/۱۴۰۵/);
    expect(screen.getByText('۴۵ مورد')).toBeInTheDocument();
    expect(screen.getByText('صفحه‌ی ۱ از ۳')).toBeInTheDocument();
  });

  it('below 768 renders cards: primary as title, secondary as label/value, hidden left out', () => {
    phoneWidth(true);
    setup();
    expect(screen.queryByRole('table')).toBeNull();
    const cards = within(screen.getByRole('list', { name: 'رستوران‌ها' })).getAllByRole('listitem');
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveTextContent('رستوران الف');
    expect(within(cards[0]).getByText('موبایل')).toBeInTheDocument();
    expect(within(cards[0]).queryByText('زمان')).toBeNull();
    expect(screen.getByRole('combobox', { name: 'مرتب‌سازی' })).toBeInTheDocument();
  });

  it('at 768 and wider renders the table', () => {
    phoneWidth(false);
    setup();
    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  it('shows a script-like string as plain text', () => {
    const evil = '<img src=x onerror="window.__xss=true"><b>bold</b>';
    setup({ rows: [{ ...ROWS[0], name: evil }] });
    expect(screen.getByText(evil)).toBeInTheDocument();
    expect(document.querySelector('img[src="x"]')).toBeNull();
    expect(document.querySelector('td b')).toBeNull();
    expect((window as { __xss?: boolean }).__xss).toBeUndefined();
  });

  it('loading state', () => {
    setup({ status: 'loading' });
    expect(screen.getByRole('status', { name: 'در حال بارگذاری' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'صفحه‌بندی' })).toBeNull();
  });

  it('empty state', () => {
    setup({ rows: [], total: 0 });
    expect(screen.getByRole('heading', { name: 'رستورانی پیدا نشد' })).toBeInTheDocument();
  });

  it('error state retries', async () => {
    const { onRetry } = setup({ status: 'error' });
    await userEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'تلاش دوباره' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('offline state', () => {
    setup({ status: 'offline' });
    expect(screen.getByRole('alert')).toHaveTextContent('اتصال اینترنت برقرار نیست');
  });

  it('sort header, filter chip and pager ask for a new query', async () => {
    const user = userEvent.setup();
    const { onQuery } = setup({
      filters: [{ key: 'status', label: 'وضعیت', options: [{ value: 'open', label: 'باز' }] }],
    });
    await user.click(screen.getByRole('button', { name: 'مبلغ' }));
    expect(onQuery).toHaveBeenLastCalledWith({ sort: 'total', dir: 'asc' });
    await user.click(
      within(screen.getByRole('group', { name: 'وضعیت' })).getByRole('button', { name: 'باز' }),
    );
    expect(onQuery).toHaveBeenLastCalledWith({ filters: { status: 'open' } });
    expect(screen.getByRole('button', { name: 'قبلی' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'بعدی' }));
    expect(onQuery).toHaveBeenLastCalledWith({ page: 2 });
  });

  it('marks the sorted column', () => {
    setup({ query: readListQuery(new URLSearchParams('sort=total&dir=desc'), CONFIG) });
    expect(screen.getByRole('columnheader', { name: 'مبلغ' })).toHaveAttribute('aria-sort', 'descending');
  });
});

function Harness({ load }: { load: (q: unknown) => Promise<ListPage<Row>> }) {
  const [query, setQuery] = useListQuery(CONFIG);
  const { status, rows, total, retry } = useListData(load, query);
  return (
    <DataTable
      label="رستوران‌ها"
      columns={COLUMNS}
      rows={rows}
      total={total}
      status={status}
      rowKey={(r) => r.id}
      query={query}
      onQuery={setQuery}
      onRetry={retry}
      empty={{ title: 'خالی' }}
      searchPlaceholder="جست‌وجوی نام"
      filters={[{ key: 'status', label: 'وضعیت', options: [{ value: 'open', label: 'باز' }] }]}
    />
  );
}

describe('DataTable with the URL (useListQuery + useListData)', () => {
  const go = (url: string) => {
    history.replaceState(null, '', url);
    act(() => useAdminRouter.setState({ url, query: new URL(url, location.origin).searchParams }));
  };
  beforeEach(() => go('/restaurants'));

  it('URL → server query → URL round trip', async () => {
    const user = userEvent.setup();
    go('/restaurants?status=open&page=2');
    const load = vi.fn(async () => ({ items: ROWS, total: 45 }));
    render(<Harness load={load} />);
    await screen.findByRole('table');
    expect(load).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2, filters: { status: 'open' } }),
      expect.anything(),
    );

    await user.click(screen.getByRole('button', { name: 'نام' }));
    expect(location.search).toBe('?status=open&sort=name');
    await waitFor(() =>
      expect(load).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 1, sort: 'name' }),
        expect.anything(),
      ),
    );

    await user.click(await screen.findByRole('button', { name: 'بعدی' }));
    expect(location.search).toBe('?status=open&sort=name&page=2');
  });

  it('search is debounced, digits normalized, and replaces the history entry', async () => {
    const user = userEvent.setup();
    const load = vi.fn(async () => ({ items: ROWS, total: 2 }));
    render(<Harness load={load} />);
    await screen.findByRole('table');
    const before = history.length;
    await user.type(screen.getByRole('searchbox', { name: 'جست‌وجو' }), '۰۹۱۳');
    await waitFor(() => expect(location.search).toBe('?q=0913'));
    expect(history.length).toBe(before);
  });

  it('offline answer → offline state; retry asks again', async () => {
    const user = userEvent.setup();
    const load = vi
      .fn<(q: unknown) => Promise<ListPage<Row>>>()
      .mockRejectedValueOnce(new ApiError({ status: 0, kind: 'offline' }))
      .mockResolvedValue({ items: ROWS, total: 2 });
    render(<Harness load={load} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('اتصال اینترنت برقرار نیست');
    await user.click(screen.getByRole('button', { name: 'تلاش دوباره' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(2);
  });
});
