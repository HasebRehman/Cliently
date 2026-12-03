import React from 'react';
import { ChatMessage } from '../../types/chat.js';
import { useAuth } from '../../contexts/AuthContext.js';
import { Video, CheckCircle2, ArrowRight } from 'lucide-react';
import { cn } from '../../lib/utils.js';

interface MeetingMessageCardProps {
  message: ChatMessage;
  onJoinMeeting?: (meetingId: string) => void;
}

export const MeetingMessageCard: React.FC<MeetingMessageCardProps> = ({
  message,
  onJoinMeeting,
}) => {
  const { user } = useAuth();
  const meeting = message.meeting;
  const meetingId = message.meetingId || meeting?.id;

  const title = meeting?.title || message.content || 'Instant Video Meeting';
  const rawStatus = meeting?.status || 'live';
  const now = new Date();
  const isExpired =
    rawStatus === 'expired' ||
    (rawStatus !== 'live' &&
      rawStatus !== 'ended' &&
      meeting?.endTime &&
      new Date(meeting.endTime) < now);
  const isLive = rawStatus === 'live' && !isExpired;
  const isHost = meeting?.createdById === user?.id || message.senderId === user?.id;
  const hostName = meeting?.hostName || message.senderName || 'Team Member';

  const handleJoin = () => {
    if (isLive && meetingId && onJoinMeeting) {
      onJoinMeeting(meetingId);
    }
  };

  return (
    <div
      className={cn(
        'w-full max-w-sm rounded-2xl border p-4 shadow-sm transition-all duration-200 text-left',
        isLive
          ? 'bg-white border-indigo-200 ring-1 ring-indigo-100'
          : 'bg-white border-slate-200 text-slate-500'
      )}
    >
      {/* Top Header with Badge */}
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={cn(
              'w-8 h-8 rounded-xl flex items-center justify-center shrink-0',
              isLive
                ? 'bg-indigo-50 text-indigo-600 border border-indigo-100'
                : 'bg-slate-50 text-slate-500 border border-slate-200'
            )}
          >
            <Video className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] uppercase font-extrabold tracking-wider text-indigo-600 block">
              Video Conference
            </span>
            <span className="text-xs text-slate-500 truncate block">
              Host: <strong className="text-slate-800 font-semibold">{hostName}</strong>
            </span>
          </div>
        </div>

        <div className="shrink-0">
          {isLive ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Live
            </span>
          ) : isExpired ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-rose-600 border border-rose-200">
              Expired
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
              <CheckCircle2 className="w-3 h-3 text-slate-500" />
              Ended
            </span>
          )}
        </div>
      </div>

      {/* Meeting Title */}
      <h4 className="text-sm font-bold text-slate-900 tracking-tight mb-3 line-clamp-2">
        {title}
      </h4>

      {/* Action CTA */}
      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-500 font-medium truncate">
          {isLive
            ? isHost
              ? 'You started this meeting'
              : 'Click to join now'
            : isExpired
            ? 'Meeting has expired'
            : 'Meeting has concluded'}
        </span>

        {isLive && (
          <button
            type="button"
            onClick={handleJoin}
            disabled={!meetingId}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold shadow-sm transition-colors shrink-0 cursor-pointer bg-[#1B1A55] hover:bg-[#535C91] text-white disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span>Join Meeting</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
