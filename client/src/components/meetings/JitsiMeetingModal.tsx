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
  const [micLevel, setMicLevel] = useState<number>(0);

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

  // Real-time microphone audio level monitor for immediate visual proof of working voice
  useEffect(() => {
    if (!isOpen) {
      setMicLevel(0);
      return;
    }

    let audioCtx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let micStream: MediaStream | null = null;
    let animId: number | null = null;

    const startMicMonitor = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) return;
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContextClass();
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        const source = audioCtx.createMediaStreamSource(micStream);
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);

        const updateLevel = () => {
          if (!analyser) return;
          analyser.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) {
            sum += dataArray[i];
          }
          const avg = sum / dataArray.length;
          setMicLevel(Math.min(100, Math.round((avg / 128) * 100)));
          animId = requestAnimationFrame(updateLevel);
        };

        updateLevel();
      } catch (err) {
        console.warn('Mic volume monitor error:', err);
      }
    };

    startMicMonitor();

    return () => {
      if (animId) cancelAnimationFrame(animId);
      if (micStream) micStream.getTracks().forEach((t) => t.stop());
      if (audioCtx) {
        try {
          audioCtx.close();
        } catch {}
      }
    };
  }, [isOpen]);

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
        const targetUrl = data.meetLink || 'https://meet.google.com/new';
        window.open(targetUrl, '_blank', 'noopener,noreferrer');
        handleModalClose();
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

  // Load Jitsi / JaaS script and initialize instance
  useEffect(() => {
    if (!isOpen || !meetingData || !meetingData.roomName || !jitsiContainerRef.current) return;

    if (initializedMeetingIdRef.current === meetingData.id && jitsiApiRef.current) {
      return;
    }

    initializedMeetingIdRef.current = meetingData.id;

    const hasValidJaas = Boolean(
      meetingData.jwt &&
      meetingData.appId &&
      meetingData.appId !== 'vpaas-magic-cookie-cliently' &&
      !meetingData.appId.includes('placeholder')
    );

    const rawAppId = meetingData.appId || '';
    const cleanAppId = hasValidJaas
      ? (rawAppId.includes('/') ? rawAppId.split('/')[0].trim() : rawAppId.trim())
      : '';

    const domain = hasValidJaas ? '8x8.vc' : 'meet.jit.si';
    const scriptSrc = hasValidJaas
      ? `https://8x8.vc/${cleanAppId}/external_api.js`
      : 'https://meet.jit.si/external_api.js';

    let scriptElement = document.querySelector(`script[src="${scriptSrc}"]`) as HTMLScriptElement | null;

    const initJitsi = () => {
      if (!window.JitsiMeetExternalAPI || !jitsiContainerRef.current) {
        setIsLoading(false);
        return;
      }

      if (jitsiApiRef.current) {
        try {
          jitsiApiRef.current.dispose();
        } catch {}
        jitsiApiRef.current = null;
      }

      const container = jitsiContainerRef.current;
      container.innerHTML = '';

      // Intercept iframe insertion to enforce camera/mic/screen-share permissions
      const originalAppendChild = container.appendChild.bind(container);
      container.appendChild = function <T extends Node>(child: T): T {
        if (child instanceof HTMLIFrameElement) {
          const perms =
            'camera; microphone; fullscreen; display-capture; autoplay; clipboard-write; screen-wake-lock; hid';
          child.setAttribute('allow', perms);
          child.allow = perms;
        }
        return originalAppendChild(child);
      };

      if (
        window.JitsiMeetExternalAPI?.prototype?._createIFrame &&
        !(window.JitsiMeetExternalAPI as any).__cliently_patched
      ) {
        const origCreate = window.JitsiMeetExternalAPI.prototype._createIFrame;
        window.JitsiMeetExternalAPI.prototype._createIFrame = function (e: any, t: any, r: any) {
          origCreate.call(this, e, t, r);
          if (this._frame) {
            const perms =
              'camera; microphone; fullscreen; display-capture; autoplay; clipboard-write; screen-wake-lock; hid';
            this._frame.setAttribute('allow', perms);
            this._frame.allow = perms;
          }
        };
        (window.JitsiMeetExternalAPI as any).__cliently_patched = true;
      }

      const observer = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
          mutation.addedNodes.forEach((node) => {
            if (node instanceof HTMLIFrameElement) {
              const perms =
                'camera; microphone; fullscreen; display-capture; autoplay; clipboard-write; screen-wake-lock; hid';
              node.setAttribute('allow', perms);
              node.allow = perms;
            }
          });
        });
      });
      observer.observe(container, { childList: true, subtree: true });

      const rawRoom = meetingData.roomName!.replace(new RegExp(`^${cleanAppId}/?`), '');
      const formattedRoomName = hasValidJaas && cleanAppId ? `${cleanAppId}/${rawRoom}` : rawRoom;
      const currentUser = userRef.current;
      const displayName = currentUser ? `${currentUser.firstName} ${currentUser.lastName}`.trim() : 'User';

      try {
        const options: any = {
          roomName: formattedRoomName,
          parentNode: container,
          jwt: hasValidJaas ? (meetingData.jwt || undefined) : undefined,
          userInfo: {
            displayName,
            email: currentUser?.email,
          },
          configOverwrite: {
            prejoinPageEnabled: false,
            prejoinConfig: {
              enabled: false,
            },
            startWithAudioMuted: false,
            startWithVideoMuted: false,
            startAudioOnly: false,
            toolbarConfig: {
              alwaysVisible: true,
              autoHideWhileChatIsOpen: false,
            },
            disableDeepLinking: true,
            enableLobby: false,
            enableClosePage: false,
            requireDisplayName: false,
            p2p: {
              enabled: true,
            },
            disableAudioLevels: false,
            enableNoAudioDetection: true,
            enableNoisyMicDetection: true,
          },
          interfaceConfigOverwrite: {
            SHOW_JITSI_WATERMARK: false,
            SHOW_WATERMARK_FOR_GUESTS: false,
            SHOW_BRAND_WATERMARK: false,
            TOOLBAR_ALWAYS_VISIBLE: true,
            HIDE_INVITE_MORE_HEADER: true,
            TOOLBAR_BUTTONS: [
              'microphone',
              'camera',
              'closedcaptions',
              'desktop',
              'fullscreen',
              'fodeviceselection',
              'hangup',
              'profile',
              'chat',
              'recording',
              'livestreaming',
              'etherpad',
              'sharedvideo',
              'settings',
              'raisehand',
              'videoquality',
              'filmstrip',
              'tileview',
              'select-background',
              'help',
              'mute-everyone',
              'security',
            ],
          },
          width: '100%',
          height: '100%',
        };

        const apiInstance = new window.JitsiMeetExternalAPI(domain, options);
        jitsiApiRef.current = apiInstance;

        const grantPermissions = () => {
          const iframe = container.querySelector('iframe');
          if (iframe) {
            const perms =
              'camera; microphone; fullscreen; display-capture; autoplay; clipboard-write; screen-wake-lock; hid';
            iframe.setAttribute('allow', perms);
            iframe.allow = perms;
          }
        };
        setTimeout(grantPermissions, 50);
        setTimeout(grantPermissions, 300);

        // Track mute states & perform auto-unmute
        const checkAndUnmute = () => {
          if (!apiInstance) return;

          apiInstance
            .isAudioMuted()
            .then((muted: boolean) => {
              setIsAudioMuted(muted);
              if (muted) {
                apiInstance.executeCommand('toggleAudio');
              }
            })
            .catch(() => {});

          apiInstance
            .isVideoMuted()
            .then((muted: boolean) => {
              setIsVideoMuted(muted);
              if (muted) {
                apiInstance.executeCommand('toggleCamera');
              }
            })
            .catch(() => {});
        };

        apiInstance.addEventListener('videoConferenceJoined', () => {
          setIsLoading(false);
          setTimeout(checkAndUnmute, 500);
          setTimeout(checkAndUnmute, 1500);
          setTimeout(checkAndUnmute, 3000);
        });

        apiInstance.addEventListener('tileViewChanged', ({ enabled }: { enabled: boolean }) => {
          setIsTileView(enabled);
        });

        apiInstance.addEventListener('audioMuteStatusChanged', ({ muted }: { muted: boolean }) => {
          setIsAudioMuted(muted);
        });

        apiInstance.addEventListener('videoMuteStatusChanged', ({ muted }: { muted: boolean }) => {
          setIsVideoMuted(muted);
        });

        apiInstance.addEventListener('cameraError', (err: any) => {
          console.warn('Jitsi camera error:', err);
          setMediaWarning('Camera error: Physical webcam may be in use by another app or shutter closed.');
        });

        apiInstance.addEventListener('micError', (err: any) => {
          console.warn('Jitsi microphone error:', err);
          setMediaWarning('Microphone error: Microphone hardware in use or blocked.');
        });

        // Auto close when participant hangs up or leaves
        apiInstance.addEventListener('videoConferenceLeft', () => {
          handleModalClose();
        });

        apiInstance.addEventListener('readyToClose', () => {
          handleModalClose();
        });

        setIsLoading(false);
      } catch (err: any) {
        console.error('Error initializing Jitsi meeting:', err);
        setErrorMessage('Failed to initialize video conference frame.');
        setIsLoading(false);
      }
    };

    if (!window.JitsiMeetExternalAPI) {
      if (!scriptElement) {
        scriptElement = document.createElement('script');
        scriptElement.src = scriptSrc;
        scriptElement.async = true;
        scriptElement.onload = () => {
          initJitsi();
        };
        scriptElement.onerror = () => {
          const fallbackScript = document.createElement('script');
          fallbackScript.src = 'https://meet.jit.si/external_api.js';
          fallbackScript.async = true;
          fallbackScript.onload = () => initJitsi();
          fallbackScript.onerror = () => {
            setErrorMessage('Unable to load video conference script from Jitsi. Check network connection.');
            setIsLoading(false);
          };
          document.body.appendChild(fallbackScript);
        };
        document.body.appendChild(scriptElement);
      } else {
        scriptElement.addEventListener('load', initJitsi);
      }
    } else {
      initJitsi();
    }
  }, [isOpen, meetingData?.id, meetingData?.roomName, meetingData?.jwt, handleModalClose]);

  // Clean up Jitsi instance upon unmount
  useEffect(() => {
    return () => {
      if (jitsiApiRef.current) {
        try {
          jitsiApiRef.current.dispose();
        } catch {}
        jitsiApiRef.current = null;
      }
      initializedMeetingIdRef.current = null;
    };
  }, []);

  // Lock body scroll when open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.body.style.overflow = 'unset';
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
      className={
        isFullScreen
          ? 'fixed inset-0 z-[99999] w-screen h-screen m-0 p-0 bg-slate-950 flex flex-col overflow-hidden animate-in fade-in duration-150'
          : 'fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 md:p-8 bg-black/80 backdrop-blur-sm overflow-hidden animate-in fade-in duration-200'
      }
    >
      <div
        className={`flex flex-col overflow-hidden transition-all duration-200 ${
          isFullScreen
            ? 'w-full h-full rounded-none border-none shadow-none m-0 p-0 bg-[#070F2B]'
            : 'relative w-full max-w-6xl h-[88vh] bg-[#070F2B] border border-[#1B1A55] rounded-2xl shadow-2xl my-auto'
        }`}
      >
        {/* Modal Top Header */}
        <div className="flex items-center justify-between px-5 py-3 bg-[#070F2B] text-white border-b border-[#1B1A55] select-none shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#1B1A55] border border-[#535C91]/50 flex items-center justify-center text-blue-400">
              <Video className="w-5 h-5 text-[#9290C3]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold text-white tracking-tight truncate max-w-xs sm:max-w-md font-heading">
                  {meetingData?.title || 'Meeting'}
                </h3>
                {meetingData?.status === 'live' && (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    <Radio className="w-3 h-3 animate-pulse text-emerald-400" />
                    Live
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#9290C3]">
                {meetingData?.projectName ? `Project: ${meetingData.projectName}` : 'Secured Video Conference'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Direct Audio / Video Hardware Controls */}
            <div className="flex items-center gap-1.5 bg-[#1B1A55]/80 p-1 rounded-xl border border-[#535C91]/30">
              {/* Mic Toggle + Live Audio Level Visualizer */}
              <button
                type="button"
                onClick={handleToggleAudio}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  isAudioMuted
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 hover:bg-rose-500/30'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                }`}
                title={isAudioMuted ? 'Click to Unmute Microphone' : 'Click to Mute Microphone'}
              >
                {isAudioMuted ? (
                  <MicOff className="w-3.5 h-3.5 text-rose-400" />
                ) : (
                  <Mic className="w-3.5 h-3.5 text-emerald-400" />
                )}
                <span className="hidden sm:inline">{isAudioMuted ? 'Muted' : 'Mic On'}</span>

                {/* Animated Audio Frequency Equalizer Bars */}
                {!isAudioMuted && (
                  <div className="flex items-end gap-0.5 h-3 px-0.5" title="Live Microphone Volume">
                    <span
                      className={`w-0.5 rounded-full transition-all duration-75 ${
                        micLevel > 5 ? 'h-3 bg-emerald-400' : 'h-1 bg-slate-500'
                      }`}
                    />
                    <span
                      className={`w-0.5 rounded-full transition-all duration-75 ${
                        micLevel > 25 ? 'h-3 bg-emerald-400' : 'h-1.5 bg-slate-500'
                      }`}
                    />
                    <span
                      className={`w-0.5 rounded-full transition-all duration-75 ${
                        micLevel > 50 ? 'h-3 bg-emerald-400' : 'h-1 bg-slate-500'
                      }`}
                    />
                  </div>
                )}
              </button>

              {/* Camera Toggle */}
              <button
                type="button"
                onClick={handleToggleVideo}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  isVideoMuted
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 hover:bg-rose-500/30'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                }`}
                title={isVideoMuted ? 'Click to Start Camera' : 'Click to Stop Camera'}
              >
                {isVideoMuted ? (
                  <VideoOff className="w-3.5 h-3.5 text-rose-400" />
                ) : (
                  <Video className="w-3.5 h-3.5 text-emerald-400" />
                )}
                <span className="hidden sm:inline">{isVideoMuted ? 'Camera Off' : 'Camera On'}</span>
              </button>

              {/* Speaker Output Test Tone */}
              <button
                type="button"
                onClick={handlePlaySpeakerTest}
                className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700 hover:text-white transition-all cursor-pointer"
                title="Test Speakers: Plays a gentle 3-tone chime"
              >
                <Volume2 className="w-3.5 h-3.5 text-blue-400" />
                <span className="hidden md:inline">Test Sound</span>
              </button>

              {/* Layout Switcher */}
              <button
                type="button"
                onClick={handleToggleTileView}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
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
                leftIcon={<PhoneOff className="w-3.5 h-3.5" />}
              >
                End for Everyone
              </Button>
            )}

            <button
              type="button"
              onClick={() => setIsFullScreen((prev) => !prev)}
              className="p-2 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
              title={isFullScreen ? 'Exit Full Screen' : 'Full Screen'}
            >
              {isFullScreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleModalClose}
              className="p-2 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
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
        <div className="flex-1 relative w-full h-full bg-black flex flex-col overflow-hidden">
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
            className="w-full h-full flex-1 relative"
            style={{ minHeight: '400px' }}
          />
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
