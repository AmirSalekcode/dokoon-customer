import { render, screen } from '@testing-library/react';
import { AdminApp } from './AdminApp';

describe('AdminApp', () => {
  it('renders the admin panel title', () => {
    render(<AdminApp />);
    expect(screen.getByRole('heading', { level: 1, name: 'پنل مدیریت دکون' })).toBeInTheDocument();
  });
});
