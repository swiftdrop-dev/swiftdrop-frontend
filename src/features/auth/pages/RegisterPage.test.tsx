import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import RegisterPage from './RegisterPage';
import { AuthProvider } from '../context/AuthContext';
import { authService } from '../../../services/auth.service';

vi.mock('../../../services/auth.service', () => ({
  authService: {
    login: vi.fn(),
    register: vi.fn(),
    googleLogin: vi.fn(),
    logout: vi.fn(),
    getToken: vi.fn(),
  },
}));

function renderRegisterPage(initialRoute = '/register') {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <AuthProvider>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/customer" element={<div>Customer Dashboard Screen</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('RegisterPage Google OAuth & Regression Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('renders Google Sign-Up button and divider', () => {
    renderRegisterPage();

    const googleBtn = screen.getByRole('button', { name: /sign up with google/i });
    expect(googleBtn).toBeInTheDocument();
    expect(screen.getByText(/or continue with/i)).toBeInTheDocument();
  });

  it('does not create a session when Google sign-up is not configured', async () => {
    renderRegisterPage();

    fireEvent.click(screen.getByRole('button', { name: /sign up with google/i }));

    expect(await screen.findByText('Google Sign-In is not configured.')).toBeInTheDocument();
    expect(authService.googleLogin).not.toHaveBeenCalled();
    expect(localStorage.getItem('swiftdrop_token')).toBeNull();
  });

  it('displays error message when Google sign-up is unavailable', async () => {
    renderRegisterPage();

    fireEvent.click(screen.getByRole('button', { name: /sign up with google/i }));

    expect(await screen.findByText('Google Sign-In is not configured.')).toBeInTheDocument();
    expect(screen.queryByText('Customer Dashboard Screen')).not.toBeInTheDocument();
  });

  it('preserves existing registration form submission flow as regression check', async () => {
    vi.mocked(authService.register).mockResolvedValueOnce({
      token: 'jwt-register-token',
      id: 'cust-standard',
      email: 'standard@example.com',
      name: 'Standard User',
      role: 'customer',
    });

    renderRegisterPage();

    fireEvent.change(screen.getByLabelText(/full name/i), {
      target: { value: 'Standard User' },
    });
    fireEvent.change(screen.getByLabelText(/^email/i), {
      target: { value: 'standard@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/phone/i), {
      target: { value: '077-1234567' },
    });
    fireEvent.change(screen.getByLabelText(/^password/i), {
      target: { value: 'securepassword123' },
    });

    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(authService.register).toHaveBeenCalledWith({
      name: 'Standard User',
      email: 'standard@example.com',
      phone: '077-1234567',
      password: 'securepassword123',
      role: 'customer',
    });

    expect(await screen.findByText('Customer Dashboard Screen')).toBeInTheDocument();
  });

  it('offers customer, merchant, courier and dispatcher but never admin', () => {
    renderRegisterPage();

    const options = screen.getAllByRole('radio').map(o => o.textContent ?? '').join(' ');
    expect(options).toMatch(/Customer/);
    expect(options).toMatch(/Merchant/);
    expect(options).toMatch(/Courier/);
    expect(options).toMatch(/Dispatcher/);
    expect(options).not.toMatch(/admin/i);
    expect(screen.getByRole('radio', { name: /customer/i })).toHaveAttribute('aria-checked', 'true');
  });

  it('shows the approval screen and starts no session for a dispatcher signup', async () => {
    vi.mocked(authService.register).mockResolvedValue({
      token: null,
      id: 'disp-1',
      name: 'New Dispatcher',
      email: 'disp@example.com',
      role: 'dispatcher',
      pendingApproval: true,
    });

    renderRegisterPage();

    fireEvent.click(screen.getByRole('radio', { name: /dispatcher/i }));
    expect(screen.getByText(/admin must approve this account/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'New Dispatcher' } });
    fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: 'disp@example.com' } });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: 'securepassword123' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(authService.register).toHaveBeenCalledWith(expect.objectContaining({ role: 'dispatcher' }));
    expect(await screen.findByText(/waiting for approval/i)).toBeInTheDocument();
    expect(localStorage.getItem('swiftdrop_token')).toBeNull();
    expect(localStorage.getItem('swiftdrop_user')).toBeNull();
  });
});
