import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ChatPage } from '../pages/chat/ChatPage.js';
const mocks = vi.hoisted(() => ({ role: 'OWNER', get: vi.fn(), post: vi.fn(), delete: vi.fn(), refresh: vi.fn(), online: vi.fn(() => true), typing: vi.fn(), markRead: vi.fn(), receive: undefined as undefined | ((message: any) => void) }));
vi.mock('../lib/apiClient.js', () => ({ api: mocks }));
vi.mock('../contexts/AuthContext.js', () => ({ useAuth: () => ({ currentRole: mocks.role, user: { id: 'owner' } }) }));
vi.mock('../contexts/ChatContext.js', () => ({ useChatContext: () => ({ refreshUnreadCount: mocks.refresh, isUserOnline: mocks.online }) }));
vi.mock('../hooks/useChatSocket.js', () => ({ useChatSocket: (options: any) => { mocks.receive = options.onNewMessage; return { isConnected: true, typingUsers: [], sendTyping: mocks.typing, markRead: mocks.markRead }; } }));
vi.mock('../components/chat/NewDirectChatModal.js', () => ({ NewDirectChatModal: () => null }));
vi.mock('../components/chat/NewGroupChatModal.js', () => ({ NewGroupChatModal: () => null }));
vi.mock('../components/chat/GroupDetailsModal.js', () => ({ GroupDetailsModal: () => null }));
const messages = [
 { id: 'm1', roomId: 'room', senderId: 'other', senderName: 'Jamie', content: 'The new design is ready.', createdAt: '2026-12-04T12:00:00Z' },
 { id: 'm2', roomId: 'room', senderId: 'owner', senderName: 'Alex', content: 'Thanks for sharing.', isSender: true, createdAt: '2026-12-04T12:01:00Z' },
 { id: 'm3', roomId: 'room', senderId: 'other', senderName: 'Jamie', type: 'meeting', meetingId: 'meeting', content: 'Hidden meeting notification', createdAt: '2026-12-04T12:02:00Z' },
];
beforeEach(() => {
 cleanup(); vi.clearAllMocks(); mocks.role = 'OWNER';
 Element.prototype.scrollIntoView = vi.fn();
 mocks.get.mockImplementation(async (url: string) => url.includes('/messages?') ? { messages, nextCursor: null } : [{ id: 'room', type: 'DIRECT', name: 'Jamie Parker', participants: [{ userId: 'other', name: 'Jamie' }], participantsCount: 2, unreadCount: 1 }]);
 mocks.post.mockResolvedValue({ ...messages[1], id: 'sent', content: 'Looks good!' });
});
it('preserves conversation selection, date grouping and sending without showing meeting messages', async () => {
 render(<MemoryRouter><ChatPage /></MemoryRouter>);
 await screen.findByText('The new design is ready.');
 expect(screen.getByRole('button', { name: /Jamie Parker/ })).toHaveAttribute('aria-pressed', 'true');
 expect(screen.getAllByText(new Date(messages[0].createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }))).toHaveLength(1);
 expect(screen.queryByText('Hidden meeting notification')).not.toBeInTheDocument();
 fireEvent.change(screen.getByRole('textbox', { name: 'Message' }), { target: { value: 'Looks good!' } });
 fireEvent.click(screen.getByRole('button', { name: 'Send' }));
 await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/api/v1/chat/rooms/room/messages', expect.objectContaining({ content: 'Looks good!' })));
 act(() => mocks.receive?.({ ...messages[1], id: 'sent', content: 'Looks good!' }));
 expect(await screen.findByText('Looks good!', { selector: 'p' })).toBeInTheDocument();
 expect(screen.getByRole('textbox', { name: 'Message' })).toHaveValue('');
});
it('keeps conversation search working and group creation hidden from clients', async () => {
 mocks.role = 'CLIENT'; render(<MemoryRouter><ChatPage /></MemoryRouter>);
 await screen.findByRole('button', { name: /Jamie Parker/ });
 expect(screen.queryByTitle('Create Group Chat')).not.toBeInTheDocument();
 fireEvent.change(screen.getByRole('textbox', { name: 'Search conversations' }), { target: { value: 'Unknown person' } });
 expect(screen.queryByRole('button', { name: /Jamie Parker/ })).not.toBeInTheDocument();
});

it('opens an authorized conversation from a notification link', async () => {
 mocks.get.mockImplementation(async (url: string) => url.includes('/messages?') ? { messages: [], nextCursor: null } : [{ id: 'first', type: 'DIRECT', name: 'First chat', participants: [], participantsCount: 1 }, { id: 'target', type: 'DIRECT', name: 'Requested chat', participants: [], participantsCount: 1 }]);
 render(<MemoryRouter initialEntries={['/chat?roomId=target']}><ChatPage /></MemoryRouter>);
 expect(await screen.findByRole('heading', { name: 'Requested chat' })).toBeInTheDocument();
 expect(screen.getByRole('button', { name: /Requested chat/ })).toHaveAttribute('aria-pressed', 'true');
});
