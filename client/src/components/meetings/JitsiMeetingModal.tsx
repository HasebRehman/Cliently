import React, { useEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../../contexts/AuthContext.js';
import { useToast } from '../../contexts/ToastContext.js';
import { api } from '../../lib/apiClient.js';
import { Meeting } from '../../types/meeting.js';
import { Button } from '../ui/Button.js';
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  X,
  Loader2,
  PhoneOff,
  AlertCircle,
  Maximize2,
  Minimize2,
  Radio,
  LayoutGrid,
  Volume2,
} from 'lucide-react';

interface JitsiMeetingModalProps {
  meetingId: string;
  isOpen: boolean;
  onClose: () => void;
  onMeetingEnded?: () => void;
}

declare global {
  interface Window {
    JitsiMeetExternalAPI?: any;
    webkitAudioContext?: typeof AudioContext;
  }
}

export const JitsiMeetingModal: React.FC<JitsiMeetingModalProps> = ({
  meetingId,
  isOpen,
  onClose,
  onMeetingEnded,
}) => {
  const { user } = useAuth();
  const { error: toastError, success: toastSuccess } = useToast();

  const [isLoading, setIsLoading] = useState(true);
  const [meetingData, setMeetingData] = useState<Meeting | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [mediaWarning, setMediaWarning] = useState<string | null>(null);
  const [isEnding, setIsEnding] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);

  // Local media mute & layout states for top header controls
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [isTileView, setIsTileView] = useState(false);

  const jitsiContainerRef = useRef<HTMLDivElement | null>(null);
  const jitsiApiRef = useRef<any>(null);
  const initializedMeetingIdRef = useRef<string | null>(null);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const onMeetingEndedRef = useRef(onMeetingEnded);
  onMeetingEndedRef.current = onMeetingEnded;

  const userRef = useRef(user);
  userRef.current = user;

  const handleModalClose = useCallback(() => {
    if (jitsiApiRef.current) {
      try {
        jitsiApiRef.current.dispose();
      } catch (e) {
        console.warn('Error disposing Jitsi API:', e);
      }
      jitsiApiRef.current = null;
    }
    initializedMeetingIdRef.current = null;
    onCloseRef.current();
  }, []);

  // Audio test tone generator to test speaker output
  const handlePlaySpeakerTest = () => {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioContextClass();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
      osc.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.15); // E5
      osc.frequency.exponentialRampToValueAtTime(783.99, ctx.currentTime + 0.3); // G5

      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.6);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.6);
      toastSuccess('Playing speaker test sound...');
    } catch (e: any) {
      toastError('Could not play test sound: ' + (e?.message || 'Audio error'));
    }
  };

  // Fetch meeting details
  useEffect(() => {
    if (!isOpen || !meetingId) return;

    let isMounted = true;
    setIsLoading(true);
    setErrorMessage(null);
    setMediaWarning(null);

    api.get<Meeting>(`/meetings/${meetingId}`)
      .then((data) => {
        if (!isMounted) return;
        if (data.status === 'ended') {
          setErrorMessage('This meeting has already ended.');
          setIsLoading(false);
          return;
        }
        setMeetingData(data);
      })
      .catch((err) => {
        if (!isMounted) return;
        const msg = err.message || 'Failed to load meeting details.';
        setErrorMessage(msg);
        setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, meetingId]);

  // Toggle audio from top bar
  const handleToggleAudio = () => {
    if (jitsiApiRef.current) {
      try {
        jitsiApiRef.current.executeCommand('toggleAudio');
      } catch (e) {
        console.warn('Failed to toggle audio:', e);
      }
    }
  };

  // Toggle camera from top bar
  const handleToggleVideo = () => {
    if (jitsiApiRef.current) {
      try {
        jitsiApiRef.current.executeCommand('toggleCamera');
      } catch (e) {
        console.warn('Failed to toggle camera:', e);
      }
    }
  };

  // Toggle Tile View
  const handleToggleTileView = () => {
    if (jitsiApiRef.current) {
      try {
        jitsiApiRef.current.executeCommand('toggleTileView');
        setIsTileView((prev) => !prev);
      } catch (e) {
        console.warn('Failed to toggle tile view:', e);
      }
    }
  };

  // Only connect to the authenticated JaaS tenant. Public demo rooms require
  // a separate login and cannot provide the embedded production experience.
  useEffect(() => {
    if (!isOpen || !meetingData || meetingData.id !== meetingId || !jitsiContainerRef.current) return;
    const appId = (meetingData.appId || '').split('/')[0].trim();
    if (!meetingData.jwt || !appId || !meetingData.roomName) {
      setErrorMessage('Video meetings are not configured. Ask the workspace owner to configure JaaS for Cliently.');
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    const scriptSrc = `https://8x8.vc/${encodeURIComponent(appId)}/external_api.js`;
    let script = document.querySelector(`script[src="${scriptSrc}"]`) as HTMLScriptElement | null;
    const initialize = () => {
      if (cancelled || !jitsiContainerRef.current || !window.JitsiMeetExternalAPI) return;
      try {
        jitsiApiRef.current?.dispose();
        const currentUser = userRef.current;
        const rawRoom = meetingData.roomName!.startsWith(`${appId}/`) ? meetingData.roomName!.slice(appId.length + 1) : meetingData.roomName!;
        const instance = new window.JitsiMeetExternalAPI('8x8.vc', {
          roomName: `${appId}/${rawRoom}`,
          jwt: meetingData.jwt,
          parentNode: jitsiContainerRef.current,
          width: '100%', height: '100%',
          userInfo: { displayName: currentUser ? `${currentUser.firstName} ${currentUser.lastName}`.trim() : 'User', email: currentUser?.email },
          configOverwrite: { prejoinConfig: { enabled: true }, startWithAudioMuted: false, startWithVideoMuted: false, disableDeepLinking: true },
        });
        jitsiApiRef.current = instance;
        initializedMeetingIdRef.current = meetingData.id;
        const frame = instance.getIFrame?.();
        frame?.setAttribute('allow', 'camera; microphone; fullscreen; display-capture; autoplay; clipboard-write');
        instance.addEventListener('videoConferenceJoined', () => {
          instance.isAudioMuted().then(setIsAudioMuted).catch(() => {});
          instance.isVideoMuted().then(setIsVideoMuted).catch(() => {});
        });
        instance.addEventListener('audioMuteStatusChanged', ({ muted }: { muted: boolean }) => setIsAudioMuted(muted));
        instance.addEventListener('videoMuteStatusChanged', ({ muted }: { muted: boolean }) => setIsVideoMuted(muted));
        instance.addEventListener('tileViewChanged', ({ enabled }: { enabled: boolean }) => setIsTileView(enabled));
        instance.addEventListener('cameraError', () => setMediaWarning('Camera could not start. Allow camera access in your browser and close other apps using it.'));
        instance.addEventListener('micError', () => setMediaWarning('Microphone could not start. Allow microphone access in your browser and check the selected device.'));
        instance.addEventListener('errorOccurred', () => setMediaWarning('The meeting provider reported a connection error. Check your connection and the configured JaaS API key.'));
        instance.addEventListener('readyToClose', handleModalClose);
        instance.addEventListener('videoConferenceLeft', handleModalClose);
        setIsLoading(false);
      } catch {
        setErrorMessage('Unable to initialize the configured video room. Please try again.');
        setIsLoading(false);
      }
    };
    const failed = () => {
      if (cancelled) return;
      script?.remove();
      setErrorMessage('Unable to load the configured meeting provider. Check your network and try again.');
      setIsLoading(false);
    };
    if (script?.dataset.jaasLoaded === 'true' && window.JitsiMeetExternalAPI) initialize();
    else {
      if (!script) {
        script = document.createElement('script'); script.src = scriptSrc; script.async = true;
        document.body.appendChild(script);
      }
      script.addEventListener('load', initialize);
      script.addEventListener('load', () => { if (script) script.dataset.jaasLoaded = 'true'; }, { once: true });
      script.addEventListener('error', failed);
    }
    return () => {
      cancelled = true;
      script?.removeEventListener('load', initialize);
      script?.removeEventListener('error', failed);
      jitsiApiRef.current?.dispose();
      jitsiApiRef.current = null;
      initializedMeetingIdRef.current = null;
    };
  }, [isOpen, meetingId, meetingData, handleModalClose]);

  // Lock body scroll when open
  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  // Notify Jitsi on fullscreen change to recompute video grid
  useEffect(() => {
    if (jitsiApiRef.current) {
      setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
      }, 100);
    }
  }, [isFullScreen]);

  // End meeting handler (for Host)
  const handleEndMeeting = async () => {
    if (!meetingData) return;
    setIsEnding(true);
    try {
      await api.post(`/meetings/${meetingData.id}/end`);
      toastSuccess('Meeting ended successfully');
      if (onMeetingEndedRef.current) {
        onMeetingEndedRef.current();
      }
      handleModalClose();
    } catch (err: any) {
      toastError(err.message || 'Failed to end meeting');
    } finally {
      setIsEnding(false);
    }
  };

  if (!isOpen) return null;

  const isHost = meetingData?.createdById === user?.id;

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-meeting-title"
      className={
        isFullScreen
          ? 'fixed inset-0 z-[99999] w-screen h-screen m-0 p-0 bg-slate-950 flex flex-col overflow-hidden animate-in fade-in duration-150'
          : 'fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 md:p-8 bg-black/80 backdrop-blur-sm overflow-hidden animate-in fade-in duration-200'
      }
    >
      <div
        className={`flex min-h-0 flex-col overflow-hidden ${
          isFullScreen
            ? 'w-full h-full rounded-none border-none shadow-none m-0 p-0 bg-[#070F2B]'
            : 'relative w-full max-w-[1440px] h-[92dvh] max-h-[1000px] bg-[#070F2B] border border-[#535C91]/40 rounded-3xl shadow-2xl shadow-black/50'
        }`}
      >
        {/* Modal Top Header */}
        <div className="flex items-center justify-between gap-4 px-4 py-4 sm:px-6 sm:py-5 bg-gradient-to-r from-[#070F2B] to-[#1B1A55] text-white border-b border-white/10 select-none shrink-0">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <div className="w-11 h-11 sm:w-12 sm:h-12 shrink-0 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-blue-400">
              <Video className="w-5 h-5 text-[#9290C3]" />
            </div>
            <div className="min-w-0">
              <div className="flex min-w-0 items-center gap-2.5">
                <h3 id="live-meeting-title" className="min-w-0 truncate text-base sm:text-xl font-bold text-white tracking-tight font-heading">
                  {meetingData?.title || 'Meeting'}
                </h3>
                {meetingData?.status === 'live' && (
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-300">
                    <Radio className="h-3 w-3" /> Live
                  </span>
                )}
              </div>
              <p className="mt-1 truncate text-xs sm:text-sm text-indigo-200/70">
                {meetingData?.projectName || 'Cliently video meeting'}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setIsFullScreen((prev) => !prev)}
              className="p-2.5 text-indigo-100/80 hover:text-white bg-white/5 border border-white/10 hover:bg-white/10 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 cursor-pointer"
              title={isFullScreen ? 'Exit Full Screen' : 'Full Screen'}
            >
              {isFullScreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleModalClose}
              className="p-2.5 text-indigo-100/80 hover:text-white bg-white/5 border border-white/10 hover:bg-white/10 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 cursor-pointer"
              title="Close / Leave Meeting"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Media Warning Banner if hardware error occurs */}
        {mediaWarning && (
          <div className="px-4 py-2 bg-amber-500/20 border-b border-amber-500/30 text-amber-200 text-xs flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{mediaWarning}</span>
            </div>
            <button
              type="button"
              onClick={() => setMediaWarning(null)}
              className="text-amber-400 hover:text-white text-xs ml-3 font-semibold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Video Frame Body */}
        <div className="flex-1 min-h-0 relative w-full bg-[#080D20] flex flex-col overflow-hidden p-2 sm:p-4">
          {isLoading && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-slate-950/90 text-slate-300 gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
              <p className="text-xs font-medium tracking-wide">Connecting to encrypted video room...</p>
            </div>
          )}

          {errorMessage && (
            <div className="p-6 max-w-md mx-auto my-auto text-center flex flex-col items-center gap-3">
              <div className="p-3 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20">
                <AlertCircle className="w-8 h-8" />
              </div>
              <h4 className="text-base font-bold text-white">Cannot Join Meeting</h4>
              <p className="text-xs text-slate-400 leading-relaxed">{errorMessage}</p>
              <Button variant="secondary" size="sm" onClick={handleModalClose} className="mt-2">
                Close Window
              </Button>
            </div>
          )}

          <div
            ref={jitsiContainerRef}
            className="w-full min-h-0 flex-1 relative overflow-hidden rounded-xl border border-white/10 bg-black [&>iframe]:block [&>iframe]:rounded-xl"
          />
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#0D1533] px-4 py-3 sm:px-6 sm:py-4">
          <div className="hidden lg:block">
            <p className="text-sm font-semibold text-white">Meeting controls</p>
            <p className="mt-0.5 text-xs text-[#9290C3]">Your microphone, camera, and viewing preferences</p>
          </div>
          <div className="flex w-full flex-wrap items-center justify-between gap-3 lg:w-auto lg:justify-end">
            {/* Direct Audio / Video Hardware Controls */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Mic Toggle + Live Audio Level Visualizer */}
              <button
                type="button"
                onClick={handleToggleAudio} disabled={isLoading || !!errorMessage}
                className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 cursor-pointer ${
                  isAudioMuted
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 hover:bg-rose-500/30'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                }`}
                aria-pressed={!isAudioMuted}
                title={isAudioMuted ? 'Click to Unmute Microphone' : 'Click to Mute Microphone'}
              >
                {isAudioMuted ? (
                  <MicOff className="w-3.5 h-3.5 text-rose-400" />
                ) : (
                  <Mic className="w-3.5 h-3.5 text-emerald-400" />
                )}
                <span>{isAudioMuted ? 'Muted' : 'Mic On'}</span>

              </button>

              {/* Camera Toggle */}
              <button
                type="button"
                onClick={handleToggleVideo} disabled={isLoading || !!errorMessage}
                className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 cursor-pointer ${
                  isVideoMuted
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 hover:bg-rose-500/30'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                }`}
                aria-pressed={!isVideoMuted}
                title={isVideoMuted ? 'Click to Start Camera' : 'Click to Stop Camera'}
              >
                {isVideoMuted ? (
                  <VideoOff className="w-3.5 h-3.5 text-rose-400" />
                ) : (
                  <Video className="w-3.5 h-3.5 text-emerald-400" />
                )}
                <span>{isVideoMuted ? 'Camera Off' : 'Camera On'}</span>
              </button>

              {/* Speaker Output Test Tone */}
              <button
                type="button"
                onClick={handlePlaySpeakerTest}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700 hover:text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 cursor-pointer"
                title="Test Speakers: Plays a gentle 3-tone chime"
              >
                <Volume2 className="w-3.5 h-3.5 text-blue-400" />
                <span className="hidden md:inline">Test Sound</span>
              </button>

              {/* Layout Switcher */}
              <button
                type="button"
                onClick={handleToggleTileView}
                disabled={isLoading || !!errorMessage}
                aria-pressed={isTileView}
                className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 cursor-pointer ${
                  isTileView
                    ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 hover:bg-indigo-500/30'
                    : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
                }`}
                title={isTileView ? 'Tile Grid Active' : 'Switch to Tile Grid View'}
              >
                <LayoutGrid className="w-3.5 h-3.5 text-indigo-400" />
                <span className="hidden lg:inline">{isTileView ? 'Grid' : 'Speaker'}</span>
              </button>
            </div>

            {isHost && meetingData?.status === 'live' && (
              <Button
                variant="danger"
                size="sm"
                onClick={handleEndMeeting}
                isLoading={isEnding}
                className="min-h-[38px] rounded-xl px-4"
                leftIcon={<PhoneOff className="w-3.5 h-3.5" />}
              >
                End for Everyone
              </Button>
            )}

          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
