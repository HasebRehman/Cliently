import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChatMessage } from '../../types/chat.js';
import { WhatsAppDoubleTick } from './WhatsAppDoubleTick.js';
import { MeetingMessageCard } from './MeetingMessageCard.js';
import { FileText, Download, ExternalLink, X, Trash2, CircleSlash, User } from 'lucide-react';
import { Modal } from '../ui/Modal.js';
import { Button } from '../ui/Button.js';
import { cn } from '../../lib/utils.js';

interface ChatMessageBubbleProps {
  message: ChatMessage;
  isGroup?: boolean;
  onDelete?: (messageId: string) => void;
  onJoinMeeting?: (meetingId: string) => void;
}

function formatFileSize(bytes?: number | null): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isImageAttachment(type?: string | null, name?: string | null): boolean {
  if (type && type.startsWith('image/')) return true;
  if (name && /\.(jpeg|jpg|png|gif|webp|svg)$/i.test(name)) return true;
  return false;
}

function isVideoAttachment(type?: string | null, name?: string | null): boolean {
  if (type && type.startsWith('video/')) return true;
  if (name && /\.(mp4|webm|mov|ogg)$/i.test(name)) return true;
  return false;
}

export const ChatMessageBubble: React.FC<ChatMessageBubbleProps> = ({
  message,
  isGroup = false,
  onDelete,
  onJoinMeeting,
}) => {
  const [showImageModal, setShowImageModal] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const imageTriggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!showImageModal) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.stopPropagation(); setShowImageModal(false); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
      imageTriggerRef.current?.focus();
    };
  }, [showImageModal]);

  const isSender = Boolean(message.isSender);

  const formattedTime = new Date(message.createdAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const isMeeting = message.type === 'meeting' || Boolean(message.meetingId);
  const isImage = isImageAttachment(message.attachmentType, message.attachmentName);
  const isVideo = isVideoAttachment(message.attachmentType, message.attachmentName);
  const isGenericFile = Boolean(message.attachmentUrl && !isImage && !isVideo);

  const handleDelete = () => {
    if (onDelete) {
      onDelete(message.id);
    }
  };

  // If message was deleted (WhatsApp style)
  if (message.isDeleted) {
    return (
      <div
        className={cn(
          'flex w-fit items-end gap-2.5 max-w-[92%] sm:max-w-[80%] md:max-w-[85%] xl:max-w-[75%] animate-in fade-in slide-in-from-bottom-1 duration-150 relative',
          isSender ? 'ml-auto flex-row-reverse' : 'mr-auto flex-row'
        )}
      >
        {!isSender && (
          <div className="w-8 h-8 rounded-full bg-white border border-blue-100 flex-shrink-0 flex items-center justify-center text-[#535C91] mb-1 overflow-hidden">
            {message.senderAvatar ? (
              <img src={message.senderAvatar} alt={message.senderName} className="w-full h-full object-cover" />
            ) : (
              <User className="w-4 h-4 text-[#535C91]" />
            )}
          </div>
        )}

        <div className="flex flex-col min-w-0">
          {!isSender && isGroup && (
            <span className="text-[11px] font-bold text-slate-400 mb-1 ml-1">
              {message.senderName}
            </span>
          )}

          <div
            className={cn(
              'rounded-2xl px-3.5 py-2 shadow-sm relative text-xs flex items-center gap-2 italic select-none',
              isSender
                ? 'bg-indigo-50 border border-indigo-100 text-slate-500 rounded-br-sm'
                : 'bg-white border border-slate-200 text-slate-500 rounded-bl-sm'
            )}
          >
            <CircleSlash className="w-3.5 h-3.5 flex-shrink-0 text-slate-500" />
            <span>{isSender ? 'You deleted this message' : 'This message was deleted'}</span>
            <span className="text-[10px] text-slate-500 not-italic ml-1">
              {formattedTime}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <div
        className={cn(
          'flex w-fit items-end gap-2.5 max-w-[92%] sm:max-w-[80%] md:max-w-[85%] xl:max-w-[75%] animate-in fade-in slide-in-from-bottom-1 duration-150 group relative',
          isSender ? 'ml-auto flex-row-reverse' : 'mr-auto flex-row'
        )}
      >
        {/* Avatar for incoming messages */}
        {!isSender && (
          <div className="w-8 h-8 rounded-full bg-white border border-blue-100 flex-shrink-0 flex items-center justify-center text-[#535C91] mb-1 overflow-hidden">
            {message.senderAvatar ? (
              <img src={message.senderAvatar} alt={message.senderName} className="w-full h-full object-cover" />
            ) : (
              <User className="w-4 h-4 text-[#535C91]" />
            )}
          </div>
        )}

        {/* Keep the action visible and separate from the message text. */}
        {isSender && onDelete && (
          <div className="self-center shrink-0">
            <button
              type="button"
              onClick={() => setIsConfirmingDelete(true)}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-400 shadow-sm transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 cursor-pointer"
              title="Delete message"
              aria-label="Delete message"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="flex flex-col min-w-0">
          {/* Sender Name for group chats */}
          {!isSender && isGroup && (
            <span className="text-[11px] font-semibold text-[#535C91] mb-1.5 ml-1">
              {message.senderName}
            </span>
          )}

          {isMeeting ? (
            <div className="flex flex-col gap-1">
              <MeetingMessageCard message={message} onJoinMeeting={onJoinMeeting} />
              <div
                className={cn(
                  'flex items-center gap-1.5 px-1 text-[10px]',
                  isSender ? 'justify-end text-slate-400' : 'justify-start text-slate-500'
                )}
              >
                <span>{formattedTime}</span>
                {isSender && (
                  <WhatsAppDoubleTick
                    isRead={message.isRead}
                    className={cn(
                      'w-3.5 h-3.5 ml-0.5',
                      message.isRead ? 'text-blue-400' : 'text-slate-500'
                    )}
                  />
                )}
              </div>
            </div>
          ) : (
            <div
              className={cn(
                'min-w-[84px] rounded-[18px] px-3.5 py-2.5 shadow-sm relative leading-relaxed break-words [overflow-wrap:anywhere] text-sm',
                isSender
                  ? 'bg-[#E3EEFF] text-slate-800 rounded-br-[5px] border border-blue-200/70'
                  : 'bg-[#E3EEFF] text-slate-800 border border-blue-200/70 rounded-bl-[5px]'
              )}
            >
            {/* Image Attachment */}
            {isImage && message.attachmentUrl && (
              <button type="button" ref={imageTriggerRef} aria-label="View image attachment" className="block mb-2 -mx-2 -mt-1 overflow-hidden rounded-xl bg-slate-950 relative group cursor-pointer border border-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9290C3]" onClick={() => setShowImageModal(true)}>
                <img
                  src={message.attachmentUrl}
                  alt={message.attachmentName || 'Attachment image'}
                  className="w-full max-h-72 object-cover rounded-xl transition-transform duration-200 group-hover:scale-[1.02]"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-slate-950/40 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center justify-center">
                  <div className="p-2 rounded-full bg-slate-900/90 text-white border border-slate-700 backdrop-blur-sm shadow-md">
                    <ExternalLink className="w-4 h-4" />
                  </div>
                </div>
              </button>
            )}

            {/* Video Attachment */}
            {isVideo && message.attachmentUrl && (
              <div className="mb-2 -mx-2 -mt-1 overflow-hidden rounded-xl bg-black border border-slate-800">
                <video
                  src={message.attachmentUrl}
                  controls
                  className="w-full max-h-72 rounded-xl"
                  preload="metadata"
                />
              </div>
            )}

            {/* Generic File Attachment */}
            {isGenericFile && message.attachmentUrl && (
              <a
                href={message.attachmentUrl}
                target="_blank"
                rel="noopener noreferrer"
                download={message.attachmentName || 'attachment'}
                className={cn(
                  'flex items-center gap-3 p-2.5 mb-2 rounded-xl border transition-colors group',
                  isSender
                    ? 'bg-white/60 border-blue-200 hover:bg-white/80 text-slate-800'
                    : 'bg-slate-50 border-slate-200 hover:border-indigo-300 text-slate-800'
                )}
              >
                <div className={cn('p-2 rounded-lg', isSender ? 'bg-white text-[#535C91]' : 'bg-indigo-50 text-indigo-600 border border-indigo-100')}>
                  <FileText className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0 pr-2">
                  <p className={cn('text-xs font-semibold truncate', isSender ? 'text-slate-800' : 'text-slate-800')}>
                    {message.attachmentName || 'Download File'}
                  </p>
                  <p className={cn('text-[10px]', isSender ? 'text-[#535C91]' : 'text-slate-400')}>
                    {formatFileSize(message.attachmentSize)}
                  </p>
                </div>
                <div className={cn('p-1.5 rounded-md transition-colors', isSender ? 'text-[#535C91]' : 'text-slate-500 group-hover:text-indigo-600')}>
                  <Download className="w-4 h-4" />
                </div>
              </a>
            )}

            {/* Message Text Content */}
            {message.content && (
              <p className="whitespace-pre-wrap leading-relaxed select-text text-sm">
                {message.content}
              </p>
            )}

            {/* Timestamp & WhatsApp Double Ticks */}
            <div
              className={cn(
                'flex items-center gap-1.5 justify-end mt-1.5 text-[10px] font-medium tabular-nums',
                isSender ? 'text-[#535C91]' : 'text-slate-400'
              )}
            >
              <span>{formattedTime}</span>
              {isSender && (
                <WhatsAppDoubleTick
                  isRead={message.isRead}
                  className={cn(
                    'w-3.5 h-3.5 ml-0.5',
                    message.isRead ? 'text-blue-600' : 'text-slate-400'
                  )}
                />
              )}
            </div>
          </div>
        )}
      </div>
    </div>

      {isConfirmingDelete && (
        <Modal isOpen onClose={() => setIsConfirmingDelete(false)} title="Delete message?" description="Review the message before removing it." size="md">
          <p className="text-sm text-slate-600">This message will be removed for everyone in this conversation.</p>
          <div className="mt-4 max-h-32 overflow-y-auto rounded-xl border border-blue-100 bg-[#E3EEFF] p-4 text-sm text-slate-700 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
            {message.content || message.attachmentName || 'Attachment'}
          </div>
          <div className="mt-5 flex justify-end gap-3 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={() => setIsConfirmingDelete(false)}>Cancel</Button>
            <Button variant="danger" leftIcon={<Trash2 className="h-4 w-4" />} onClick={() => { setIsConfirmingDelete(false); handleDelete(); }}>Delete message</Button>
          </div>
        </Modal>
      )}

      {/* Render outside transformed chat containers so the preview covers the viewport. */}
      {showImageModal && message.attachmentUrl && createPortal(
        <div role="dialog" aria-modal="true" aria-label="Image preview"
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/85 p-3 sm:p-6 backdrop-blur-sm"
          onClick={(event) => { if (event.target === event.currentTarget) setShowImageModal(false); }}>
          <div className="flex h-[90dvh] max-h-[1000px] w-full max-w-5xl min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-white/10 bg-slate-900 px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white" title={message.attachmentName || 'Image preview'}>{message.attachmentName || 'Image preview'}</p>
                <p className="mt-0.5 text-xs text-slate-400">Image attachment</p>
              </div>
              <button type="button" autoFocus aria-label="Close image preview" onClick={() => setShowImageModal(false)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center bg-[#080D20] p-3 sm:p-5">
              <img src={message.attachmentUrl} alt={message.attachmentName || 'Full preview'} className="h-full w-full min-h-0 object-contain" />
            </div>
          </div>
        </div>, document.body
      )}
    </>
  );
};
