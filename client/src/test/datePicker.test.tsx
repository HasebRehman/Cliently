import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DatePicker } from '../components/ui/DatePicker.js';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('opens outside a clipping form without scrolling it and selects a date', () => {
  const change = vi.fn();
  const { container } = render(<div style={{ overflow: 'hidden', height: 100 }}>
    <DatePicker value="2026-12-10" onChange={change} />
  </div>);
  fireEvent.click(screen.getByRole('button', { name: /Dec 10, 2026/ }));
  const calendar = screen.getByRole('dialog', { name: 'Choose date' });
  expect(calendar.parentElement).toBe(document.body);
  expect(container).not.toContainElement(calendar);
  fireEvent.mouseDown(screen.getByRole('button', { name: 'Next Month' }));
  fireEvent.click(screen.getByRole('button', { name: 'Next Month' }));
  expect(calendar).toHaveTextContent('January 2027');
  fireEvent.click(screen.getByRole('button', { name: '15' }));
  expect(change).toHaveBeenCalledWith('2027-01-15');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('flips upward near the bottom, stays inside the viewport and handles Escape before the modal', () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    top: 650, bottom: 700, left: 950, right: 1100, width: 150, height: 50,
    x: 950, y: 650, toJSON() {},
  });
  const parentEscape = vi.fn();
  window.addEventListener('keydown', parentEscape);
  render(<DatePicker value="2026-12-10" onChange={vi.fn()} />);
  const trigger = screen.getByRole('button', { name: /Dec 10, 2026/ });
  fireEvent.click(trigger);
  const calendar = screen.getByRole('dialog', { name: 'Choose date' });
  expect(calendar).toHaveStyle({ position: 'fixed' });
  expect(parseFloat(calendar.style.top)).toBeLessThan(650);
  expect(parseFloat(calendar.style.left) + parseFloat(calendar.style.width)).toBeLessThanOrEqual(window.innerWidth - 12);
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(parentEscape).not.toHaveBeenCalled();
  expect(trigger).toHaveFocus();
  window.removeEventListener('keydown', parentEscape);
});

it('dismisses the calendar when clicking outside', () => {
  render(<DatePicker onChange={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /Select target deadline/ }));
  fireEvent.mouseDown(document.body);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
