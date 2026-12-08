/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useMemo, useState } from "react";
import { Icon } from "@/components/icon";
import { type ToastState } from "@/components/toast";
import {
  submitDayLink,
  deleteMyDaySubmission,
} from "@/app/student/campaigns/actions";
import { extractSubmissionLinks } from "@/lib/proof-links";

type Row = any;
type Links = { driveUrl?: string | null; docUrl?: string | null; postUrl?: string | null };

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short" });
}

function toUrl(val?: string | null) {
  if (!val) return "";
  const s = val.trim();
  if (!s) return "";
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
}

function initials(name?: string | null) {
  return (name || "S")
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

const LINK_META = [
  { key: "driveUrl" as const, label: "Drive", icon: "folder_shared", tone: "text-emerald-700 border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60" },
  { key: "docUrl" as const, label: "Docs", icon: "description", tone: "text-blue-700 border-blue-200 bg-blue-50 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800/60" },
  { key: "postUrl" as const, label: "Post", icon: "public", tone: "text-purple-700 border-purple-200 bg-purple-50 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800/60" },
];

/** Small Drive / Docs / Post link pills. `iconOnly` gives the tightest version for collapsed rows. */
function LinkPills({ links, iconOnly = false }: { links: Links; iconOnly?: boolean }) {
  const present = LINK_META.filter((m) => links[m.key]);
  if (present.length === 0) return null;
  return (
    <span className={`inline-flex items-center gap-1 ${iconOnly ? "flex-nowrap shrink-0" : "flex-wrap"}`}>
      {present.map((m) => (
        <a
          key={m.key}
          href={toUrl(links[m.key])}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          title={`Open ${m.label} link`}
          className={`inline-flex items-center gap-0.5 rounded border font-bold hover:underline ${m.tone} ${
            iconOnly ? "h-5 w-5 justify-center" : "px-1.5 py-0.5 text-[10px]"
          }`}
        >
          <Icon name={m.icon} className="!text-[14px] leading-none" />
          {!iconOnly && <span>{m.label}</span>}
        </a>
      ))}
    </span>
  );
}

const BRIEF_META = [
  { key: "source_link", label: "Brief", icon: "description", tone: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300" },
  { key: "research_note", label: "ChatGPT", icon: "smart_toy", tone: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" },
  { key: "image_headline", label: "Assets", icon: "folder_open", tone: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" },
];

function BriefPills({ day, iconOnly = false }: { day: Row; iconOnly?: boolean }) {
  const present = BRIEF_META.filter((m) => day[m.key]);
  if (present.length === 0) return null;
  return (
    <span className={`inline-flex items-center gap-1 ${iconOnly ? "flex-nowrap shrink-0" : "flex-wrap"}`}>
      {present.map((m) => (
        <a
          key={m.key}
          href={toUrl(day[m.key])}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          title={`Open ${m.label}`}
          className={`inline-flex items-center gap-0.5 rounded font-bold hover:underline ${m.tone} ${
            iconOnly ? "h-5 w-5 justify-center" : "px-1.5 py-0.5 text-[10px]"
          }`}
        >
          <Icon name={m.icon} className="!text-[14px] leading-none" />
          {!iconOnly && <span>{m.label} ↗</span>}
        </a>
      ))}
    </span>
  );
}

export function StudentSheetView({
  campaign,
  days,
  submissions,
  members,
  currentUserId,
  onReload,
  setToast,
}: {
  campaign: Row;
  days: Row[];
  submissions: Row[];
  members: Row[];
  currentUserId: string;
  onReload: () => Promise<void>;
  setToast: (toast: ToastState) => void;
}) {
  const [selectedWeek, setSelectedWeek] = useState<number | "all">(1);
  const [activeDayDetail, setActiveDayDetail] = useState<Row | null>(null);
  const [quickInputDayId, setQuickInputDayId] = useState<string | null>(null);
  const [quickDriveUrl, setQuickDriveUrl] = useState("");
  const [quickDocUrl, setQuickDocUrl] = useState("");
  const [quickPostUrl, setQuickPostUrl] = useState("");
  const [quickNote, setQuickNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingDayId, setDeletingDayId] = useState<string | null>(null);
  // Teacher/admin review comment being read in the popup.
  const [feedbackView, setFeedbackView] = useState<{ day: Row; sub: Row } | null>(null);
  const [mobileMode, setMobileMode] = useState<"cards" | "grid">("cards");
  const [showCollaborators, setShowCollaborators] = useState(false);
  // Per-row expand state. Rows not in the map fall back to the default (only the focus day open).
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});
  // Per-row "show all teammates" state.
  const [peersOpen, setPeersOpen] = useState<Record<string, boolean>>({});

  // Group days into weeks (Days 1-7 = Week 1, 8-14 = Week 2, etc.)
  const weeks = useMemo(() => {
    const map: Record<number, Row[]> = {};
    for (const day of days) {
      const w = Math.ceil(day.day_number / 7) || 1;
      if (!map[w]) map[w] = [];
      map[w].push(day);
    }
    return map;
  }, [days]);

  const weekNumbers = useMemo(() => {
    return Object.keys(weeks)
      .map(Number)
      .sort((a, b) => a - b);
  }, [weeks]);

  const activeWeekNumber = useMemo(() => {
    if (selectedWeek === "all") return "all";
    if (weeks[selectedWeek]) return selectedWeek;
    return weekNumbers[0] ?? "all";
  }, [selectedWeek, weeks, weekNumbers]);

  const displayedDays = useMemo(() => {
    if (activeWeekNumber === "all") return days;
    return weeks[activeWeekNumber] ?? [];
  }, [activeWeekNumber, days, weeks]);

  // Map of submissions by day_id
  const submissionsByDay = useMemo(() => {
    const map: Record<string, { mySubmission: Row | null; peerSubmissions: Row[]; winner: Row | null }> = {};
    for (const day of days) {
      const daySubs = submissions.filter((s) => s.day_id === day.id);
      const mySub = daySubs.find((s) => s.student_id === currentUserId) ?? null;
      const peers = daySubs.filter((s) => s.student_id !== currentUserId);
      const winner = daySubs.find((s) => s.is_selected || s.status === "selected") ?? null;
      map[day.id] = { mySubmission: mySub, peerSubmissions: peers, winner };
    }
    return map;
  }, [days, submissions, currentUserId]);

  // The day that opens by default: today, otherwise the first day I have not submitted.
  const focusDayId = useMemo(() => {
    const today = todayIso();
    const todayMatch = displayedDays.find((d) => d.post_date === today);
    if (todayMatch) return todayMatch.id as string;
    const pending = displayedDays.find((d) => !submissionsByDay[d.id]?.mySubmission);
    return (pending?.id as string) ?? null;
  }, [displayedDays, submissionsByDay]);

  const submittedCount = displayedDays.filter((d) => submissionsByDay[d.id]?.mySubmission).length;

  function isExpanded(dayId: string) {
    if (quickInputDayId === dayId) return true;
    return expandedMap[dayId] ?? dayId === focusDayId;
  }

  function toggleRow(dayId: string) {
    setExpandedMap((prev) => ({ ...prev, [dayId]: !isExpanded(dayId) }));
  }

  function setAllRows(open: boolean) {
    const next: Record<string, boolean> = {};
    for (const d of displayedDays) next[d.id] = open;
    setExpandedMap((prev) => ({ ...prev, ...next }));
  }

  const allExpanded = displayedDays.length > 0 && displayedDays.every((d) => isExpanded(d.id));

  function openForm(dayId: string, mySub: Row | null) {
    const links = extractSubmissionLinks(mySub);
    setQuickInputDayId(dayId);
    setQuickDriveUrl(mySub ? links.driveUrl || "" : "");
    setQuickDocUrl(mySub ? links.docUrl || "" : "");
    setQuickPostUrl(mySub ? links.postUrl || "" : "");
    setQuickNote(mySub?.note || "");
  }

  function closeForm() {
    setQuickInputDayId(null);
    setQuickDriveUrl("");
    setQuickDocUrl("");
    setQuickPostUrl("");
    setQuickNote("");
  }

  async function handleSaveQuickLink(dayId: string) {
    if (!quickDriveUrl.trim() && !quickDocUrl.trim() && !quickPostUrl.trim()) {
      setToast({ type: "error", message: "Please enter at least one link (Google Drive link or Google Docs link)." });
      return;
    }
    setSaving(true);
    const res = await submitDayLink(dayId, {
      driveUrl: quickDriveUrl.trim() || null,
      docUrl: quickDocUrl.trim() || null,
      postUrl: quickPostUrl.trim() || null,
      note: quickNote.trim() || null,
    });
    setSaving(false);
    if (!res.success) {
      setToast({ type: "error", message: res.error || "Could not save your links." });
      return;
    }
    closeForm();
    setToast({ type: "success", message: "Your links have been saved successfully!" });
    void onReload();
  }

  async function handleDeleteMyLink(dayId: string) {
    if (!confirm("Are you sure you want to remove your submitted link? You can paste an updated link afterwards.")) {
      return;
    }
    setDeletingDayId(dayId);
    const res = await deleteMyDaySubmission(dayId);
    setDeletingDayId(null);
    if (!res.success) {
      setToast({ type: "error", message: res.error || "Could not delete link." });
      return;
    }
    setToast({ type: "success", message: "Your link has been deleted." });
    void onReload();
  }

  // ---------- Shared render helpers (plain functions, not components, so inputs keep focus) ----------

  const inputClass =
    "w-full rounded-md border border-[#dadce0] dark:border-zinc-700 bg-surface-lowest px-2 py-1 text-xs text-on-surface outline-none focus:border-[#0F9D58]";

  function renderForm(dayId: string) {
    return (
      <div className="space-y-1.5 rounded-lg border border-[#0F9D58]/60 bg-surface-lowest p-2 shadow-sm" onClick={(e) => e.stopPropagation()}>
        <div className="grid gap-1.5 sm:grid-cols-2">
          <label className="block">
            <span className="flex items-center gap-1 text-[10px] font-bold text-on-surface mb-0.5">
              <Icon name="folder_shared" className="!text-xs text-emerald-600" /> Drive (Video / Files)
            </span>
            <input
              type="url"
              value={quickDriveUrl}
              onChange={(e) => setQuickDriveUrl(e.target.value)}
              placeholder="https://drive.google.com/..."
              className={inputClass}
              autoFocus
            />
          </label>
          <label className="block">
            <span className="flex items-center gap-1 text-[10px] font-bold text-on-surface mb-0.5">
              <Icon name="description" className="!text-xs text-blue-600" /> Docs (Content / Script)
            </span>
            <input
              type="url"
              value={quickDocUrl}
              onChange={(e) => setQuickDocUrl(e.target.value)}
              placeholder="https://docs.google.com/..."
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="flex items-center gap-1 text-[10px] font-bold text-on-surface-variant mb-0.5">
              <Icon name="public" className="!text-xs text-purple-600" /> Live Post <span className="font-normal">(optional)</span>
            </span>
            <input
              type="url"
              value={quickPostUrl}
              onChange={(e) => setQuickPostUrl(e.target.value)}
              placeholder="https://instagram.com/..."
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="block text-[10px] font-bold text-on-surface-variant mb-0.5">
              Note <span className="font-normal">(optional)</span>
            </span>
            <input
              type="text"
              value={quickNote}
              onChange={(e) => setQuickNote(e.target.value)}
              placeholder="Short note..."
              className={inputClass}
            />
          </label>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSaveQuickLink(dayId)}
            className="flex-1 inline-flex items-center justify-center gap-1 rounded-md bg-[#0F9D58] px-3 py-1 text-xs font-bold text-white hover:bg-[#0F9D58]/90 disabled:opacity-60"
          >
            <Icon name="save" className="!text-xs" /> {saving ? "Saving…" : "Save Links"}
          </button>
          <button
            type="button"
            onClick={closeForm}
            className="rounded-md border border-outline-variant px-2.5 py-1 text-xs text-on-surface-variant hover:bg-surface-low"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  function renderStatusPill(mySub: Row | null, isMyWinner: boolean) {
    if (isMyWinner) {
      return (
        <span className="shrink-0 rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-black text-white">🏆 Winner</span>
      );
    }
    if (mySub) {
      return (
        <span className="shrink-0 inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-black text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
          <Icon name="check" className="!text-[11px]" /> Submitted
        </span>
      );
    }
    return (
      <span className="shrink-0 rounded-full bg-surface-container px-1.5 py-0.5 text-[10px] font-semibold text-on-surface-variant">
        Pending
      </span>
    );
  }

  /** "My submission" cell content, shared by desktop rows and mobile cards. */
  function renderMyCell(day: Row, mySub: Row | null, isMyWinner: boolean, expanded: boolean) {
    if (quickInputDayId === day.id) return renderForm(day.id);
    const myLinks = extractSubmissionLinks(mySub);

    if (!mySub) {
      return (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openForm(day.id, null);
          }}
          className={`inline-flex items-center gap-1 rounded-md border border-dashed border-[#0F9D58]/60 bg-[#0F9D58]/5 font-bold text-[#0F9D58] hover:bg-[#0F9D58]/10 transition-colors ${
            expanded ? "px-2.5 py-1.5 text-xs" : "px-2 py-0.5 text-[11px]"
          }`}
        >
          <Icon name="add_link" className="!text-sm" /> {expanded ? "Paste Drive & Docs Links" : "Add links"}
        </button>
      );
    }

    return (
      <div className={expanded ? "space-y-1" : ""}>
        <div className={`flex items-center gap-1.5 ${expanded ? "flex-wrap" : "flex-nowrap"}`}>
          {renderStatusPill(mySub, isMyWinner)}
          <LinkPills links={myLinks} iconOnly={!expanded} />
          <span className="ml-auto inline-flex items-center gap-0.5">
            {mySub.feedback && !expanded && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setFeedbackView({ day, sub: mySub });
                }}
                title="Your teacher left a comment — click to read"
                className="relative flex h-5 w-5 items-center justify-center rounded text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950"
              >
                <Icon name="mark_chat_unread" className="!text-[14px]" />
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openForm(day.id, mySub);
              }}
              title="Edit my links"
              className="flex h-5 w-5 items-center justify-center rounded text-on-surface-variant hover:text-[#0F9D58] hover:bg-surface-low"
            >
              <Icon name="edit" className="!text-[13px]" />
            </button>
            <button
              type="button"
              disabled={deletingDayId === day.id}
              onClick={(e) => {
                e.stopPropagation();
                void handleDeleteMyLink(day.id);
              }}
              title="Delete my submitted links"
              className="flex h-5 w-5 items-center justify-center rounded text-on-surface-variant hover:text-red-600 hover:bg-surface-low disabled:opacity-50"
            >
              <Icon name="delete" className="!text-[13px]" />
            </button>
          </span>
        </div>
        {expanded && mySub.note && (
          <p className="line-clamp-1 text-[10px] text-on-surface-variant italic" title={mySub.note}>
            Note: &ldquo;{mySub.note}&rdquo;
          </p>
        )}
        {expanded && mySub.feedback && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setFeedbackView({ day, sub: mySub });
            }}
            className="block w-full rounded-lg border border-sky-200 bg-sky-50 px-2 py-1.5 text-left text-[11px] text-sky-900 hover:border-sky-400 dark:border-sky-800/60 dark:bg-sky-950/40 dark:text-sky-100"
          >
            <span className="flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-sky-700 dark:text-sky-300">
              <Icon name="rate_review" className="!text-[12px]" /> Teacher&apos;s comment
            </span>
            <span className="line-clamp-3 whitespace-pre-wrap">{mySub.feedback}</span>
          </button>
        )}
      </div>
    );
  }

  function renderPeersCollapsed(peers: Row[]) {
    if (peers.length === 0) {
      return <span className="text-[11px] text-on-surface-variant/70 italic">None yet</span>;
    }
    return (
      <span className="inline-flex items-center gap-1.5">
        <span className="flex -space-x-1.5">
          {peers.slice(0, 4).map((p) => {
            const isWinner = p.is_selected || p.status === "selected";
            return (
              <span
                key={p.id}
                title={p.student?.full_name || "Teammate"}
                className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[8px] font-bold ring-2 ring-surface-lowest ${
                  isWinner ? "bg-amber-500 text-white" : "bg-surface-container text-on-surface"
                }`}
              >
                {initials(p.student?.full_name)}
              </span>
            );
          })}
        </span>
        <span className="text-[11px] font-semibold text-on-surface-variant">{peers.length} submitted</span>
      </span>
    );
  }

  function renderPeersExpanded(dayId: string, peers: Row[]) {
    if (peers.length === 0) {
      return <span className="text-[11px] text-on-surface-variant/70 italic">No peer submissions yet</span>;
    }
    const LIMIT = 4;
    const showAll = !!peersOpen[dayId];
    // Winner first so the benchmark is always visible.
    const sorted = [...peers].sort(
      (a, b) => Number(b.is_selected || b.status === "selected") - Number(a.is_selected || a.status === "selected"),
    );
    const visible = showAll ? sorted : sorted.slice(0, LIMIT);
    return (
      <div className="space-y-0.5">
        {visible.map((p) => {
          const isWinner = p.is_selected || p.status === "selected";
          return (
            <div
              key={p.id}
              className={`flex items-center gap-1.5 rounded px-1.5 py-0.5 ${
                isWinner ? "bg-amber-50 dark:bg-amber-950/30" : "hover:bg-surface-low"
              }`}
            >
              <span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-on-surface" title={p.student?.full_name || "Teammate"}>
                {isWinner && "⭐ "}
                {p.student?.full_name || "Teammate"}
              </span>
              <LinkPills links={extractSubmissionLinks(p)} iconOnly />
            </div>
          );
        })}
        {sorted.length > LIMIT && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPeersOpen((prev) => ({ ...prev, [dayId]: !showAll }));
            }}
            className="inline-flex items-center gap-0.5 px-1.5 text-[10px] font-bold text-primary hover:underline"
          >
            <Icon name={showAll ? "expand_less" : "expand_more"} className="!text-xs" />
            {showAll ? "Show less" : `+${sorted.length - LIMIT} more`}
          </button>
        )}
      </div>
    );
  }

  function renderWinner(winner: Row | null, expanded: boolean) {
    if (!winner) {
      return <span className="text-[11px] text-on-surface-variant/70 italic">Pending review</span>;
    }
    const links = extractSubmissionLinks(winner);
    if (!expanded) {
      return (
        <span className="flex items-center gap-1 min-w-0 whitespace-nowrap">
          <Icon name="emoji_events" className="!text-sm text-amber-500 shrink-0" />
          <span className="truncate text-[11px] font-bold text-on-surface min-w-0 flex-1" title={winner.student?.full_name || "Student"}>
            {winner.student?.full_name || "Student"}
          </span>
          <LinkPills links={links} iconOnly />
        </span>
      );
    }
    return (
      <div className="rounded-lg border border-amber-300 bg-amber-50/90 p-1.5 dark:border-amber-800 dark:bg-amber-950/40 space-y-1">
        <p className="flex items-center gap-1 text-[11px] font-bold text-on-surface">
          <Icon name="emoji_events" className="!text-sm text-amber-500" />
          <span className="truncate">{winner.student?.full_name || "Student"}</span>
        </p>
        <LinkPills links={links} />
        <p className="text-[10px] text-amber-800 dark:text-amber-300">Benchmark — follow this style!</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {/* SHEET CONTROL BAR: week tabs + progress + expand/collapse + collaborators, in one row */}
      <div className="overflow-hidden rounded-xl border border-[#dadce0] dark:border-zinc-800 bg-[#f0f3f4] dark:bg-zinc-800/60">
        <div className="flex flex-wrap items-center gap-1.5 px-1.5 py-1">
          <div className="flex items-center gap-0.5 overflow-x-auto hide-scrollbar min-w-0">
            {weekNumbers.map((wNum) => {
              const count = (weeks[wNum] ?? []).length;
              const startDay = (wNum - 1) * 7 + 1;
              const endDay = startDay + count - 1;
              const isSelected = activeWeekNumber === wNum;
              return (
                <button
                  key={wNum}
                  type="button"
                  onClick={() => setSelectedWeek(wNum)}
                  title={`Days ${startDay}–${endDay}`}
                  className={`flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold transition-all shrink-0 ${
                    isSelected
                      ? "bg-surface-lowest text-[#0F9D58] shadow-sm ring-1 ring-[#0F9D58]/40"
                      : "text-on-surface-variant hover:bg-surface-lowest/70 hover:text-on-surface"
                  }`}
                >
                  <Icon name="calendar_view_week" className="!text-xs" />
                  <span>W{wNum}</span>
                  <span className="hidden sm:inline font-normal opacity-80">· D{startDay}–{endDay}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setSelectedWeek("all")}
              className={`flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold transition-all shrink-0 ${
                activeWeekNumber === "all"
                  ? "bg-surface-lowest text-[#0F9D58] shadow-sm ring-1 ring-[#0F9D58]/40"
                  : "text-on-surface-variant hover:bg-surface-lowest/70 hover:text-on-surface"
              }`}
            >
              <Icon name="view_week" className="!text-xs" />
              <span>All ({days.length})</span>
            </button>
          </div>

          <div className="ml-auto flex items-center gap-1 shrink-0">
            <span
              className="hidden sm:inline-flex items-center gap-1 rounded-md bg-surface-lowest px-2 py-0.5 text-[11px] font-semibold text-on-surface-variant"
              title="Days you submitted in this view"
            >
              <Icon name="task_alt" className="!text-xs text-[#0F9D58]" />
              <strong className="text-on-surface">{submittedCount}</strong>/{displayedDays.length} done
            </span>

            {/* Mobile view toggle */}
            <div className="md:hidden flex items-center gap-0.5 bg-surface-lowest rounded-md p-0.5">
              {(["cards", "grid"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setMobileMode(mode)}
                  className={`px-1.5 py-0.5 text-[10px] font-bold rounded capitalize ${
                    mobileMode === mode ? "bg-[#0F9D58] text-white" : "text-on-surface-variant"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setAllRows(!allExpanded)}
              title={allExpanded ? "Collapse all rows to one line each" : "Expand all rows"}
              className="inline-flex items-center gap-1 rounded-md bg-surface-lowest px-2 py-0.5 text-[11px] font-bold text-on-surface-variant hover:text-[#0F9D58]"
            >
              <Icon name={allExpanded ? "unfold_less" : "unfold_more"} className="!text-sm" />
              <span className="hidden sm:inline">{allExpanded ? "Collapse all" : "Expand all"}</span>
            </button>

            {members.length > 0 && (
              <button
                type="button"
                onClick={() => setShowCollaborators(!showCollaborators)}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold transition ${
                  showCollaborators
                    ? "bg-[#0F9D58] text-white"
                    : "bg-surface-lowest text-on-surface-variant hover:text-[#0F9D58]"
                }`}
                title={showCollaborators ? "Hide team list" : "Show team list"}
              >
                <Icon name="groups" className="!text-xs" />
                <span>{members.length}</span>
                <Icon name={showCollaborators ? "expand_less" : "expand_more"} className="!text-xs" />
              </button>
            )}
          </div>
        </div>

        {showCollaborators && (
          <div className="flex flex-wrap items-center gap-1 px-2 py-1.5 border-t border-[#dadce0] dark:border-zinc-800 bg-surface-lowest">
            {members.map((m) => {
              const isMe = m.student_id === currentUserId;
              return (
                <span
                  key={m.student_id}
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    isMe ? "bg-[#0F9D58] text-white" : "border border-outline-variant/60 bg-surface-low text-on-surface"
                  }`}
                >
                  {m.student?.full_name || "Student"} {isMe && "(You)"}
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* MOBILE CARDS: collapsible, header line always visible */}
      {mobileMode === "cards" && (
        <div className="space-y-1.5 md:hidden">
          {displayedDays.length === 0 ? (
            <div className="rounded-xl border border-outline-variant bg-surface-lowest p-6 text-center text-xs text-on-surface-variant">
              No days planned in this week yet.
            </div>
          ) : (
            displayedDays.map((day) => {
              const isToday = day.post_date === todayIso();
              const dayData = submissionsByDay[day.id] || { mySubmission: null, peerSubmissions: [], winner: null };
              const mySub = dayData.mySubmission;
              const isMyWinner = !!mySub && (mySub.is_selected || mySub.status === "selected");
              const expanded = isExpanded(day.id);

              return (
                <div
                  key={day.id}
                  className={`rounded-xl border bg-surface-lowest shadow-xs overflow-hidden ${
                    isToday
                      ? "border-[#0F9D58] ring-1 ring-[#0F9D58]/30"
                      : isMyWinner
                        ? "border-amber-300 dark:border-amber-700"
                        : "border-[#dadce0] dark:border-zinc-800"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleRow(day.id)}
                    className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left"
                    aria-expanded={expanded}
                  >
                    <span className="shrink-0 rounded bg-[#0F9D58]/10 text-[#0F9D58] px-1.5 py-0.5 text-[11px] font-black">
                      D{day.day_number}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-bold text-on-surface">{day.theme || "Topic not specified"}</span>
                      <span className="block text-[10px] text-on-surface-variant">
                        {formatDate(day.post_date)}
                        {isToday && <span className="ml-1 font-black text-[#0F9D58]">• TODAY</span>}
                      </span>
                    </span>
                    {renderStatusPill(mySub, isMyWinner)}
                    <Icon name={expanded ? "expand_less" : "expand_more"} className="!text-base text-on-surface-variant shrink-0" />
                  </button>

                  {expanded && (
                    <div className="space-y-2 border-t border-[#dadce0]/60 dark:border-zinc-800 px-2.5 py-2">
                      {day.caption && <p className="line-clamp-2 text-[11px] text-on-surface-variant">{day.caption}</p>}
                      <div className="flex flex-wrap items-center gap-1">
                        <BriefPills day={day} />
                        <button
                          type="button"
                          onClick={() => setActiveDayDetail(day)}
                          className="ml-auto inline-flex items-center gap-0.5 text-[11px] font-bold text-primary hover:underline"
                        >
                          <Icon name="visibility" className="!text-xs" /> Full Brief
                        </button>
                      </div>

                      <div className="rounded-lg bg-[#0F9D58]/5 p-1.5">
                        <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">My work</p>
                        {renderMyCell(day, mySub, isMyWinner, true)}
                      </div>

                      {dayData.winner && (
                        <div>
                          <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">Day winner</p>
                          {renderWinner(dayData.winner, true)}
                        </div>
                      )}

                      {dayData.peerSubmissions.length > 0 && (
                        <div>
                          <p className="mb-0.5 text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">Teammates</p>
                          {renderPeersExpanded(day.id, dayData.peerSubmissions)}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* DESKTOP SPREADSHEET TABLE: each row collapses to a single line */}
      <div
        className={`overflow-hidden rounded-xl border border-[#dadce0] dark:border-zinc-800 bg-surface-lowest shadow-xs ${
          mobileMode === "grid" ? "block" : "hidden md:block"
        }`}
      >
        <div className="overflow-x-auto">
          <table
            aria-label={`${campaign.client_name || "Campaign"} content sheet`}
            className="w-full text-left text-xs border-collapse font-sans table-fixed min-w-[980px]"
          >
            <colgroup>
              <col className="w-9" />
              <col className="w-[96px]" />
              <col className="w-[28%]" />
              <col className="w-[27%]" />
              <col className="w-[22%]" />
              <col />
            </colgroup>
            <thead>
              <tr className="border-b border-[#dadce0] dark:border-zinc-800 bg-[#f8f9fa] dark:bg-zinc-900/90 text-[11px] select-none">
                <th className="px-1 py-1 text-center sticky left-0 bg-[#f8f9fa] dark:bg-zinc-900 z-20 border-r border-[#dadce0] dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setAllRows(!allExpanded)}
                    title={allExpanded ? "Collapse all rows" : "Expand all rows"}
                    className="flex h-5 w-5 mx-auto items-center justify-center rounded text-on-surface-variant hover:bg-surface-low hover:text-[#0F9D58]"
                  >
                    <Icon name={allExpanded ? "unfold_less" : "unfold_more"} className="!text-sm" />
                  </button>
                </th>
                <th className="px-2 py-1 font-bold text-on-surface border-r border-[#dadce0] dark:border-zinc-800">
                  <span className="font-mono text-zinc-400 mr-1">A</span>Day
                </th>
                <th className="px-2 py-1 font-bold text-on-surface border-r border-[#dadce0] dark:border-zinc-800">
                  <span className="font-mono text-zinc-400 mr-1">B</span>Topic &amp; Guidelines
                </th>
                <th className="px-2 py-1 font-bold text-[#0F9D58] border-r border-[#dadce0] dark:border-zinc-800 bg-[#0F9D58]/5">
                  <span className="font-mono opacity-60 mr-1">C</span>My Submission
                </th>
                <th className="px-2 py-1 font-bold text-on-surface border-r border-[#dadce0] dark:border-zinc-800">
                  <span className="font-mono text-zinc-400 mr-1">D</span>Teammates
                </th>
                <th className="px-2 py-1 font-bold text-amber-800 dark:text-amber-300 bg-amber-500/5">
                  <span className="font-mono opacity-60 mr-1">E</span>Day Winner ⭐
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-[#dadce0]/70 dark:divide-zinc-800">
              {displayedDays.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-on-surface-variant font-medium">
                    No days planned in this week yet.
                  </td>
                </tr>
              ) : (
                displayedDays.map((day, rowIndex) => {
                  const isToday = day.post_date === todayIso();
                  const dayData = submissionsByDay[day.id] || { mySubmission: null, peerSubmissions: [], winner: null };
                  const mySub = dayData.mySubmission;
                  const isMyWinner = !!mySub && (mySub.is_selected || mySub.status === "selected");
                  const expanded = isExpanded(day.id);
                  const cellPad = expanded ? "px-2 py-1.5 align-top" : "px-2 py-1 align-middle";

                  return (
                    <tr
                      key={day.id}
                      onClick={() => {
                        if (!expanded) toggleRow(day.id);
                      }}
                      className={`transition-colors group ${
                        expanded ? "" : "cursor-pointer"
                      } hover:bg-[#f8fafd] dark:hover:bg-zinc-800/40 ${isToday ? "bg-[#0F9D58]/5" : ""}`}
                    >
                      {/* Row number + expand/collapse toggle */}
                      <td
                        className={`${cellPad} px-1 text-center sticky left-0 bg-[#f8f9fa] dark:bg-zinc-900 z-10 border-r border-[#dadce0] dark:border-zinc-800 select-none`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleRow(day.id);
                          }}
                          title={expanded ? "Collapse row" : "Expand row"}
                          aria-expanded={expanded}
                          className="flex flex-col items-center w-full rounded hover:bg-surface-low text-zinc-500 hover:text-[#0F9D58]"
                        >
                          <span className="font-mono text-[10px] font-bold leading-none pt-0.5">{rowIndex + 1}</span>
                          <Icon name={expanded ? "expand_less" : "expand_more"} className="!text-sm leading-none" />
                        </button>
                      </td>

                      {/* A: Day & date */}
                      <td className={`${cellPad} border-r border-[#dadce0] dark:border-zinc-800`}>
                        <div className="flex flex-col leading-tight">
                          <span className="font-bold text-xs text-on-surface">
                            Day {day.day_number}
                            {isToday && (
                              <span className="ml-1 rounded-full bg-[#0F9D58] px-1 text-[8px] font-black text-white uppercase align-middle">
                                Today
                              </span>
                            )}
                          </span>
                          <span className="text-[10px] text-on-surface-variant">{formatDate(day.post_date)}</span>
                        </div>
                      </td>

                      {/* B: Topic */}
                      <td className={`${cellPad} border-r border-[#dadce0] dark:border-zinc-800`}>
                        {expanded ? (
                          <div className="space-y-1">
                            <p className="font-bold text-xs text-on-surface leading-snug">{day.theme || "Topic not specified"}</p>
                            {day.caption && (
                              <p className="line-clamp-2 text-[11px] text-on-surface-variant leading-snug">{day.caption}</p>
                            )}
                            <div className="flex flex-wrap items-center gap-1">
                              <BriefPills day={day} />
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveDayDetail(day);
                                }}
                                className="inline-flex items-center gap-0.5 text-[10px] font-bold text-primary hover:underline"
                              >
                                <Icon name="visibility" className="!text-xs" /> Details
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="truncate font-semibold text-xs text-on-surface" title={day.theme || ""}>
                              {day.theme || "Topic not specified"}
                            </span>
                            <span className="shrink-0">
                              <BriefPills day={day} iconOnly />
                            </span>
                          </div>
                        )}
                      </td>

                      {/* C: My submission */}
                      <td
                        className={`${cellPad} border-r border-[#dadce0] dark:border-zinc-800 ${
                          isMyWinner ? "bg-amber-50/70 dark:bg-amber-950/20" : "bg-[#0F9D58]/5"
                        }`}
                        onClick={(e) => {
                          if (quickInputDayId === day.id) e.stopPropagation();
                        }}
                      >
                        {renderMyCell(day, mySub, isMyWinner, expanded)}
                      </td>

                      {/* D: Teammates */}
                      <td className={`${cellPad} border-r border-[#dadce0] dark:border-zinc-800`}>
                        {expanded
                          ? renderPeersExpanded(day.id, dayData.peerSubmissions)
                          : renderPeersCollapsed(dayData.peerSubmissions)}
                      </td>

                      {/* E: Winner */}
                      <td className={`${cellPad} bg-amber-500/5`}>{renderWinner(dayData.winner, expanded)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Brief / Script Details Modal */}
      {activeDayDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-outline-variant bg-surface-lowest p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-outline-variant pb-3">
              <div>
                <span className="rounded-lg bg-[#0F9D58]/10 px-2.5 py-1 text-xs font-black text-[#0F9D58]">
                  Day #{activeDayDetail.day_number}
                </span>
                <h3 className="mt-1 text-lg font-black text-on-surface">
                  {activeDayDetail.theme || "Content Guideline"}
                </h3>
                <p className="text-xs text-on-surface-variant">
                  Date: {formatDate(activeDayDetail.post_date)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveDayDetail(null)}
                className="rounded-full p-1.5 text-on-surface-variant hover:bg-surface-container"
              >
                <Icon name="close" />
              </button>
            </div>

            {/* Prominent Reference Links */}
            {(activeDayDetail.source_link || activeDayDetail.research_note || activeDayDetail.image_headline) && (
              <div className="space-y-2 rounded-2xl border border-[#0F9D58]/20 bg-[#0F9D58]/5 p-4">
                <p className="text-xs font-black text-[#0F9D58] flex items-center gap-1.5">
                  <Icon name="link" className="!text-base" /> Shared Reference Links &amp; Guides:
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {activeDayDetail.source_link && (
                    <a
                      href={toUrl(activeDayDetail.source_link)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 rounded-xl border border-blue-200 bg-white p-3 shadow-sm hover:border-blue-400 hover:shadow-md transition-all dark:bg-surface-lowest dark:border-blue-900"
                    >
                      <Icon name="description" className="!text-xl text-blue-600" />
                      <div className="min-w-0">
                        <p className="font-bold text-xs text-on-surface truncate">Google Docs Brief</p>
                        <p className="text-[10px] text-blue-600 truncate">Open Requirements &amp; Guide ↗</p>
                      </div>
                    </a>
                  )}

                  {activeDayDetail.research_note && (
                    <a
                      href={toUrl(activeDayDetail.research_note)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-white p-3 shadow-sm hover:border-emerald-400 hover:shadow-md transition-all dark:bg-surface-lowest dark:border-emerald-900"
                    >
                      <Icon name="smart_toy" className="!text-xl text-emerald-600" />
                      <div className="min-w-0">
                        <p className="font-bold text-xs text-on-surface truncate">ChatGPT Script / Chat</p>
                        <p className="text-[10px] text-emerald-600 truncate">Open AI Prompt &amp; Script ↗</p>
                      </div>
                    </a>
                  )}

                  {activeDayDetail.image_headline && (
                    <a
                      href={toUrl(activeDayDetail.image_headline)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 rounded-xl border border-amber-200 bg-white p-3 shadow-sm hover:border-amber-400 hover:shadow-md transition-all dark:bg-surface-lowest dark:border-amber-900"
                    >
                      <Icon name="folder_open" className="!text-xl text-amber-600" />
                      <div className="min-w-0">
                        <p className="font-bold text-xs text-on-surface truncate">Drive Assets Folder</p>
                        <p className="text-[10px] text-amber-600 truncate">Open Raw Assets &amp; Footage ↗</p>
                      </div>
                    </a>
                  )}
                </div>
              </div>
            )}

            <div className="space-y-3 text-xs">
              {activeDayDetail.caption && (
                <div className="rounded-xl border border-outline-variant bg-surface-low/50 p-3">
                  <p className="font-bold text-on-surface-variant uppercase text-[10px]">Note / Instructions:</p>
                  <p className="mt-1 text-on-surface whitespace-pre-wrap leading-relaxed">{activeDayDetail.caption}</p>
                </div>
              )}

              {activeDayDetail.reel_script && (
                <div className="rounded-xl border border-outline-variant bg-surface-low/50 p-3">
                  <p className="font-bold text-on-surface-variant uppercase text-[10px]">Reel Script / Hook:</p>
                  <p className="mt-1 text-on-surface whitespace-pre-wrap leading-relaxed font-mono text-[11px]">{activeDayDetail.reel_script}</p>
                </div>
              )}

              {activeDayDetail.hashtags && (
                <div>
                  <p className="font-bold text-on-surface-variant uppercase text-[10px]">Hashtags:</p>
                  <p className="text-primary font-semibold">{activeDayDetail.hashtags}</p>
                </div>
              )}

              {activeDayDetail.goal && (
                <div>
                  <p className="font-bold text-on-surface-variant uppercase text-[10px]">Goal:</p>
                  <p className="text-on-surface text-sm">{activeDayDetail.goal}</p>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setActiveDayDetail(null)}
                className="rounded-xl bg-surface-container px-4 py-2 font-bold text-xs text-on-surface hover:bg-surface-high"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Teacher / admin review comment */}
      {feedbackView && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setFeedbackView(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-outline-variant bg-surface-lowest p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-wider text-sky-700 dark:text-sky-300">
                  Teacher&apos;s comment · Day #{feedbackView.day.day_number}
                </p>
                <h3 className="mt-0.5 truncate text-base font-black text-on-surface">
                  {feedbackView.day.theme || "Topic not specified"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setFeedbackView(null)}
                className="rounded-lg p-1 text-on-surface-variant hover:bg-surface-low"
                title="Close"
              >
                <Icon name="close" className="!text-lg" />
              </button>
            </div>
            <p className="mt-3 max-h-[50vh] overflow-auto whitespace-pre-wrap rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm leading-relaxed text-sky-950 dark:border-sky-800/60 dark:bg-sky-950/40 dark:text-sky-50">
              {feedbackView.sub.feedback}
            </p>
            <p className="mt-2 text-[11px] text-on-surface-variant">
              Improve your work using this comment, then update your links with the edit button.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = feedbackView;
                  setFeedbackView(null);
                  openForm(target.day.id, target.sub);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-outline-variant px-4 py-2 text-xs font-bold text-on-surface hover:bg-surface-low"
              >
                <Icon name="edit" className="!text-sm" /> Update my links
              </button>
              <button
                type="button"
                onClick={() => setFeedbackView(null)}
                className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-black text-white hover:bg-sky-700"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
