import { it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PasswordInput } from '../components/ui/PasswordInput.js';

it('toggles each password independently without changing values or submitting the form', () => {
  const submit = vi.fn(event => event.preventDefault());
  render(<form onSubmit={submit}>
    <PasswordInput label="Current Password" defaultValue="Existing123" />
    <PasswordInput label="New Password" defaultValue="New12345" />
    <PasswordInput label="Confirm New Password" defaultValue="New12345" />
  </form>);
  const current = screen.getByLabelText('Current Password');
  const next = screen.getByLabelText('New Password');
  const confirm = screen.getByLabelText('Confirm New Password');
  expect(current).toHaveAttribute('type', 'password');
  fireEvent.click(screen.getByRole('button', { name: 'Show current password' }));
  expect(current).toHaveAttribute('type', 'text');
  expect(current).toHaveValue('Existing123');
  expect(next).toHaveAttribute('type', 'password');
  expect(confirm).toHaveAttribute('type', 'password');
  fireEvent.click(screen.getByRole('button', { name: 'Hide current password' }));
  expect(current).toHaveAttribute('type', 'password');
  fireEvent.click(screen.getByRole('button', { name: 'Show new password' }));
  fireEvent.click(screen.getByRole('button', { name: 'Show confirm new password' }));
  expect(next).toHaveAttribute('type', 'text');
  expect(confirm).toHaveAttribute('type', 'text');
  expect(submit).not.toHaveBeenCalled();
});
