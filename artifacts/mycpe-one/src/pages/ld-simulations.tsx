import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Loader2,
  Plus,
  Pencil,
  Trash2,
  Boxes,
  Sparkles,
  AlertTriangle,
  BookOpen,
  X,
  Info,
} from "lucide-react";
import {
  useListAssessmentProfiles,
  useCreateAssessmentProfile,
  useUpdateAssessmentProfile,
  useDeleteAssessmentProfile,
  useListProfileItems,
  useSetProfileItems,
  useListQuestionBankItems,
  useCreateQuestionBankItem,
  useUpdateQuestionBankItem,
  useBulkSetQuestionStatus,
  useGenerateQuestionBankItems,
  getListAssessmentProfilesQueryKey,
  getListQuestionBankItemsQueryKey,
  getListProfileItemsQueryKey,
  customFetch,
  type AssessmentProfile,
  type QuestionBankItem,
  type GenerateQuestionsResult,
  type MatchingOption,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";

type SourceMode = "auto" | "bank";
type Difficulty = "easy" | "medium" | "hard";
type PartialCredit = "proportional" | "all_or_nothing";

const SOURCE_LABEL: Record<SourceMode, string> = {
  auto: "Auto (AI-generated)",
  bank: "Bank (curated only)",
};

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : "Something went wrong. Try again.";
}

