import { beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { LoginPage } from '../pages/auth/LoginPage.js';
import { RegisterPage } from '../pages/auth/RegisterPage.js';
const mocks = vi.hoisted(() => ({ login: vi.fn(), post: vi.fn(), success: vi.fn() }));
vi.mock('../contexts/AuthContext.js', () => ({ useAuth: () => ({ login: mocks.login }) }));
vi.mock('../contexts/ToastContext.js', () => ({ useToast: () => ({ success: mocks.success }) }));
vi.mock('../lib/apiClient.js', () => ({ api: { post: mocks.post } }));
function Location() { return <div data-testid="location">{useLocation().pathname}</div>; }
beforeEach(() => { cleanup(); vi.clearAllMocks(); mocks.login.mockResolvedValue(undefined); mocks.post.mockResolvedValue({}); });
it('shows and hides the sign-in password and preserves the requested destination', async () => {
  render(<MemoryRouter initialEntries={['/login?redirect=%2Fprojects']}><LoginPage /><Location /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText(/Email Address/), { target: { value: 'person@example.com' } });
  const password = screen.getByLabelText(/^Password/);
  fireEvent.change(password, { target: { value: 'Example123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
  expect(password).toHaveAttribute('type', 'text');
  expect(mocks.login).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Hide password' }));
  expect(password).toHaveAttribute('type', 'password');
  fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
  await waitFor(() => expect(mocks.login).toHaveBeenCalledWith('person@example.com', 'Example123', undefined));
  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/projects'));
});
it('supports independent registration password toggles and creates the original account payload', async () => {
  render(<MemoryRouter><RegisterPage /></MemoryRouter>);
  for (const [label, value] of [['First Name', 'Jane'], ['Last Name', 'Doe'], ['Email Address', 'jane@example.com'], ['Organization Name', 'Studio'], ['Password', 'Example123'], ['Confirm Password', 'Example123']]) {
    fireEvent.change(screen.getByLabelText(new RegExp('^'+label)), { target: { value } });
  }
  fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
  expect(screen.getByLabelText(/^Password/)).toHaveAttribute('type', 'text');
  expect(screen.getByLabelText(/^Confirm Password/)).toHaveAttribute('type', 'password');
  fireEvent.click(screen.getByRole('button', { name: 'Show confirm password' }));
  expect(screen.getByLabelText(/^Confirm Password/)).toHaveAttribute('type', 'text');
  fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));
  await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/auth/register', { firstName: 'Jane', lastName: 'Doe', email: 'jane@example.com', orgName: 'Studio', password: 'Example123' }, { skipAuth: true, skipOrgHeader: true }));
  expect(await screen.findByText('Account created successfully')).toBeInTheDocument();
});
