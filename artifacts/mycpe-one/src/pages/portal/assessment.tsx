import { useEffect, useRef, useState } from "react";
import { Link, useParams, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetPortalAssessment,
  useStartPortalAssessment,
  useSubmitPortalQuiz,
  getGetPortalAssessmentQueryKey,
  getListPortalApplicationsQueryKey,
  type PortalAssessmentState,
} from "@workspace/api-client-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Video,
  Square,
  RotateCcw,
  ClipboardList,
} from "lucide-react";

function errMessage(err: unknown): string {
  return err instanceof Error
    ? err.message.replace(/^HTTP \d+ [^:]+: ?/, "")
    : "Please try again.";
}

export default function PortalAssessmentPage() {
  const params = useParams();
  const applicationId = Number(params.id);
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const {
    data: state,
    isLoading,
    isError,
  } = useGetPortalAssessment(applicationId, {
    query: {
      queryKey: getGetPortalAssessmentQueryKey(applicationId),
      enabled: Number.isInteger(applicationId),
    },
  });

  const invalidate = () => {
    queryClient.invalidateQueries({
      queryKey: getGetPortalAssessmentQueryKey(applicationId),
    });
    queryClient.invalidateQueries({
      queryKey: getListPortalApplicationsQueryKey(),
    });
  };

  const start = useStartPortalAssessment({
    mutation: {
      onSuccess: () => invalidate(),
      onError: (err) =>
        toast({ variant: "destructive", title: "Couldn't start", description: errMessage(err) }),
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-3xl">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (isError || !state || state.status === "none") {
    return (
      <Card className="p-8 max-w-3xl text-center">
        <AlertCircle className="h-8 w-8 mx-auto text-muted-foreground/60 mb-3" />
        <p className="text-sm text-muted-foreground mb-4">
          There&apos;s no assessment for this application.
        </p>
        <Link href="/applications">
          <Button variant="outline">Back to applications</Button>
        </Link>
      </Card>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      <Link href="/applications">
        <Button variant="ghost" size="sm" className="-ml-2">
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          My applications
        </Button>
      </Link>

      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-5 w-5 text-primary" />
          <h1 className="text-2xl font-semibold tracking-tight">{state.name}</h1>
        </div>
        {state.description && (
          <p className="text-sm text-muted-foreground">{state.description}</p>
        )}
      </div>

      {state.status === "not_started" && (
        <Card className="p-6 space-y-4">
          <h2 className="font-semibold">Before you begin</h2>
          <ul className="text-sm text-muted-foreground space-y-1.5 list-disc pl-5">
            {state.quizEnabled && (
              <li>A short skills assessment tailored to the role.</li>
            )}
            {state.videoEnabled && state.videoQuestions.length > 0 && (
              <li>
                {state.videoQuestions.length} recorded video{" "}
                {state.videoQuestions.length === 1 ? "question" : "questions"} — make sure
                your camera and microphone work.
              </li>
            )}
            <li>You can only submit once, so set aside a few uninterrupted minutes.</li>
          </ul>
          <Button
            onClick={() => start.mutate({ id: applicationId })}
            disabled={start.isPending}
          >
            {start.isPending ? "Preparing…" : "Start assessment"}
          </Button>
        </Card>
      )}

      {state.status === "in_progress" && (
        <ActiveAssessment
          applicationId={applicationId}
          state={state}
          onChanged={invalidate}
        />
      )}

      {state.status === "completed" && (
        <CompletedResults state={state} onDone={() => setLocation("/applications")} />
      )}
    </div>
  );
}

function ActiveAssessment({
  applicationId,
  state,
  onChanged,
}: {
  applicationId: number;
  state: PortalAssessmentState;
  onChanged: () => void;
}) {
  const { toast } = useToast();
  const quizDone = !state.quizEnabled || state.quizScore != null;

  return (
    <div className="space-y-6">
      {state.quizEnabled && !quizDone && (
        <QuizForm applicationId={applicationId} state={state} onChanged={onChanged} />
      )}
      {state.quizEnabled && quizDone && (
        <Card className="p-5 flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-5 w-5" />
          Quiz submitted. {state.videoEnabled ? "Now record your video answers below." : ""}
        </Card>
      )}

      {state.videoEnabled &&
        quizDone &&
        state.videoResponses.map((vr) => (
          <VideoRecorder
            key={vr.questionIndex}
            applicationId={applicationId}
            questionIndex={vr.questionIndex}
            question={vr.question}
            uploaded={vr.uploaded}
            onUploaded={onChanged}
            onError={(m) =>
              toast({ variant: "destructive", title: "Upload failed", description: m })
            }
          />
        ))}
    </div>
  );
}

function QuizForm({
  applicationId,
  state,
  onChanged,
}: {
  applicationId: number;
  state: PortalAssessmentState;
  onChanged: () => void;
}) {
  const { toast } = useToast();
  const isSimulation = state.questions.some((q) => q.itemType === "matching");

  const submit = useSubmitPortalQuiz({
    mutation: {
      onSuccess: () => {
        onChanged();
        toast({
          title: isSimulation ? "Simulation submitted" : "Quiz submitted",
          description: "Your answers were recorded.",
        });
      },
      onError: (err) =>
        toast({
          variant: "destructive",
          title: "Couldn't submit",
          description: errMessage(err),
        }),
    },
  });

  if (isSimulation) {
    return (
      <SimulationForm
        applicationId={applicationId}
        state={state}
        submit={submit}
      />
    );
  }
  return <McqForm applicationId={applicationId} state={state} submit={submit} />;
}

type SubmitMutation = ReturnType<typeof useSubmitPortalQuiz>;

function McqForm({
  applicationId,
  state,
  submit,
}: {
  applicationId: number;
  state: PortalAssessmentState;
  submit: SubmitMutation;
}) {
  const [answers, setAnswers] = useState<(number | null)[]>(
    () => state.questions.map(() => null),
  );
  const allAnswered = answers.every((a) => a != null);

  return (
    <Card className="p-6 space-y-6">
      <h2 className="font-semibold">Knowledge quiz</h2>
      {state.questions.map((q, qi) => (
        <div key={qi} className="space-y-3">
          <div className="flex items-start gap-2">
            <span className="text-sm font-medium text-muted-foreground shrink-0">
              {qi + 1}.
            </span>
            <div className="space-y-1">
              <p className="text-sm font-medium">{q.question}</p>
              {q.skill && (
                <Badge variant="outline" className="font-normal text-xs">
                  {q.skill}
                </Badge>
              )}
            </div>
          </div>
          <div className="space-y-2 pl-6">
            {q.options.map((opt, oi) => {
              const selected = answers[qi] === oi;
              return (
                <button
                  key={oi}
                  type="button"
                  onClick={() =>
                    setAnswers((prev) => {
                      const next = [...prev];
                      next[qi] = oi;
                      return next;
                    })
                  }
                  className={`w-full text-left text-sm rounded-lg border px-3 py-2 transition-colors ${
                    selected
                      ? "border-primary bg-primary/5 ring-1 ring-primary"
                      : "border-border hover:bg-muted/50"
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <Button
        onClick={() => submit.mutate({ id: applicationId, data: { answers } })}
        disabled={!allAnswered || submit.isPending}
      >
        {submit.isPending ? "Submitting…" : "Submit quiz"}
      </Button>
      {!allAnswered && (
        <p className="text-xs text-muted-foreground">Answer every question to submit.</p>
      )}
    </Card>
  );
}

function SimulationForm({
  applicationId,
  state,
  submit,
}: {
  applicationId: number;
  state: PortalAssessmentState;
  submit: SubmitMutation;
}) {
  // selections[questionIndex][leftId] = rightId
  const [selections, setSelections] = useState<Record<number, Record<string, string>>>(
    {},
  );

  const setMatch = (qi: number, leftId: string, rightId: string) =>
    setSelections((prev) => ({
      ...prev,
      [qi]: { ...(prev[qi] ?? {}), [leftId]: rightId },
    }));

  const allAnswered = state.questions.every((q, qi) => {
    const left = q.payload?.left ?? [];
    if (left.length === 0) return true;
    const sel = selections[qi] ?? {};
    return left.every((l) => sel[l.id]);
  });

  const handleSubmit = () => {
    const responses = state.questions.map((q, qi) => {
      const left = q.payload?.left ?? [];
      const sel = selections[qi] ?? {};
      return {
        pairs: left
          .filter((l) => sel[l.id])
          .map((l) => ({ leftId: l.id, rightId: sel[l.id] })),
      };
    });
    submit.mutate({ id: applicationId, data: { answers: [], responses } });
  };

  return (
    <Card className="p-6 space-y-8">
      <h2 className="font-semibold">Simulation tasks</h2>
      {state.questions.map((q, qi) => {
        const left = q.payload?.left ?? [];
        const right = q.payload?.right ?? [];
        const sel = selections[qi] ?? {};
        return (
          <div key={qi} className="space-y-3">
            <div className="flex items-start gap-2">
              <span className="text-sm font-medium text-muted-foreground shrink-0">
                {qi + 1}.
              </span>
              <div className="space-y-1">
                <p className="text-sm font-medium">
                  {q.payload?.prompt || q.question}
                </p>
                {q.skill && (
                  <Badge variant="outline" className="font-normal text-xs">
                    {q.skill}
                  </Badge>
                )}
              </div>
            </div>
            <div className="space-y-2 pl-6">
              {left.map((l) => (
                <div
                  key={l.id}
                  className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border px-3 py-2"
                >
                  <span className="text-sm font-medium flex-1 min-w-0">
                    {l.label}
                  </span>
                  <select
                    value={sel[l.id] ?? ""}
                    onChange={(e) => setMatch(qi, l.id, e.target.value)}
                    className="text-sm rounded-md border border-border bg-background px-2 py-1.5 sm:w-56"
                  >
                    <option value="" disabled>
                      Select a match…
                    </option>
                    {right.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        );
      })}
      <Button onClick={handleSubmit} disabled={!allAnswered || submit.isPending}>
        {submit.isPending ? "Submitting…" : "Submit simulation"}
      </Button>
      {!allAnswered && (
        <p className="text-xs text-muted-foreground">
          Match every item to continue.
        </p>
      )}
    </Card>
  );
}

function VideoRecorder({
  applicationId,
  questionIndex,
  question,
  uploaded,
  onUploaded,
  onError,
}: {
  applicationId: number;
  questionIndex: number;
  question: string;
  uploaded: boolean;
  onUploaded: () => void;
  onError: (msg: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [recording, setRecording] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.muted = true;
        await videoRef.current.play().catch(() => {});
      }
      chunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = () => {
        const recorded = new Blob(chunksRef.current, { type: "video/webm" });
        setBlob(recorded);
        const url = URL.createObjectURL(recorded);
        setPreviewUrl(url);
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (videoRef.current) {
          videoRef.current.srcObject = null;
          videoRef.current.muted = false;
          videoRef.current.src = url;
        }
      };
      mediaRecorderRef.current = mr;
      mr.start();
      setRecording(true);
    } catch {
      onError("Couldn't access your camera or microphone. Check browser permissions.");
    }
  }

  function stopRecording() {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  }

  function reset() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setBlob(null);
    if (videoRef.current) videoRef.current.src = "";
  }

  async function upload() {
    if (!blob) return;
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", blob, `answer-${questionIndex}.webm`);
      body.append("questionIndex", String(questionIndex));
      const res = await fetch(
        `/api/portal/applications/${applicationId}/assessment/video`,
        { method: "POST", body, credentials: "include" },
      );
      if (!res.ok) {
        const msg = await res.text();
        throw new Error(msg || "Upload failed");
      }
      onUploaded();
    } catch (err) {
      onError(errMessage(err));
    } finally {
      setUploading(false);
    }
  }

  return (
    <Card className="p-6 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2">
          <Video className="h-5 w-5 text-primary shrink-0 mt-0.5" />
          <p className="text-sm font-medium">{question}</p>
        </div>
        {uploaded && (
          <Badge
            variant="outline"
            className="shrink-0 border-emerald-200 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            <CheckCircle2 className="h-3 w-3 mr-1" />
            Recorded
          </Badge>
        )}
      </div>

      {!uploaded && (
        <>
          <div className="aspect-video w-full overflow-hidden rounded-lg bg-muted">
            <video
              ref={videoRef}
              className="h-full w-full object-cover"
              playsInline
              controls={Boolean(previewUrl)}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {!recording && !previewUrl && (
              <Button onClick={startRecording} variant="secondary">
                <Video className="h-4 w-4 mr-1.5" />
                Record answer
              </Button>
            )}
            {recording && (
              <Button onClick={stopRecording} variant="destructive">
                <Square className="h-4 w-4 mr-1.5" />
                Stop recording
              </Button>
            )}
            {previewUrl && !recording && (
              <>
                <Button onClick={upload} disabled={uploading}>
                  {uploading ? "Uploading…" : "Submit recording"}
                </Button>
                <Button onClick={reset} variant="outline" disabled={uploading}>
                  <RotateCcw className="h-4 w-4 mr-1.5" />
                  Re-record
                </Button>
              </>
            )}
          </div>
        </>
      )}
    </Card>
  );
}

function CompletedResults({
  state,
  onDone,
}: {
  state: PortalAssessmentState;
  onDone: () => void;
}) {
  return (
    <Card className="p-6 space-y-5">
      <div className="flex items-center gap-3">
        {state.qualified ? (
          <CheckCircle2 className="h-8 w-8 text-emerald-600" />
        ) : (
          <CheckCircle2 className="h-8 w-8 text-primary" />
        )}
        <div>
          <h2 className="font-semibold">Assessment complete</h2>
          <p className="text-sm text-muted-foreground">
            Thanks for completing the assessment. Our team will review your results.
          </p>
        </div>
      </div>

      {state.quizEnabled && state.quizScore != null && (
        <div className="rounded-lg border p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Quiz score</span>
            <span className="text-2xl font-semibold">{state.quizScore}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
            <div
              className={`h-full rounded-full ${
                state.qualified ? "bg-emerald-500" : "bg-amber-500"
              }`}
              style={{ width: `${state.quizScore}%` }}
            />
          </div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {state.qualified ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                You met the pass mark of {state.passScore}%.
              </>
            ) : (
              <>
                <XCircle className="h-3.5 w-3.5 text-amber-600" />
                Pass mark was {state.passScore}%.
              </>
            )}
          </div>
        </div>
      )}

      {state.videoEnabled && state.videoResponses.length > 0 && (
        <div className="text-sm text-muted-foreground">
          {state.videoResponses.filter((v) => v.uploaded).length} of{" "}
          {state.videoResponses.length} video answers recorded.
        </div>
      )}

      <Button onClick={onDone} variant="outline">
        Back to my applications
      </Button>
    </Card>
  );
}
