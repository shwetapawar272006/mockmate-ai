import React from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
} from "lucide-react";
import { apiFetch, connectInterviewSocket } from "../lib/api";
import type { InterviewDetail, InterviewSummary, InterviewTurn } from "../types";
import type { AppRoute } from "../components/Shell";

interface InterviewRoomProps {
  interviewId: string | null;
  voiceFocused?: boolean;
  onNavigate: (route: AppRoute, param?: string) => void;
  onSelectInterview: (id: string) => void;
}

const FILLER_REGEX = /\b(um|uh|actually|basically|literally|you know|sort of|kind of)\b/gi;

function analyzeSpeechText(text: string, durationSeconds: number) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const wpm = durationSeconds > 2 ? Math.round((words.length / durationSeconds) * 60) : 0;
  const fillerCounts: Record<string, number> = {};
  const matches = text.toLowerCase().match(FILLER_REGEX) || [];
  for (const m of matches) {
    fillerCounts[m] = (fillerCounts[m] || 0) + 1;
  }
  return { wordCount: words.length, wpm, fillerCounts };
}

function formatSeconds(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function InterviewRoomPage({
  interviewId,
  voiceFocused = false,
  onNavigate,
  onSelectInterview,
}: InterviewRoomProps) {
  const [interview, setInterview] = React.useState<InterviewDetail | null>(null);
  const [recentList, setRecentList] = React.useState<InterviewSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [answerText, setAnswerText] = React.useState("");
  const [inputMode, setInputMode] = React.useState<"text" | "voice">(
    voiceFocused ? "voice" : "text"
  );
  const [submitting, setSubmitting] = React.useState(false);

  // Timer & WS state
  const [elapsedSeconds, setElapsedSeconds] = React.useState(0);
  const [isPaused, setIsPaused] = React.useState(false);
  const [wsConnected, setWsConnected] = React.useState(false);
  const wsRef = React.useRef<WebSocket | null>(null);

  // Voice & Audio Processing state
  const [isRecording, setIsRecording] = React.useState(false);
  const [micLevel, setMicLevel] = React.useState(0);
  const [micError, setMicError] = React.useState<string | null>(null);
  const [answerDuration, setAnswerDuration] = React.useState(0);
  const [pauseCount, setPauseCount] = React.useState(0);
  const [ttsEnabled, setTtsEnabled] = React.useState(true);
  const [ttsPlaying, setTtsPlaying] = React.useState(false);
  const [transcribingClip, setTranscribingClip] = React.useState(false);

  const audioCtxRef = React.useRef<AudioContext | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const rafRef = React.useRef<number | null>(null);
  const recognitionRef = React.useRef<unknown>(null);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const audioChunksRef = React.useRef<Blob[]>([]);
  const lastSpeechAtRef = React.useRef<number>(Date.now());
  const recordStartAtRef = React.useRef<number>(0);
  const audioPlayerRef = React.useRef<HTMLAudioElement | null>(null);
  const spokenQuestionIdRef = React.useRef<string | null>(null);

  const [expandedTurnId, setExpandedTurnId] = React.useState<string | null>(null);
  const [quickVoiceRole, setQuickVoiceRole] = React.useState("Full-Stack Software Engineer");
  const [quickVoiceStarting, setQuickVoiceStarting] = React.useState(false);

  const stopRecording = React.useCallback(() => {
    setIsRecording(false);
    setMicLevel(0);
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        (recognitionRef.current as { stop: () => void }).stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (recordStartAtRef.current > 0) {
      setAnswerDuration((prev) =>
        Math.max(prev, Math.round((Date.now() - recordStartAtRef.current) / 1000))
      );
      recordStartAtRef.current = 0;
    }
  }, []);

  React.useEffect(() => {
    return () => {
      stopRecording();
      if (wsRef.current) wsRef.current.close();
      if (audioPlayerRef.current) audioPlayerRef.current.pause();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, [stopRecording]);

  // Load interview or recent list if none selected
  React.useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        if (!interviewId) {
          const list = await apiFetch<{ interviews: InterviewSummary[] }>("/api/interviews");
          if (!active) return;
          setRecentList(list.interviews);
          setInterview(null);
        } else {
          const res = await apiFetch<{ interview: InterviewDetail }>(
            `/api/interviews/${interviewId}`
          );
          if (!active) return;
          setInterview(res.interview);
          setElapsedSeconds(res.interview.session?.elapsedSeconds ?? 0);
          setIsPaused(res.interview.session?.isPaused ?? false);
          if (res.interview.voiceMode) setInputMode("voice");
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Failed to load interview");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [interviewId]);

  // WebSocket Room Connection
  React.useEffect(() => {
    if (!interview?.id) return;
    const ws = connectInterviewSocket(interview.id, (event, payload) => {
      if (event === "session:synced") {
        setWsConnected(true);
        if (typeof payload.elapsedSeconds === "number") {
          setElapsedSeconds(payload.elapsedSeconds);
        }
        if (typeof payload.isPaused === "boolean") {
          setIsPaused(payload.isPaused);
        }
      } else if (event === "interview:pause") {
        setIsPaused(true);
      } else if (event === "interview:resume") {
        setIsPaused(false);
      }
    });
    if (ws) {
      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => setWsConnected(false);
      wsRef.current = ws;
    }
    return () => {
      ws?.close();
      wsRef.current = null;
      setWsConnected(false);
    };
  }, [interview?.id]);

  // Live Timer Tick
  React.useEffect(() => {
    if (!interview || interview.status === "completed" || isPaused) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = prev + 1;
        if (next % 10 === 0 && wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({ event: "timer:sync", payload: { elapsedSeconds: next } })
          );
        }
        return next;
      });
      if (isRecording) {
        setAnswerDuration((d) => d + 1);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [interview, isPaused, isRecording]);

  const currentTurn: InterviewTurn | undefined = React.useMemo(() => {
    if (!interview) return undefined;
    return interview.turns.find((t) => !t.answer) || interview.turns[interview.turns.length - 1];
  }, [interview]);

  const speakQuestion = React.useCallback(
    async (text: string) => {
      if (!ttsEnabled || !text) return;
      setTtsPlaying(true);
      try {
        const res = await apiFetch<{ audioBase64: string; mimeType: string }>("/api/speech/tts", {
          method: "POST",
          body: JSON.stringify({ text }),
        });
        if (audioPlayerRef.current) {
          audioPlayerRef.current.pause();
        }
        const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
        audioPlayerRef.current = audio;
        audio.onended = () => setTtsPlaying(false);
        audio.onerror = () => setTtsPlaying(false);
        await audio.play();
      } catch {
        // Fallback to browser SpeechSynthesis if Gemini TTS or autoplay fails
        if ("speechSynthesis" in window) {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(text);
          utter.rate = 1.0;
          utter.onend = () => setTtsPlaying(false);
          utter.onerror = () => setTtsPlaying(false);
          window.speechSynthesis.speak(utter);
        } else {
          setTtsPlaying(false);
        }
      }
    },
    [ttsEnabled]
  );

  // Auto-speak newly generated question in Voice mode
  React.useEffect(() => {
    if (
      inputMode === "voice" &&
      ttsEnabled &&
      interview?.status === "in_progress" &&
      currentTurn &&
      !currentTurn.answer &&
      spokenQuestionIdRef.current !== currentTurn.question.id
    ) {
      spokenQuestionIdRef.current = currentTurn.question.id;
      speakQuestion(currentTurn.question.questionText);
    }
  }, [currentTurn, inputMode, interview?.status, speakQuestion, ttsEnabled]);

  const startRecording = async () => {
    setMicError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError(
        "Microphone capture is not supported in this browser. Switch to Text Mode to continue."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      setIsRecording(true);
      recordStartAtRef.current = Date.now();
      lastSpeechAtRef.current = Date.now();

      // Real Web Audio API RMS Level Meter
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const updateMeter = () => {
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
        const avg = sum / dataArray.length;
        setMicLevel(Math.min(100, Math.round((avg / 128) * 100)));
        rafRef.current = requestAnimationFrame(updateMeter);
      };
      updateMeter();

      // MediaRecorder for Gemini Audio Transcription fallback or verification
      audioChunksRef.current = [];
      if (typeof MediaRecorder !== "undefined") {
        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;
        recorder.ondataavailable = (evt) => {
          if (evt.data.size > 0) audioChunksRef.current.push(evt.data);
        };
        recorder.onstop = async () => {
          // If SpeechRecognition didn't populate text, automatically transcribe via Gemini 3.5 Transcribe
          const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || "audio/webm" });
          if (blob.size > 500 && !recognitionRef.current) {
            // Only invoke server fallback if Web Speech API is unavailable
            const SpeechRec =
              (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
                .SpeechRecognition ||
              (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
            if (!SpeechRec) {
              setTranscribingClip(true);
              try {
                const reader = new FileReader();
                const base64: string = await new Promise((resolve, reject) => {
                  reader.onloadend = () => {
                    const res = String(reader.result || "");
                    resolve(res.split(",")[1] || "");
                  };
                  reader.onerror = reject;
                  reader.readAsDataURL(blob);
                });
                const tRes = await apiFetch<{ transcript: string }>("/api/speech/transcribe", {
                  method: "POST",
                  body: JSON.stringify({
                    base64Audio: base64,
                    mimeType: blob.type || "audio/webm",
                  }),
                });
                if (tRes.transcript) {
                  setAnswerText((prev) => (prev ? `${prev} ${tRes.transcript}` : tRes.transcript));
                }
              } catch (err) {
                setMicError(
                  err instanceof Error ? err.message : "Audio transcription failed"
                );
              } finally {
                setTranscribingClip(false);
              }
            }
          }
        };
        recorder.start(500);
      }

      // Browser Web Speech API live streaming recognition
      const SpeechRecCtor =
        (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
          .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

      if (SpeechRecCtor) {
        const rec = new SpeechRecCtor() as {
          continuous: boolean;
          interimResults: boolean;
          lang: string;
          onresult: (evt: {
            resultIndex: number;
            results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
          }) => void;
          onerror: (evt: { error: string }) => void;
          start: () => void;
        };
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = "en-US";

        rec.onresult = (event) => {
          const now = Date.now();
          if (now - lastSpeechAtRef.current > 2500) {
            setPauseCount((p) => p + 1);
          }
          lastSpeechAtRef.current = now;

          let finalChunk = "";
          for (let i = event.resultIndex; i < event.results.length; i++) {
            if (event.results[i].isFinal) {
              finalChunk += event.results[i][0].transcript + " ";
            }
          }
          if (finalChunk.trim()) {
            setAnswerText((prev) => (prev ? `${prev.trim()} ${finalChunk.trim()}` : finalChunk.trim()));
          }
        };
        rec.onerror = (evt) => {
          if (evt.error === "not-allowed") {
            setMicError("Microphone permission was denied. Allow mic access or switch to Text Mode.");
            stopRecording();
          }
        };
        rec.start();
        recognitionRef.current = rec;
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.name === "NotAllowedError"
          ? "Microphone permission denied. Please grant access in browser settings or switch to Text Mode."
          : "Unable to access microphone device. Check audio settings or use Text Mode.";
      setMicError(msg);
      stopRecording();
    }
  };

  const handleTogglePause = async () => {
    if (!interview) return;
    const action = isPaused ? "resume" : "pause";
    try {
      const res = await apiFetch<{ interview: InterviewDetail }>(
        `/api/interviews/${interview.id}/state`,
        {
          method: "POST",
          body: JSON.stringify({ action, elapsedSeconds }),
        }
      );
      setInterview(res.interview);
      setIsPaused(Boolean(res.interview.session?.isPaused));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update session state");
    }
  };

  const handleCompleteEarly = async () => {
    if (!interview) return;
    try {
      const res = await apiFetch<{ interview: InterviewDetail }>(
        `/api/interviews/${interview.id}/state`,
        {
          method: "POST",
          body: JSON.stringify({ action: "complete", elapsedSeconds }),
        }
      );
      setInterview(res.interview);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to finish interview");
    }
  };

  const handleSubmitAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!interview || !currentTurn || currentTurn.answer || !answerText.trim()) return;
    if (isRecording) stopRecording();
    setSubmitting(true);
    setError(null);

    const speechStats = analyzeSpeechText(answerText, answerDuration || 15);
    try {
      const res = await apiFetch<{ completed: boolean; interview: InterviewDetail }>(
        `/api/interviews/${interview.id}/answer`,
        {
          method: "POST",
          body: JSON.stringify({
            questionId: currentTurn.question.id,
            answerText: answerText.trim(),
            inputMode,
            durationSeconds: answerDuration,
            wordsPerMinute: speechStats.wpm,
            pauseCount,
            fillerWords: speechStats.fillerCounts,
            elapsedSeconds,
          }),
        }
      );
      setInterview(res.interview);
      setAnswerText("");
      setAnswerDuration(0);
      setPauseCount(0);
      const answeredTurn = res.interview.turns.find(
        (t) => t.question.id === currentTurn.question.id
      );
      if (answeredTurn) setExpandedTurnId(answeredTurn.question.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Evaluation failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickStartVoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickVoiceStarting(true);
    setError(null);
    try {
      const res = await apiFetch<{ interview: InterviewDetail }>("/api/interviews", {
        method: "POST",
        body: JSON.stringify({
          category: "Technical",
          jobRole: quickVoiceRole,
          experienceLevel: "Mid-Level (2-5 yrs)",
          durationMinutes: 15,
          questionLimit: 5,
          difficulty: "Intermediate",
          pressureMode: false,
          voiceMode: true,
        }),
      });
      onSelectInterview(res.interview.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start voice session");
    } finally {
      setQuickVoiceStarting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-20 rounded-xl bg-slate-200/70 dark:bg-slate-800/50 animate-pulse" />
        <div className="h-80 rounded-xl bg-slate-200/70 dark:bg-slate-800/50 animate-pulse" />
      </div>
    );
  }

  // Dedicated Voice Studio launcher when entering /voice without an active ID
  if (!interview) {
    return (
      <div className="max-w-3xl space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
            Voice Interview Studio
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Practice spoken responses with real microphone signal metering, live transcription,
            filler-word detection, speaking pace (WPM), and AI interviewer audio.
          </p>
        </div>

        {error && (
          <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <form
          onSubmit={handleQuickStartVoice}
          className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] space-y-4"
        >
          <div className="flex items-center gap-4">
            <img
              src="/src/assets/images/interviewer_persona_avatar_1795800047782.jpg"
              alt="AI Interviewer"
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
            />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Launch Instant Voice Session
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                5 adaptive questions · Spoken TTS prompt + live voice telemetry
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              required
              value={quickVoiceRole}
              onChange={(e) => setQuickVoiceRole(e.target.value)}
              placeholder="Target Role (e.g. Backend Engineer)"
              className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm"
            />
            <button
              type="submit"
              disabled={quickVoiceStarting}
              className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium whitespace-nowrap shrink-0"
            >
              {quickVoiceStarting ? "Starting Voice Room..." : "Start Voice Interview"}
            </button>
          </div>
        </form>

        {recentList.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-sm font-semibold">Or Resume an Existing Session</h2>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {recentList.slice(0, 5).map((item) => (
                <div key={item.id} className="px-6 py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {item.category} · {item.currentDifficulty} · {item.status}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectInterview(item.id)}
                    className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Open Room
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  const speechPreview = analyzeSpeechText(answerText, answerDuration || 15);
  const completedTurns = interview.turns.filter((t) => t.evaluation);
  const activeQuestion =
    interview.status === "in_progress" && currentTurn && !currentTurn.answer
      ? currentTurn.question
      : null;

  return (
    <div className="space-y-6">
      {/* Room Header Bar */}
      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <img
            src="/src/assets/images/interviewer_persona_avatar_1795800047782.jpg"
            alt="AI Interviewer"
            referrerPolicy="no-referrer"
            className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{interview.category}</span>
              <span aria-hidden="true">·</span>
              <span>Difficulty: {interview.currentDifficulty}</span>
              {interview.pressureMode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-600 dark:text-amber-400 font-medium">
                    Strict Pressure Mode
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                {wsConnected && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                )}
                {wsConnected ? "Live WS Synced" : "HTTP Sync"}
              </span>
            </div>
            <h1 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              {interview.title}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090D16] font-mono text-sm tabular-nums">
            {formatSeconds(elapsedSeconds)} / {formatSeconds(interview.durationMinutes * 60)}
          </div>

          {interview.status === "in_progress" && (
            <>
              <button
                type="button"
                onClick={handleTogglePause}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                <span>{isPaused ? "Resume" : "Pause"}</span>
              </button>
              <button
                type="button"
                onClick={handleCompleteEarly}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Finish Session
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {/* Completed Summary Banner */}
      {interview.status === "completed" && (
        <div className="p-6 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Interview Completed — Overall Score: {Math.round(interview.overallScore ?? 0)}/100
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
                Technical: {Math.round(interview.technicalScore ?? 0)}/100 · Communication:{" "}
                {Math.round(interview.communicationScore ?? 0)}/100 · Your roadmap and analytics
                have been updated.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate("roadmap")}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
            >
              View Learning Roadmap
            </button>
            <button
              type="button"
              onClick={() => onNavigate("analytics")}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1420] text-xs font-medium"
            >
              Analytics
            </button>
          </div>
        </div>
      )}

      {/* Active Question + Composer */}
      {activeQuestion && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-5">
            {/* Question Card */}
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420]">
              <div className="flex items-center justify-between gap-4 mb-4">
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Question {activeQuestion.sequenceIndex + 1} of {interview.questionLimit} ·{" "}
                  {activeQuestion.topic} · {activeQuestion.difficulty}
                  {activeQuestion.isFollowup ? " · Contextual Follow-up" : ""}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTtsEnabled(!ttsEnabled)}
                    aria-label="Toggle interviewer audio"
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {ttsEnabled ? (
                      <Volume2 className="w-4 h-4" />
                    ) : (
                      <VolumeX className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => speakQuestion(activeQuestion.questionText)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {ttsPlaying ? "Speaking..." : "Read Aloud"}
                  </button>
                </div>
              </div>

              <p className="font-display text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-100 leading-relaxed">
                {activeQuestion.questionText}
              </p>

              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                Focus: {activeQuestion.rationale}
              </p>
            </div>

            {/* Answer Composer (Text + Voice Switch) */}
            <form
              onSubmit={handleSubmitAnswer}
              className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      if (isRecording) stopRecording();
                      setInputMode("text");
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      inputMode === "text"
                        ? "bg-white dark:bg-[#0E1420] text-slate-900 dark:text-slate-100"
                        : "text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    Text Mode
                  </button>
                  <button
                    type="button"
                    onClick={() => setInputMode("voice")}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      inputMode === "voice"
                        ? "bg-white dark:bg-[#0E1420] text-slate-900 dark:text-slate-100"
                        : "text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    Voice Mode
                  </button>
                </div>

                {inputMode === "voice" && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isPaused}
                      onClick={isRecording ? stopRecording : startRecording}
                      className={`px-4 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-2 transition-colors ${
                        isRecording
                          ? "bg-red-600 hover:bg-red-700 text-white"
                          : "bg-blue-600 hover:bg-blue-700 text-white"
                      }`}
                    >
                      {isRecording ? (
                        <>
                          <MicOff className="w-3.5 h-3.5" />
                          <span>Stop Recording</span>
                        </>
                      ) : (
                        <>
                          <Mic className="w-3.5 h-3.5" />
                          <span>Start Speaking</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAnswerText("");
                        setAnswerDuration(0);
                        setPauseCount(0);
                      }}
                      title="Clear and repeat answer"
                      className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {micError && (
                <div className="p-3 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-200">
                  {micError}
                </div>
              )}

              {inputMode === "voice" && (
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090D16] space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      {isRecording && (
                        <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                      )}
                      {transcribingClip
                        ? "Transcribing recorded audio..."
                        : isRecording
                        ? "Listening live..."
                        : "Microphone idle"}
                    </span>
                    <span>
                      Duration: {answerDuration}s · Pace: {speechPreview.wpm} WPM · Long pauses:{" "}
                      {pauseCount}
                    </span>
                  </div>
                  {/* Real RMS audio energy bar */}
                  <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-blue-600 transition-all duration-75"
                      style={{ width: `${micLevel}%` }}
                    />
                  </div>
                  {Object.keys(speechPreview.fillerCounts).length > 0 && (
                    <p className="text-xs text-amber-600 dark:text-amber-400 tabular-nums">
                      Filler words detected:{" "}
                      {Object.entries(speechPreview.fillerCounts)
                        .map(([w, c]) => `"${w}" (${c})`)
                        .join(", ")}
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  {inputMode === "voice"
                    ? "Recognized Transcript (editable before submission)"
                    : "Your Response"}
                </label>
                <textarea
                  rows={6}
                  disabled={isPaused || submitting}
                  value={answerText}
                  onChange={(e) => setAnswerText(e.target.value)}
                  placeholder={
                    isPaused
                      ? "Session paused — resume to continue answering."
                      : inputMode === "voice"
                      ? "Click 'Start Speaking' to capture your response, or type/edit your transcript directly..."
                      : "Structure your response clearly with reasoning, trade-offs, and concrete examples..."
                  }
                  className="w-full px-3.5 py-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#090D16] text-sm leading-relaxed"
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {speechPreview.wordCount} words
                </span>
                <button
                  type="submit"
                  disabled={isPaused || submitting || !answerText.trim()}
                  className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <Send className="w-4 h-4" />
                  <span>{submitting ? "Evaluating Response..." : "Submit Answer"}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Adaptive Difficulty Progression Sidebar */}
          <div className="lg:col-span-4 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] h-fit space-y-4">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Adaptive Difficulty Log
            </h2>
            <div className="space-y-3">
              {(interview.session?.difficultyHistory || []).map((step, idx) => (
                <div
                  key={idx}
                  className="pb-3 border-b border-slate-100 dark:border-slate-800 last:border-0 text-xs"
                >
                  <div className="flex items-center justify-between font-medium text-slate-900 dark:text-slate-100">
                    <span className="font-mono tabular-nums">Q{step.questionIndex + 1}</span>
                    <span>{step.difficulty}</span>
                  </div>
                  <p className="mt-1 text-slate-500 dark:text-slate-400 leading-relaxed">
                    {step.reason}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Previous Turns & Detailed Rubric Evaluations */}
      {completedTurns.length > 0 && (
        <div className="space-y-4">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Conversation History & AI Evaluations
          </h2>
          {completedTurns
            .slice()
            .reverse()
            .map((turn) => {
              const ev = turn.evaluation!;
              const isOpen = expandedTurnId === turn.question.id || interview.status === "completed";
              return (
                <div
                  key={turn.question.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedTurnId(isOpen ? null : turn.question.id)
                    }
                    className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Q{turn.question.sequenceIndex + 1} · {turn.question.topic} ·{" "}
                        {turn.question.difficulty}
                      </p>
                      <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {turn.question.questionText}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-sm font-bold tabular-nums text-blue-600 dark:text-blue-400">
                        {ev.overallScore}/100
                      </span>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="px-6 pb-6 pt-2 border-t border-slate-200 dark:border-slate-800 space-y-5">
                      <div>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Your Answer ({turn.answer?.inputMode})
                        </p>
                        <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                          {turn.answer?.answerText}
                        </p>
                      </div>

                      {/* 7-Dimension Rubric */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                        {[
                          ["Technical", ev.technicalCorrectness],
                          ["Relevance", ev.relevance],
                          ["Completeness", ev.completeness],
                          ["Structure", ev.logicalStructure],
                          ["Clarity", ev.clarity],
                          ["Communication", ev.communicationQuality],
                          ["Practical", ev.practicalUnderstanding],
                        ].map(([label, val]) => (
                          <div
                            key={String(label)}
                            className="p-3 rounded-lg bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800"
                          >
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">{label}</p>
                            <p className="mt-1 font-mono text-base font-semibold tabular-nums">
                              {val}
                            </p>
                          </div>
                        ))}
                      </div>

                      {/* STAR Breakdown if Behavioral */}
                      {ev.starAnalysis?.applicable && (
                        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090D16] space-y-2">
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            STAR Behavioral Analysis
                          </p>
                          <div className="grid grid-cols-4 gap-3 text-xs tabular-nums">
                            <div>Situation: {ev.starAnalysis.situationScore}/100</div>
                            <div>Task: {ev.starAnalysis.taskScore}/100</div>
                            <div>Action: {ev.starAnalysis.actionScore}/100</div>
                            <div>Result: {ev.starAnalysis.resultScore}/100</div>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            {ev.starAnalysis.feedback}
                          </p>
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                        <div>
                          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            Strengths
                          </p>
                          <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                            {ev.strengths.map((s, i) => (
                              <li key={i}>{s}</li>
                            ))}
                          </ul>
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                            Missing Concepts & Improvements
                          </p>
                          <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                            {ev.missingConcepts.map((m, i) => (
                              <li key={`m-${i}`}>Missing: {m}</li>
                            ))}
                            {ev.improvements.map((imp, i) => (
                              <li key={`i-${i}`}>{imp}</li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      {ev.evidenceQuotes.length > 0 && (
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            Evidence from your answer:{" "}
                          </span>
                          {ev.evidenceQuotes.map((q) => `"${q}"`).join(" · ")}
                        </div>
                      )}

                      <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090D16]">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          Example of a Stronger Answer
                        </p>
                        <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {ev.strongerAnswer}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      )}
    </div>
  );
}