export default function LdSimulationsPage() {
  const [selectedProfileId, setSelectedProfileId] = useState<number | null>(null);
  const [editingProfile, setEditingProfile] = useState<AssessmentProfile | null>(null);
  const [creatingProfile, setCreatingProfile] = useState(false);

  const profilesQ = useListAssessmentProfiles();
  // Simulations page shows only simulation-category profiles. A profile is
  // exactly one category — MCQ profiles live on the separate MCQs page.
  const profiles = (profilesQ.data ?? []).filter(
    (p) => p.assessmentCategory === "simulation",
  );
  const selectedProfile =
    profiles.find((p) => p.id === selectedProfileId) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
            <Boxes className="h-6 w-6 text-violet-500" />
            Simulations
          </h1>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            Author and AI-generate interactive simulation tasks (starting with
            matching exercises), group them into assessment profiles, and control
            how candidate screening simulations are sourced.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setCreatingProfile(true)}>
            <Plus className="h-4 w-4 mr-1.5" />
            New profile
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6">
        <aside className="space-y-3">
          <h2 className="text-sm font-medium text-muted-foreground px-1">
            Simulation profiles
          </h2>
          {profilesQ.isLoading ? (
            <div className="flex items-center justify-center py-10 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : profiles.length === 0 ? (
            <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
              No profiles yet. Create one to start building simulations.
            </div>
          ) : (
            <ul className="space-y-2">
              {profiles.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedProfileId(p.id)}
                    className={`w-full text-left rounded-lg border p-3 transition hover:bg-muted/40 ${
                      p.id === selectedProfileId
                        ? "border-primary ring-1 ring-primary"
                        : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium truncate">
                        {p.name}
                      </span>
                      {!p.isActive && (
                        <Badge variant="secondary" className="text-[10px]">
                          inactive
                        </Badge>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-2 flex-wrap">
                      <Badge variant="outline" className="text-[10px]">
                        {SOURCE_LABEL[p.sourceMode as SourceMode]}
                      </Badge>
                      <span className="text-[11px] text-muted-foreground">
                        {p.curatedApprovedCount} approved · {p.questionCount} per
                        simulation
                      </span>
                    </div>
                    {p.lowPool && p.sourceMode === "bank" && (
                      <div className="mt-1.5 flex items-center gap-1 text-[11px] text-amber-600">
                        <AlertTriangle className="h-3 w-3" />
                        Thin pool — simulations will be AI-topped up.
                      </div>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <section className="min-w-0">
          {selectedProfile ? (
            <ProfileWorkspace
              profile={selectedProfile}
              onEdit={() => setEditingProfile(selectedProfile)}
              onDeleted={() => setSelectedProfileId(null)}
            />
          ) : (
            <div className="rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground">
              <BookOpen className="h-8 w-8 mx-auto mb-3 opacity-50" />
              Select a profile to manage its simulations or run AI generation.
            </div>
          )}
        </section>
      </div>

      {(creatingProfile || editingProfile) && (
        <ProfileDialog
          existing={editingProfile}
          onClose={() => {
            setCreatingProfile(false);
            setEditingProfile(null);
          }}
          onSaved={(id) => {
            setCreatingProfile(false);
            setEditingProfile(null);
            if (id) setSelectedProfileId(id);
          }}
        />
      )}
    </div>
  );
}

function ProfileWorkspace({
  profile,
  onEdit,
  onDeleted,
}: {
  profile: AssessmentProfile;
  onEdit: () => void;
  onDeleted: () => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const del = useDeleteAssessmentProfile();

  const remove = async () => {
    if (!window.confirm(`Delete profile "${profile.name}"? Simulations are kept in the bank.`)) {
      return;
    }
    try {
      await del.mutateAsync({ id: profile.id });
      await queryClient.invalidateQueries({
        queryKey: getListAssessmentProfilesQueryKey(),
      });
      toast({ title: "Profile deleted" });
      onDeleted();
    } catch (err) {
      toast({ title: "Couldn't delete", description: errMsg(err), variant: "destructive" });
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border bg-card p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold truncate">{profile.name}</h2>
            {profile.description && (
              <p className="text-sm text-muted-foreground mt-0.5">
                {profile.description}
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge variant="outline">{SOURCE_LABEL[profile.sourceMode as SourceMode]}</Badge>
              <Badge variant="secondary">{profile.questionCount} tasks / simulation</Badge>
              <Badge variant="secondary">pass ≥ {profile.passScore}%</Badge>
              {profile.skills.map((s) => (
                <Badge key={s} variant="outline" className="text-[10px]">
                  {s}
                </Badge>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            <Button variant="ghost" size="sm" onClick={onEdit}>
              <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={remove}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>

      <Tabs defaultValue="bank">
        <TabsList>
          <TabsTrigger value="bank">Simulations</TabsTrigger>
          <TabsTrigger value="generate">AI Generate</TabsTrigger>
        </TabsList>
        <TabsContent value="bank" className="mt-4">
          <BankTab profile={profile} />
        </TabsContent>
        <TabsContent value="generate" className="mt-4">
          <GenerateTab profile={profile} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

const STATUS_TONE: Record<string, string> = {
  draft: "bg-muted text-foreground",
  in_review: "bg-amber-100 text-amber-800",
  approved: "bg-emerald-100 text-emerald-800",
  archived: "bg-rose-100 text-rose-800",
};

function BankTab({ profile }: { profile: AssessmentProfile }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [authoring, setAuthoring] = useState(false);
  const [editingItem, setEditingItem] = useState<QuestionBankItem | null>(null);

  const itemsQ = useListQuestionBankItems({ profileId: profile.id });
  const curatedQ = useListProfileItems(profile.id);
  const bulk = useBulkSetQuestionStatus();
  const setCuration = useSetProfileItems();

  const allItems = itemsQ.data ?? [];
  const curatedIds = useMemo(
    () => new Set((curatedQ.data ?? []).map((i) => i.id)),
    [curatedQ.data],
  );

  const items = allItems.filter((it) => {
    if (statusFilter !== "all" && it.status !== statusFilter) return false;
    if (search.trim()) {
      const hay = `${it.question} ${it.payload?.prompt ?? ""}`.toLowerCase();
      if (!hay.includes(search.toLowerCase())) return false;
    }
    return true;
  });

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: getListQuestionBankItemsQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getListProfileItemsQueryKey(profile.id) }),
      queryClient.invalidateQueries({ queryKey: getListAssessmentProfilesQueryKey() }),
    ]);
  };

  const toggle = (id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const bulkStatus = async (status: "approved" | "archived" | "in_review") => {
    if (selected.size === 0) return;
    try {
      await bulk.mutateAsync({ data: { ids: Array.from(selected), status } });
      await refresh();
      setSelected(new Set());
      toast({ title: `Marked ${status.replace("_", " ")}` });
    } catch (err) {
      toast({ title: "Bulk action failed", description: errMsg(err), variant: "destructive" });
    }
  };

  const toggleCuration = async (item: QuestionBankItem) => {
    const next = new Set(curatedIds);
    if (next.has(item.id)) next.delete(item.id);
    else next.add(item.id);
    try {
      await setCuration.mutateAsync({
        id: profile.id,
        data: { itemIds: Array.from(next) },
      });
      await refresh();
    } catch (err) {
      toast({ title: "Couldn't update curation", description: errMsg(err), variant: "destructive" });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[160px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="draft">Draft</SelectItem>
            <SelectItem value="in_review">In review</SelectItem>
            <SelectItem value="approved">Approved</SelectItem>
            <SelectItem value="archived">Archived</SelectItem>
          </SelectContent>
        </Select>
        <Input
          placeholder="Search simulations…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
        <div className="ml-auto flex items-center gap-2">
          {selected.size > 0 && (
            <>
              <span className="text-xs text-muted-foreground">
                {selected.size} selected
              </span>
              <Button size="sm" variant="outline" onClick={() => bulkStatus("approved")}>
                Approve
              </Button>
              <Button size="sm" variant="outline" onClick={() => bulkStatus("archived")}>
                Archive
              </Button>
            </>
          )}
          <Button size="sm" onClick={() => setAuthoring(true)}>
            <Plus className="h-4 w-4 mr-1" /> Author
          </Button>
        </div>
      </div>

      {profile.sourceMode === "auto" && (
        <div className="flex items-start gap-2 rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800">
          <Info className="h-4 w-4 mt-0.5 flex-shrink-0" />
          <span>
            This profile’s source is <strong>Auto (AI-generated)</strong> — live
            candidate simulations are generated fresh each time and won’t draw from
            this bank. Approving tasks here has no effect until you switch the source
            to <strong>Bank</strong> (via Edit).
          </span>
        </div>
      )}

      {profile.sourceMode === "bank" && profile.lowPool && (
        <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <AlertTriangle className="h-4 w-4" />
          This profile has fewer than {profile.questionCount} approved & curated
          tasks. Live simulations will be topped up with AI tasks until the pool is
          filled.
        </div>
      )}

      {itemsQ.isLoading ? (
        <div className="flex items-center justify-center py-10 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-md border border-dashed p-10 text-center text-sm text-muted-foreground">
          No simulations match. Author one or generate with AI.
        </div>
      ) : (
        <ul className="space-y-2">
          {items.map((it) => (
            <li key={it.id} className="rounded-lg border p-3 hover:bg-muted/30">
              <div className="flex items-start gap-3">
                <Checkbox
                  checked={selected.has(it.id)}
                  onCheckedChange={() => toggle(it.id)}
                  className="mt-1"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">
                    {it.payload?.prompt || it.question || "Matching task"}
                  </div>
                  <MatchingSummary item={it} />
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className="text-[10px]">
                      matching
                    </Badge>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded ${
                        STATUS_TONE[it.status] ?? "bg-muted"
                      }`}
                    >
                      {it.status.replace("_", " ")}
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      {it.difficulty}
                    </Badge>
                    {it.skill && (
                      <Badge variant="outline" className="text-[10px]">
                        {it.skill}
                      </Badge>
                    )}
                    <Badge variant="secondary" className="text-[10px]">
                      {it.source}
                    </Badge>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2"
                    onClick={() => setEditingItem(it)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer">
                    <Checkbox
                      checked={curatedIds.has(it.id)}
                      disabled={it.status !== "approved" && !curatedIds.has(it.id)}
                      onCheckedChange={() => toggleCuration(it)}
                    />
                    in profile
                  </label>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {(authoring || editingItem) && (
        <ItemDialog
          profileId={profile.id}
          existing={editingItem}
          onClose={() => {
            setAuthoring(false);
            setEditingItem(null);
          }}
          onSaved={async () => {
            setAuthoring(false);
            setEditingItem(null);
            await refresh();
          }}
        />
      )}
    </div>
  );
}

function MatchingSummary({ item }: { item: QuestionBankItem }) {
  const left = item.payload?.left ?? [];
  const right = item.payload?.right ?? [];
  const pairs = item.answerKey?.pairs ?? [];
  const rightById = new Map(right.map((r) => [r.id, r.label]));
  const pairByLeft = new Map(pairs.map((p) => [p.leftId, p.rightId]));
  return (
    <ol className="mt-1 space-y-0.5">
      {left.map((l) => {
        const rid = pairByLeft.get(l.id);
        const rLabel = rid ? rightById.get(rid) : undefined;
        return (
          <li key={l.id} className="text-xs text-muted-foreground">
            {l.label}
            {rLabel ? (
              <span className="text-emerald-700 font-medium"> → {rLabel}</span>
            ) : (
              <span className="text-rose-600"> → (unmatched)</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

type EditableLeft = { id: string; label: string; rightId: string };

function ItemDialog({
  profileId,
  existing,
  onClose,
  onSaved,
}: {
  profileId: number;
  existing: QuestionBankItem | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!existing;
  const { toast } = useToast();
  const create = useCreateQuestionBankItem();
  const update = useUpdateQuestionBankItem();

  const initialRight: MatchingOption[] =
    existing?.payload?.right && existing.payload.right.length > 0
      ? existing.payload.right
      : [
          { id: "r1", label: "" },
          { id: "r2", label: "" },
        ];
  const pairByLeft = new Map(
    (existing?.answerKey?.pairs ?? []).map((p) => [p.leftId, p.rightId]),
  );
  const initialLeft: EditableLeft[] =
    existing?.payload?.left && existing.payload.left.length > 0
      ? existing.payload.left.map((l) => ({
          id: l.id,
          label: l.label,
          rightId: pairByLeft.get(l.id) ?? "",
        }))
      : [
          { id: "l1", label: "", rightId: "" },
          { id: "l2", label: "", rightId: "" },
        ];

  const [prompt, setPrompt] = useState(existing?.payload?.prompt ?? "");
  const [left, setLeft] = useState<EditableLeft[]>(initialLeft);
  const [right, setRight] = useState<MatchingOption[]>(initialRight);
  const [partialCredit, setPartialCredit] = useState<PartialCredit>(
    (existing?.answerKey?.partialCredit as PartialCredit) ?? "proportional",
  );
  const [skill, setSkill] = useState(existing?.skill ?? "");
  const [difficulty, setDifficulty] = useState<Difficulty>(
    (existing?.difficulty as Difficulty) ?? "medium",
  );
  const pending = create.isPending || update.isPending;

  const nextId = (prefix: string, list: { id: string }[]) => {
    let n = list.length + 1;
    while (list.some((x) => x.id === `${prefix}${n}`)) n += 1;
    return `${prefix}${n}`;
  };

  const addLeft = () =>
    setLeft((prev) => [...prev, { id: nextId("l", prev), label: "", rightId: "" }]);
  const removeLeft = (id: string) =>
    setLeft((prev) => prev.filter((l) => l.id !== id));
  const setLeftLabel = (id: string, label: string) =>
    setLeft((prev) => prev.map((l) => (l.id === id ? { ...l, label } : l)));
  const setLeftMatch = (id: string, rightId: string) =>
    setLeft((prev) => prev.map((l) => (l.id === id ? { ...l, rightId } : l)));

  const addRight = () =>
    setRight((prev) => [...prev, { id: nextId("r", prev), label: "" }]);
  const removeRight = (id: string) => {
    setRight((prev) => prev.filter((r) => r.id !== id));
    setLeft((prev) =>
      prev.map((l) => (l.rightId === id ? { ...l, rightId: "" } : l)),
    );
  };
  const setRightLabel = (id: string, label: string) =>
    setRight((prev) => prev.map((r) => (r.id === id ? { ...r, label } : r)));

  const save = async () => {
    const cleanLeft = left
      .map((l) => ({ ...l, label: l.label.trim() }))
      .filter((l) => l.label);
    const cleanRight = right
      .map((r) => ({ ...r, label: r.label.trim() }))
      .filter((r) => r.label);
    if (!prompt.trim()) {
      toast({ title: "A prompt is required.", variant: "destructive" });
      return;
    }
    if (cleanLeft.length < 2 || cleanRight.length < 2) {
      toast({
        title: "Add at least two items on each side.",
        variant: "destructive",
      });
      return;
    }
    const rightIds = new Set(cleanRight.map((r) => r.id));
    if (cleanLeft.some((l) => !l.rightId || !rightIds.has(l.rightId))) {
      toast({
        title: "Every left item needs a valid match.",
        variant: "destructive",
      });
      return;
    }
    const payload = {
      prompt: prompt.trim(),
      left: cleanLeft.map((l) => ({ id: l.id, label: l.label })),
      right: cleanRight.map((r) => ({ id: r.id, label: r.label })),
    };
    const answerKey = {
      pairs: cleanLeft.map((l) => ({ leftId: l.id, rightId: l.rightId })),
      partialCredit,
    };
    try {
      if (isEdit) {
        await update.mutateAsync({
          id: existing!.id,
          data: { itemType: "matching", payload, answerKey, skill, difficulty },
        });
      } else {
        await create.mutateAsync({
          data: {
            profileId,
            itemType: "matching",
            payload,
            answerKey,
            skill,
            difficulty,
          },
        });
      }
      toast({ title: isEdit ? "Simulation updated" : "Simulation added" });
      onSaved();
    } catch (err) {
      toast({ title: "Couldn't save", description: errMsg(err), variant: "destructive" });
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Edit matching task" : "Author matching task"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Prompt</Label>
            <Textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={2}
              placeholder="e.g. Match each tool to the task it is best suited for."
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Right-side options</Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={addRight}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add
                </Button>
              </div>
              {right.map((r) => (
                <div key={r.id} className="flex items-center gap-2">
                  <Input
                    value={r.label}
                    onChange={(e) => setRightLabel(r.id, e.target.value)}
                    placeholder="Match option"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 flex-shrink-0 text-muted-foreground hover:text-destructive"
                    onClick={() => removeRight(r.id)}
                    aria-label="Remove option"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <p className="text-[11px] text-muted-foreground">
                These are the choices candidates drag/select to match each prompt
                item.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Left items &amp; correct match</Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={addLeft}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add
                </Button>
              </div>
              {left.map((l) => (
                <div key={l.id} className="space-y-1 rounded-md border p-2">
                  <div className="flex items-center gap-2">
                    <Input
                      value={l.label}
                      onChange={(e) => setLeftLabel(l.id, e.target.value)}
                      placeholder="Prompt item"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 flex-shrink-0 text-muted-foreground hover:text-destructive"
                      onClick={() => removeLeft(l.id)}
                      aria-label="Remove item"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                  <Select
                    value={l.rightId}
                    onValueChange={(v) => setLeftMatch(l.id, v)}
                  >
                    <SelectTrigger className="h-8">
                      <SelectValue placeholder="Correct match…" />
                    </SelectTrigger>
                    <SelectContent>
                      {right
                        .filter((r) => r.label.trim())
                        .map((r) => (
                          <SelectItem key={r.id} value={r.id}>
                            {r.label}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>Grading</Label>
              <Select
                value={partialCredit}
                onValueChange={(v) => setPartialCredit(v as PartialCredit)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="proportional">Partial credit</SelectItem>
                  <SelectItem value="all_or_nothing">All or nothing</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Skill / topic</Label>
              <Input value={skill} onChange={(e) => setSkill(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Difficulty</Label>
              <Select value={difficulty} onValueChange={(v) => setDifficulty(v as Difficulty)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="easy">Easy</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="hard">Hard</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={pending}>
            {pending && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
            {isEdit ? "Save" : "Add"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function GenerateTab({ profile }: { profile: AssessmentProfile }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const generate = useGenerateQuestionBankItems();
  const [count, setCount] = useState(5);
  const [difficulty, setDifficulty] = useState<Difficulty | "mixed">("mixed");
  const [jobTitle, setJobTitle] = useState("");
  const [result, setResult] = useState<GenerateQuestionsResult | null>(null);

  const run = async () => {
    try {
      const res = await generate.mutateAsync({
        data: {
          profileId: profile.id,
          itemType: "matching",
          skills: profile.skills,
          jobTitle: jobTitle.trim() || undefined,
          count,
          difficulty: difficulty === "mixed" ? undefined : difficulty,
        },
      });
      setResult(res);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListQuestionBankItemsQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getListAssessmentProfilesQueryKey() }),
      ]);
      toast({
        title: `Generated ${res.created} task${res.created === 1 ? "" : "s"}`,
        description:
          res.duplicatesSkipped > 0
            ? `${res.duplicatesSkipped} duplicate(s) skipped.`
            : "Review and approve them in the Simulations tab.",
      });
    } catch (err) {
      toast({ title: "Generation failed", description: errMsg(err), variant: "destructive" });
    }
  };

  return (
    <div className="rounded-xl border bg-card p-5 space-y-4">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-primary" />
        <h3 className="text-sm font-semibold">Generate matching tasks with AI</h3>
      </div>
      <p className="text-xs text-muted-foreground max-w-2xl">
        New tasks land in the review queue (status “in review”) so you can vet them
        before approving. Skills are taken from this profile
        {profile.skills.length > 0 ? `: ${profile.skills.join(", ")}` : ""}.
      </p>
      {profile.sourceMode === "auto" && (
        <div className="flex items-start gap-2 rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800">
          <Info className="h-4 w-4 mt-0.5 flex-shrink-0" />
          <span>
            This profile’s source is <strong>Auto (AI-generated)</strong>, so live
            candidate simulations are generated fresh each time and won’t use this
            bank. Tasks you build here are saved for later — switch the source to{" "}
            <strong>Bank</strong> (via Edit) to actually use them in simulations.
          </span>
        </div>
      )}
      <div className="flex flex-wrap gap-3 items-end">
        <div className="space-y-1.5">
          <Label>How many</Label>
          <Input
            type="number"
            min={1}
            max={20}
            value={count}
            onChange={(e) => setCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
            className="w-24"
          />
        </div>
        <div className="space-y-1.5">
          <Label>Difficulty</Label>
          <Select value={difficulty} onValueChange={(v) => setDifficulty(v as Difficulty | "mixed")}>
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="mixed">Mixed</SelectItem>
              <SelectItem value="easy">Easy</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="hard">Hard</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5 flex-1 min-w-[200px]">
          <Label>Job title (optional context)</Label>
          <Input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
        </div>
        <Button onClick={run} disabled={generate.isPending}>
          {generate.isPending && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
          Generate
        </Button>
      </div>
      {result && (
        <div className="rounded-md border bg-muted/30 p-3 text-xs">
          Requested {result.requested} · generated {result.generated} · created{" "}
          {result.created} · duplicates skipped {result.duplicatesSkipped}. Head to
          the Simulations tab (filter “In review”) to approve them.
        </div>
      )}
    </div>
  );
}

function ProfileDialog({
  existing,
  onClose,
  onSaved,
}: {
  existing: AssessmentProfile | null;
  onClose: () => void;
  onSaved: (id: number | null) => void;
}) {
  const isEdit = !!existing;
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const create = useCreateAssessmentProfile();
  const update = useUpdateAssessmentProfile();
  const [name, setName] = useState(existing?.name ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [skills, setSkills] = useState<string[]>(existing?.skills ?? []);
  const [skillInput, setSkillInput] = useState("");
  const [suggesting, setSuggesting] = useState(false);
  const [sourceMode, setSourceMode] = useState<SourceMode>(
    (existing?.sourceMode as SourceMode) ?? "auto",
  );

  const addSkills = (raw: string) => {
    const parts = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    setSkills((prev) => {
      const next = [...prev];
      for (const p of parts) {
        if (!next.some((e) => e.toLowerCase() === p.toLowerCase())) next.push(p);
      }
      return next;
    });
  };

  const removeSkill = (skill: string) =>
    setSkills((prev) => prev.filter((s) => s !== skill));

  const suggestSkills = async () => {
    if (!name.trim()) {
      toast({
        title: "Enter a profile name first — suggestions are based on it.",
        variant: "destructive",
      });
      return;
    }
    setSuggesting(true);
    try {
      const data = await customFetch<{ skills?: string[] }>(
        "/api/ld/assessment-profiles/suggest-skills",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: name.trim(), existingSkills: skills }),
        },
      );
      const fresh: string[] = [];
      for (const raw of data.skills ?? []) {
        const s = raw.trim();
        if (!s) continue;
        const dup =
          skills.some((e) => e.toLowerCase() === s.toLowerCase()) ||
          fresh.some((e) => e.toLowerCase() === s.toLowerCase());
        if (!dup) fresh.push(s);
      }
      if (fresh.length === 0) {
        toast({ title: "No new skills to add." });
      } else {
        setSkills((prev) => [...prev, ...fresh]);
        toast({ title: `Added ${fresh.length} suggested skill${fresh.length > 1 ? "s" : ""}.` });
      }
    } catch (err) {
      toast({
        title: "Couldn't get suggestions",
        description: errMsg(err),
        variant: "destructive",
      });
    } finally {
      setSuggesting(false);
    }
  };
  const [questionCount, setQuestionCount] = useState(existing?.questionCount ?? 5);
  const [passScore, setPassScore] = useState(existing?.passScore ?? 60);
  const [isActive, setIsActive] = useState(existing?.isActive ?? true);
  const mix = existing?.difficultyMix ?? {};
  const [easy, setEasy] = useState(Number(mix.easy ?? 0));
  const [medium, setMedium] = useState(Number(mix.medium ?? 0));
  const [hard, setHard] = useState(Number(mix.hard ?? 0));
  const pending = create.isPending || update.isPending;

  const save = async () => {
    if (!name.trim()) {
      toast({ title: "A profile name is required.", variant: "destructive" });
      return;
    }
    const pendingSkills = skillInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedSkills = [...skills];
    for (const p of pendingSkills) {
      if (!parsedSkills.some((e) => e.toLowerCase() === p.toLowerCase())) {
        parsedSkills.push(p);
      }
    }
    if (parsedSkills.length === 0) {
      toast({
        title: "Add at least one skill or topic — it's used to generate tasks.",
        variant: "destructive",
      });
      return;
    }
    const difficultyMix: Record<string, number> = {};
    if (easy > 0) difficultyMix.easy = easy;
    if (medium > 0) difficultyMix.medium = medium;
    if (hard > 0) difficultyMix.hard = hard;
    const data = {
      name: name.trim(),
      description: description.trim(),
      assessmentCategory: "simulation" as const,
      skills: parsedSkills,
      sourceMode,
      questionCount,
      passScore,
      difficultyMix,
      isActive,
    };
    try {
      let id: number | null = existing?.id ?? null;
      if (isEdit) {
        await update.mutateAsync({ id: existing!.id, data });
      } else {
        const created = await create.mutateAsync({ data });
        id = created.id;
      }
      await queryClient.invalidateQueries({
        queryKey: getListAssessmentProfilesQueryKey(),
      });
      toast({ title: isEdit ? "Profile updated" : "Profile created" });
      onSaved(id);
    } catch (err) {
      toast({ title: "Couldn't save", description: errMsg(err), variant: "destructive" });
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit profile" : "New profile"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>
              Name <span className="text-destructive">*</span>
            </Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Frontend Engineer Simulation"
            />
          </div>
          <div className="space-y-1.5">
            <Label>
              Description{" "}
              <span className="text-muted-foreground font-normal">(optional)</span>
            </Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="e.g. Hands-on matching tasks for mid-level frontend candidates"
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label>
                Skills / topics <span className="text-destructive">*</span>
              </Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={suggestSkills}
                disabled={suggesting}
              >
                {suggesting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Suggest skills
              </Button>
            </div>
            {skills.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {skills.map((s) => (
                  <Badge key={s} variant="secondary" className="gap-1 pr-1">
                    {s}
                    <button
                      type="button"
                      onClick={() => removeSkill(s)}
                      className="rounded-sm opacity-60 hover:opacity-100"
                      aria-label={`Remove ${s}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}
            <Input
              value={skillInput}
              onChange={(e) => setSkillInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  addSkills(skillInput);
                  setSkillInput("");
                } else if (
                  e.key === "Backspace" &&
                  skillInput === "" &&
                  skills.length > 0
                ) {
                  removeSkill(skills[skills.length - 1]);
                }
              }}
              onBlur={() => {
                if (skillInput.trim()) {
                  addSkills(skillInput);
                  setSkillInput("");
                }
              }}
              placeholder="Type a skill and press Enter — e.g. JavaScript"
            />
            <p className="text-[11px] text-muted-foreground">
              Used to generate and tag tasks — add at least one. Press Enter or
              comma to add; click × to remove.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>Source mode</Label>
              <Select value={sourceMode} onValueChange={(v) => setSourceMode(v as SourceMode)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto</SelectItem>
                  <SelectItem value="bank">Bank</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Tasks / simulation</Label>
              <Input
                type="number"
                min={1}
                max={50}
                value={questionCount}
                onChange={(e) =>
                  setQuestionCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Pass score %</Label>
              <Input
                type="number"
                min={0}
                max={100}
                value={passScore}
                onChange={(e) =>
                  setPassScore(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
                }
              />
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground -mt-1">
            Source mode: where simulation tasks come from — Auto (AI generates fresh
            each time) or Bank (your approved tasks, AI tops up only if short).
          </p>
          <div className="space-y-1.5">
            <Label>Difficulty mix (optional)</Label>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <span className="text-[11px] text-muted-foreground">Easy</span>
                <Input
                  type="number"
                  min={0}
                  value={easy}
                  onChange={(e) => setEasy(Math.max(0, Number(e.target.value) || 0))}
                />
              </div>
              <div>
                <span className="text-[11px] text-muted-foreground">Medium</span>
                <Input
                  type="number"
                  min={0}
                  value={medium}
                  onChange={(e) => setMedium(Math.max(0, Number(e.target.value) || 0))}
                />
              </div>
              <div>
                <span className="text-[11px] text-muted-foreground">Hard</span>
                <Input
                  type="number"
                  min={0}
                  value={hard}
                  onChange={(e) => setHard(Math.max(0, Number(e.target.value) || 0))}
                />
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Target Easy/Medium/Hard split for every simulation — applied whether
              tasks are AI-generated (Auto) or drawn from your bank (Bank). The ratio
              is scaled automatically to your simulation length. Leave all at 0 for
              no preference.
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={isActive}
              onCheckedChange={(c) => setIsActive(c === true)}
            />
            Active
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={pending}>
            {pending && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
            {isEdit ? "Save" : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
