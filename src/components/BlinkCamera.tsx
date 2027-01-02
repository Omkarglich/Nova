import { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, RefreshCw, Square, SwitchCamera, Video } from 'lucide-react';
import { cn } from '../lib/utils';

const MAX_VIDEO_MS = 30_000;
const VIDEO_MIME_CANDIDATES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4',
];

type CameraStatus = 'starting' | 'ready' | 'error';

interface BlinkCameraProps {
  disabled?: boolean;
  onCapture: (file: File) => void | Promise<void>;
  onNotice?: (message: string) => void;
}

function stopTracks(stream: MediaStream | null | undefined) {
  stream?.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // Track already ended.
    }
  });
}

function cameraErrorMessage(error: unknown) {
  const name = error instanceof DOMException ? error.name : '';
  if (/NotAllowedError|SecurityError/i.test(name)) {
    return 'Camera access is off. Allow it in your browser or upload below.';
  }
  if (/NotFoundError|DevicesNotFoundError/i.test(name)) {
    return 'No camera found. Upload a photo or video below.';
  }
  if (/NotReadableError|TrackStartError/i.test(name)) {
    return 'Camera is busy in another app. Close it and try again.';
  }
  if (/OverconstrainedError/i.test(name)) {
    return 'Camera cannot open in this mode. Try again or upload below.';
  }
  return 'Camera is not available right now. Try again or upload below.';
}

function pickVideoMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  if (typeof MediaRecorder.isTypeSupported !== 'function') return '';
  return VIDEO_MIME_CANDIDATES.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
}

function extensionForMime(mime: string) {
  if (/mp4/i.test(mime)) return 'mp4';
  if (/quicktime/i.test(mime)) return 'mov';
  return 'webm';
}

function formatDuration(ms: number) {
  const seconds = Math.min(MAX_VIDEO_MS, Math.max(0, Math.floor(ms / 1000)));
  return `0:${String(seconds).padStart(2, '0')}`;
}

export function BlinkCamera({ disabled = false, onCapture, onNotice }: BlinkCameraProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const discardRecordingRef = useRef(false);
  const stoppingRef = useRef(false);

  const [status, setStatus] = useState<CameraStatus>('starting');
  const [error, setError] = useState('');
  const [videoLive, setVideoLive] = useState(false);
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [mode, setMode] = useState<'photo' | 'video'>('photo');
  const [retryKey, setRetryKey] = useState(0);
  const [recording, setRecording] = useState(false);
  const [startingRecord, setStartingRecord] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [flash, setFlash] = useState(false);

  const videoSupported = typeof MediaRecorder !== 'undefined';

  const clearRecorderTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const clearFlashTimer = () => {
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
  };

  const releaseMic = (stream: MediaStream | null | undefined) => {
    if (!stream) return;
    stream.getAudioTracks().forEach((track) => {
      try {
        stream.removeTrack(track);
        track.stop();
      } catch {
        // Track already ended.
      }
    });
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearRecorderTimer();
      clearFlashTimer();
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        discardRecordingRef.current = true;
        try {
          recorder.stop();
        } catch {
          // Recorder already stopped.
        }
      }
      const element = videoRef.current;
      if (element) element.srcObject = null;
      stopTracks(streamRef.current);
      streamRef.current = null;
      // eslint-disable-next-line react-hooks/exhaustive-deps
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setStatus('starting');
    setVideoLive(false);
    setError('');

    const startCamera = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        if (!cancelled && mountedRef.current) {
          setError('Live camera works on HTTPS or localhost. Upload below instead.');
          setStatus('error');
        }
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1280 },
            height: { ideal: 1280 },
          },
          audio: false,
        });
        if (cancelled || !mountedRef.current) {
          stopTracks(stream);
          return;
        }
        streamRef.current = stream;
        const element = videoRef.current;
        if (element) {
          element.srcObject = stream;
          try {
            await element.play();
          } catch {
            // Autoplay can be blocked briefly; loaded data still fires.
          }
        }
        if (cancelled || !mountedRef.current) return;
        setStatus('ready');
      } catch (cameraError) {
        if (cancelled || !mountedRef.current) return;
        setError(cameraErrorMessage(cameraError));
        setStatus('error');
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      clearRecorderTimer();
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        discardRecordingRef.current = true;
        try {
          recorder.stop();
        } catch {
          // Recorder already stopped.
        }
      }
      recorderRef.current = null;
      releaseMic(streamRef.current);
      stopTracks(streamRef.current);
      streamRef.current = null;
      const element = videoRef.current;
      if (element) element.srcObject = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facing, retryKey]);

  const capturePhoto = async () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      onNotice?.('Camera is still starting. Try again in a moment.');
      return;
    }
    setCapturing(true);
    setFlash(true);
    clearFlashTimer();
    flashTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) setFlash(false);
    }, 160);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('no-context');
      if (facing === 'user') {
        context.translate(canvas.width, 0);
        context.scale(-1, 1);
      }
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
      if (!blob) throw new Error('encode');
      const file = new File([blob], `blink-camera-${Date.now()}.jpg`, { type: 'image/jpeg' });
      await onCapture(file);
    } catch {
      onNotice?.('Could not take the photo. Please try again.');
    } finally {
      if (mountedRef.current) setCapturing(false);
    }
  };

  const stopRecording = () => {
    if (stoppingRef.current) return;
    clearRecorderTimer();
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      if (mountedRef.current) setRecording(false);
      return;
    }
    stoppingRef.current = true;
    try {
      recorder.stop();
    } catch {
      stoppingRef.current = false;
      if (mountedRef.current) setRecording(false);
    }
  };

  const startRecording = async () => {
    if (!videoSupported || recording || startingRecord || disabled || capturing) return;
    const stream = streamRef.current;
    if (!stream || stream.getVideoTracks().length === 0) {
      onNotice?.('Camera is not ready yet.');
      return;
    }
    setStartingRecord(true);
    try {
      if (stream.getAudioTracks().length === 0) {
        try {
          const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          if (!mountedRef.current || streamRef.current !== stream) {
            stopTracks(audioStream);
            if (mountedRef.current) setStartingRecord(false);
            return;
          }
          audioStream.getAudioTracks().forEach((track) => stream.addTrack(track));
        } catch {
          // Record video without sound if the microphone is unavailable.
        }
      }
      if (!mountedRef.current || streamRef.current !== stream) {
        if (mountedRef.current) setStartingRecord(false);
        return;
      }

      const mime = pickVideoMime();
      const options: MediaRecorderOptions = { videoBitsPerSecond: 2_500_000 };
      if (stream.getAudioTracks().length > 0) options.audioBitsPerSecond = 128_000;
      if (mime) options.mimeType = mime;
      const recorder = new MediaRecorder(stream, options);
      const chosenMime = mime || recorder.mimeType || 'video/webm';
      chunksRef.current = [];
      discardRecordingRef.current = false;
      stoppingRef.current = false;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        clearRecorderTimer();
        releaseMic(stream);
        recorderRef.current = null;
        stoppingRef.current = false;
        if (mountedRef.current) {
          setRecording(false);
          setStartingRecord(false);
          setElapsed(0);
          onNotice?.('Recording failed. Please try again.');
        }
      };
      recorder.onstop = async () => {
        clearRecorderTimer();
        releaseMic(stream);
        const chunks = chunksRef.current;
        chunksRef.current = [];
        recorderRef.current = null;
        stoppingRef.current = false;
        const discard = discardRecordingRef.current || !mountedRef.current;
        discardRecordingRef.current = false;
        if (mountedRef.current) {
          setRecording(false);
          setStartingRecord(false);
          setElapsed(0);
        }
        if (discard) return;
        if (chunks.length === 0) {
          onNotice?.('Recording was too short. Try again.');
          return;
        }
        // Strip codec parameters: blob URLs, data URLs and the upload bucket expect plain container types.
        const containerMime = chosenMime.split(';')[0].trim() || 'video/webm';
        const blob = new Blob(chunks, { type: containerMime });
        if (blob.size === 0) {
          onNotice?.('Recording was too short. Try again.');
          return;
        }
        const file = new File([blob], `blink-camera-${Date.now()}.${extensionForMime(containerMime)}`, {
          type: containerMime,
        });
        try {
          await onCapture(file);
        } catch {
          if (mountedRef.current) onNotice?.('Could not use the recording. Please try again.');
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setStartingRecord(false);
      setRecording(true);
      setElapsed(0);

      const startedAt = Date.now();
      clearRecorderTimer();
      timerRef.current = window.setInterval(() => {
        const current = Date.now() - startedAt;
        if (mountedRef.current) setElapsed(current);
        if (current >= MAX_VIDEO_MS) stopRecording();
      }, 200);
    } catch {
      if (mountedRef.current) {
        setStartingRecord(false);
        setRecording(false);
      }
      onNotice?.('Could not start recording. Please try again.');
    }
  };

  const flipCamera = () => {
    if (disabled || recording || startingRecord || capturing || status === 'starting') return;
    setFacing((previous) => (previous === 'user' ? 'environment' : 'user'));
  };

  const switchMode = (next: 'photo' | 'video') => {
    if (disabled || recording || startingRecord || capturing) return;
    if (next === 'video' && !videoSupported) {
      onNotice?.('Video recording is not supported in this browser.');
      return;
    }
    setMode(next);
  };

  const cameraReady = status === 'ready' && videoLive;
  const busyRecordingSetup = recording || startingRecord;
  const shutterDisabled =
    startingRecord ||
    capturing ||
    (!recording && (!cameraReady || disabled || (mode === 'video' && !videoSupported)));
  const progress = Math.min(100, (elapsed / MAX_VIDEO_MS) * 100);

  return (
    <div className="relative size-full overflow-hidden bg-black" data-testid="blink-camera">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        onLoadedData={() => {
          if (mountedRef.current) setVideoLive(true);
        }}
        className={cn(
          'size-full object-cover transition-opacity duration-200',
          status === 'ready' ? 'opacity-100' : 'opacity-0',
          facing === 'user' && '-scale-x-100',
        )}
      />

      {status === 'starting' ? (
        <div className="absolute inset-0 z-10 grid place-items-center bg-gradient-to-br from-violet-500/20 via-surface to-black/60">
          <span className="flex items-center gap-2 rounded-full bg-black/55 px-3.5 py-2 text-[11.5px] font-bold text-white backdrop-blur">
            <Loader2 className="size-4 animate-spin" /> Starting camera...
          </span>
        </div>
      ) : null}

      {status === 'error' ? (
        <div className="absolute inset-0 z-10 grid place-items-center bg-gradient-to-br from-violet-500/20 via-fuchsia-500/10 to-amber-400/10 p-5 text-center">
          <div>
            <span className="mx-auto grid size-11 place-items-center rounded-2xl bg-white/10 text-violet-200">
              <Camera className="size-5" />
            </span>
            <p className="mt-2.5 font-display text-sm font-bold text-cream">Camera unavailable</p>
            <p className="mx-auto mt-1 max-w-[260px] text-[11px] leading-relaxed text-muted">{error}</p>
            <button
              type="button"
              onClick={() => setRetryKey((key) => key + 1)}
              className="tap mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-bold text-cream hover:bg-white/15"
            >
              <RefreshCw className="size-3.5" /> Try again
            </button>
          </div>
        </div>
      ) : null}

      {recording ? (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-1 bg-white/20">
          <div className="h-full bg-rose-400 transition-[width] duration-200" style={{ width: `${progress}%` }} />
        </div>
      ) : null}

      {recording ? (
        <div className="absolute left-3 top-3 z-20 flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur">
          <span className="size-2 animate-pulse rounded-full bg-rose-400" />
          {formatDuration(elapsed)} / 0:30
        </div>
      ) : status === 'ready' ? (
        <div className="absolute left-3 top-3 z-20 flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white/85 backdrop-blur">
          <span className="size-1.5 rounded-full bg-emerald-400" /> Live
        </div>
      ) : null}

      {status === 'ready' ? (
        <button
          type="button"
          onClick={flipCamera}
          disabled={disabled || busyRecordingSetup || capturing}
          aria-label="Switch camera"
          title="Switch camera"
          className="tap absolute right-3 top-3 z-20 grid size-9 place-items-center rounded-full border border-white/15 bg-black/45 text-white backdrop-blur transition hover:bg-black/65 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <SwitchCamera className="size-4" />
        </button>
      ) : null}

      {flash ? <div className="pointer-events-none absolute inset-0 z-[35] bg-white/90" /> : null}

      {status === 'ready' ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2.5 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-3 pb-3 pt-10">
          <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/15 bg-black/50 p-1 text-[11px] font-bold text-white backdrop-blur">
            <button
              type="button"
              onClick={() => switchMode('photo')}
              aria-pressed={mode === 'photo'}
              disabled={disabled || busyRecordingSetup || capturing}
              className={cn(
                'tap inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition disabled:opacity-50',
                mode === 'photo' ? 'bg-white text-[#141421]' : 'text-white/75 hover:text-white',
              )}
            >
              <Camera className="size-3.5" /> Photo
            </button>
            <button
              type="button"
              onClick={() => switchMode('video')}
              aria-pressed={mode === 'video'}
              disabled={disabled || busyRecordingSetup || capturing || !videoSupported}
              className={cn(
                'tap inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition disabled:opacity-40',
                mode === 'video' ? 'bg-rose-500 text-white' : 'text-white/75 hover:text-white',
              )}
            >
              <Video className="size-3.5" /> Video
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              if (mode === 'photo') void capturePhoto();
              else if (recording) stopRecording();
              else void startRecording();
            }}
            disabled={shutterDisabled}
            aria-label={
              mode === 'photo'
                ? 'Take photo'
                : recording
                  ? 'Stop recording'
                  : 'Start recording video'
            }
            title={
              mode === 'photo'
                ? 'Take photo'
                : recording
                  ? 'Stop recording'
                  : 'Start recording video (up to 30s)'
            }
            className={cn(
              'tap pointer-events-auto grid size-14 place-items-center rounded-full border-4 border-white/90 shadow-[0_10px_30px_-8px_rgba(0,0,0,0.9)] transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-45',
              mode === 'photo'
                ? 'bg-white text-[#141421] hover:bg-white/90'
                : recording
                  ? 'bg-rose-500 text-white'
                  : 'bg-rose-500 text-white hover:bg-rose-400',
            )}
          >
            {startingRecord || capturing ? (
              <Loader2 className="size-5 animate-spin" />
            ) : mode === 'photo' ? (
              <Camera className="size-5" strokeWidth={2.4} />
            ) : recording ? (
              <Square className="size-4.5 fill-current" />
            ) : (
              <Video className="size-5" strokeWidth={2.4} />
            )}
          </button>
        </div>
      ) : null}
    </div>
  );
}
