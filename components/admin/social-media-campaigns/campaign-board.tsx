/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { Toast, type ToastState } from "@/components/toast";
import {
  addCampaignDay,
  addCampaignMember,
  appendCampaignDays,
  createCampaignStudent,
  deleteCampaign,
  deleteCampaignDay,
  fetchCampaignDetail,
  findStudentDuplicates,
  publishUpcomingDays,
  removeCampaignMember,
  replaceCampaignDays,
  reviewSubmission,
  searchCampaignStudents,
  setDayApproval,
  setDayPublished,
  setDayVisibility,
  setMemberMenus,
  setMemberRegistration,
  updateCampaign,
  updateCampaignDay,
} from "@/app/admin/social-media-campaigns/actions";
import { parseCampaignPlan, downloadCampaignTemplate } from "@/lib/social-campaign-plan";
import { getGoogleDrivePreviewUrl, getYouTubeEmbedUrl } from "@/lib/promo-media";
import { SheetTrackerPanel } from "./sheet-tracker-panel";
import { EditCampaignModal } from "./edit-campaign-modal";

type Row = any;

const FIELD_CLASS =
  "w-full rounded-lg border border-outline-variant bg-surface-lowest p-2.5 text-sm text-on-surface outline-none focus:border-primary focus:ring-2 focus:ring-surface-container";
const LABEL_CLASS = "mb-1 block text-xs font-bold text-on-surface-variant";

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

/** Either approver marks the day Done; a published link overrides everything. */
function dayState(day: Row) {
  if (day.published_url) return { key: "published", label: "Published", tone: "bg-emerald-50 text-emerald-700 border-emerald-200" };
  if (day.teacher_status === "done" || day.admin_status === "done") {
    return { key: "done", label: "Done", tone: "bg-emerald-50 text-emerald-700 border-emerald-200" };
  }
  if (day.post_date && day.post_date < todayIso()) {
    return { key: "missed", label: "Missed", tone: "bg-red-50 text-red-700 border-red-200" };
  }
  return { key: "pending", label: "Pending", tone: "bg-amber-50 text-amber-700 border-amber-200" };
}

function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
}

export function CampaignBoard({
  campaignId,
  initialCampaign = null,
  onBack,
  role,
  teachers = [],
}: {
  campaignId: string;
  initialCampaign?: Row | null;
  onBack: () => void;
  role: string;
  teachers?: Row[];
}) {
  const [toast, setToast] = useState<ToastState>(null);
  const [loading, setLoading] = useState(!initialCampaign);
  const [refreshing, setRefreshing] = useState(false);
  const [campaign, setCampaign] = useState<Row | null>(initialCampaign);
  const [days, setDays] = useState<Row[]>([]);
  const [members, setMembers] = useState<Row[]>([]);
  const [submissions, setSubmissions] = useState<Row[]>([]);
  const [tab, setTab] = useState<"sheet" | "plan" | "review" | "team">("sheet");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [editingDay, setEditingDay] = useState<Row | null>(null);
  const [addingDay, setAddingDay] = useState(false);
  const [addingWeek, setAddingWeek] = useState(false);
  const [uploadingDays, setUploadingDays] = useState(false);
  const [uploadChoice, setUploadChoice] = useState<{ parsed: any; file: File } | null>(null);
  const [busyDayId, setBusyDayId] = useState<string | null>(null);
  const [publishCount, setPublishCount] = useState("7");
  const [publishing, setPublishing] = useState(false);
  const [setupMissing, setSetupMissing] = useState(false);
  const [isEditingCampaign, setIsEditingCampaign] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  // Tracks whether the campaign is already on screen without making `load`
  // depend on `campaign` — that dependency re-created `load` after every fetch,
  // which re-ran the effect below and refetched (and flickered) in a loop.
  const hasCampaignRef = useRef(Boolean(initialCampaign));

  const load = useCallback(async () => {
    if (!hasCampaignRef.current) setLoading(true);
    else setRefreshing(true);
    const res = await fetchCampaignDetail(campaignId);
    if (res.success) {
      hasCampaignRef.current = true;
      setCampaign(res.campaign as Row);
      setDays(res.days as Row[]);
      setMembers(res.members as Row[]);
      setSubmissions((res as any).submissions ?? []);
      setSetupMissing(Boolean((res as any).setupMissing));
    } else {
      setToast({ type: "error", message: res.error || "Could not load this campaign." });
    }
    setLoading(false);
    setRefreshing(false);
  }, [campaignId]);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => {
    const done = days.filter((day) => ["done", "published"].includes(dayState(day).key)).length;
    const missed = days.filter((day) => dayState(day).key === "missed").length;
    const shared = days.filter((day) => day.visible_to_students).length;
    return { total: days.length, done, missed, shared, percent: days.length ? Math.round((done / days.length) * 100) : 0 };
  }, [days]);

  const submissionsByDay = useMemo(() => {
    const map: Record<string, Row[]> = {};
    for (const submission of submissions) {
      map[submission.day_id] = map[submission.day_id] ?? [];
      map[submission.day_id].push(submission);
    }
    return map;
  }, [submissions]);

  const pendingSubmissionsCount = useMemo(() => {
    return submissions.filter((s) => s.status === "pending" || s.status === "submitted").length;
  }, [submissions]);

  async function toggleVisibility(day: Row) {
    setBusyDayId(day.id);
    const res = await setDayVisibility(day.id, !day.visible_to_students);
    setBusyDayId(null);
    if (!res.success) {
      setToast({ type: "error", message: res.error || "Could not change visibility." });
      return;
    }
    setDays((current) =>
      current.map((row) => (row.id === day.id ? { ...row, visible_to_students: res.visible_to_students } : row)),
    );
    setToast({
      type: "success",
      message: res.visible_to_students ? "Day shared with students" : "Day hidden from students",
    });
  }

  async function publishDays() {
    setPublishing(true);
    const res = await publishUpcomingDays(campaignId, Number(publishCount));
    setPublishing(false);
    if (!res.success) {
      setToast({ type: "error", message: res.error || "Could not publish days." });
      return;
    }
    if (res.published === 0) {
      setToast({ type: "info", message: res.message || "Nothing left to publish." });
      return;
    }
    const ids = new Set(res.dayIds ?? []);
    setDays((current) => current.map((row) => (ids.has(row.id) ? { ...row, visible_to_students: true } : row)));
    setToast({ type: "success", message: `Shared ${res.published} day${res.published === 1 ? "" : "s"} with students` });
  }

  async function removeDay(day: Row) {
    if (!confirm(`Delete Day #${day.day_number} ("${day.theme || "Untitled"}")? This cannot be undone.`)) return;
    setBusyDayId(day.id);
    const res = await deleteCampaignDay(day.id);
    setBusyDayId(null);
    if (!res.success) {
      setToast({ type: "error", message: res.error || "Could not delete this day." });
      return;
    }
    await load();
    setToast({ type: "success", message: `Day #${day.day_number} deleted` });
  }

  async function handlePlanUpload(file: File) {
    setUploadingDays(true);
    try {
      const buffer = await file.arrayBuffer();
      const parsed = await parseCampaignPlan(buffer);
      if (parsed.days.length === 0) {
        setToast({ type: "error", message: parsed.warnings[0] || "No day rows found in this file." });
        return;
      }

      if (days.length > 0) {
        setUploadChoice({ parsed, file });
        return;
      }

      if (!campaign) return;
      const res = await replaceCampaignDays(campaign.id, parsed.days);
      if (!res.success) {
        setToast({ type: "error", message: res.error || "Could not import the plan." });
        return;
      }
      await load();
      setToast({ type: "success", message: `Imported ${res.dayCount} days successfully` });
    } catch {
      setToast({ type: "error", message: "Failed to parse the uploaded file." });
    } finally {
      setUploadingDays(false);
    }
  }

  async function review(day: Row, submission: Row, status: "approved" | "rejected" | "revision" | "selected") {
    const res = await reviewSubmission(submission.id, { status, feedback: submission.feedback ?? "" });
    if (!res.success) {
      setToast({ type: "error", message: res.error || "Could not review this submission." });
      return;
    }
    setSubmissions((current) =>
      current.map((row) =>
        row.id === submission.id
          ? { ...row, status: res.status, is_selected: res.is_selected }
          : row.day_id === day.id && res.is_selected
            ? { ...row, is_selected: false }
            : row,
      ),
    );
    if (res.is_selected) {
      setDays((current) =>
        current.map((row) =>
          row.id === day.id
            ? { ...row, teacher_status: "done", status: "published", published_url: submission.post_url || submission.video_url || row.published_url }
            : row,
        ),
      );
    }
    setToast({ type: "success", message: res.is_selected ? "Picked as the final post for this day" : `Marked as ${res.status}` });
  }

  async function toggleApproval(day: Row, actor: "teacher" | "admin", done: boolean) {
    setBusyDayId(day.id);
    const res = await setDayApproval(day.id, actor, done);
    setBusyDayId(null);
    if (!res.success) {
      setToast({ type: "error", message: res.error || "Could not update this approval." });
      return;
    }
    setDays((current) =>
      current.map((row) =>
        row.id === day.id
          ? {
              ...row,
              teacher_status: res.day.teacher_status,
              admin_status: res.day.admin_status,
              status: res.day.status,
              teacher_action_at: res.day.teacher_action_at,
              admin_action_at: res.day.admin_action_at,
            }
          : row,
      ),
    );
  }

  async function savePublished(day: Row, url: string) {
    setBusyDayId(day.id);
    const res = await setDayPublished(day.id, url);
    setBusyDayId(null);
    if (!res.success) {
      setToast({ type: "error", message: res.error || "Could not save the published link." });
      return;
    }
    setDays((current) =>
      current.map((row) =>
        row.id === day.id ? { ...row, published_url: res.published_url, status: res.status } : row,
      ),
    );
    setToast({ type: "success", message: res.published_url ? "Marked as published" : "Published link cleared" });
  }

  async function saveTeacher(teacherId: string) {
    const res = await updateCampaign(campaignId, { teacher_id: teacherId });
    if (!res.success) {
      setToast({ type: "error", message: res.error || "Could not assign the teacher." });
      return;
    }
    const teacher = teachers.find((row) => row.id === teacherId);
    setCampaign((current) =>
      current
        ? {
            ...current,
            teacher_id: teacherId || null,
            teacher: teacher ? { full_name: teacher.full_name, email: teacher.email } : null,
          }
        : current,
    );
    setToast({ type: "success", message: teacherId ? `${teacher?.full_name || "Teacher"} assigned` : "Teacher removed" });
  }

  if (loading && !campaign) {
    return (
      <div className="flex items-center justify-center gap-3 rounded-2xl border border-outline-variant bg-surface-lowest p-16 text-on-surface-variant">
        <Icon name="sync" className="animate-spin" /> Loading campaign…
      </div>
    );
  }

  if (!campaign) {
    return (
      <div className="rounded-2xl border border-outline-variant bg-surface-lowest p-10 text-center">
        <p className="text-sm text-on-surface-variant">This campaign could not be loaded.</p>
        <button onClick={onBack} className="mt-4 rounded-lg border border-outline-variant px-4 py-2 text-sm font-bold">
          Back to campaigns
        </button>
      </div>
    );
  }

  return (
    <div className="relative space-y-2">
      {/* Overlay, not in the flow, so a background refresh never shifts the rows */}
      {refreshing && (
        <div className="pointer-events-none absolute inset-x-0 -top-1.5 z-40 h-0.5 overflow-hidden rounded-full bg-primary/10">
          <div className="h-full bg-primary animate-pulse w-2/3 rounded-full" />
        </div>
      )}
      <Toast toast={toast} onClear={() => setToast(null)} />

      {setupMissing && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          <p className="font-black">Student portal is not set up yet</p>
          <p className="mt-1">
            Run <span className="font-mono font-bold">supabase/migrations/20261028000001_social_campaign_student_portal.sql</span> in
            the Supabase SQL Editor. Until then, day sharing, student registration and submissions stay switched off — the plan and
            approvals keep working.
          </p>
        </div>
      )}

      {/* Single compact menu bar: campaign info + stats + share + tabs + actions */}
      <div className="sticky top-0 z-30 rounded-xl border border-outline-variant bg-surface-lowest/95 backdrop-blur px-2 py-1.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <button
            onClick={onBack}
            title="All campaigns"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-outline-variant text-on-surface-variant hover:text-primary hover:border-primary/50 transition"
          >
            <Icon name="arrow_back" className="text-[16px]" />
          </button>

          <div className="min-w-0 max-w-[260px]">
            <p className="truncate text-sm font-black leading-tight text-on-surface" title={campaign.client_name}>
              {campaign.client_name}
            </p>
            <p className="truncate text-[10px] text-on-surface-variant">
              {formatDate(campaign.period_start)} – {campaign.period_end ? formatDate(campaign.period_end) : "Ongoing"} ·{" "}
              <span className="uppercase font-bold">{campaign.status}</span>
            </p>
          </div>

          {role === "admin" ? (
            <select
              value={campaign.teacher_id || ""}
              onChange={(event) => void saveTeacher(event.target.value)}
              title="Assigned teacher"
              className="h-7 max-w-[150px] rounded-lg border border-outline-variant bg-surface-lowest px-1.5 text-[11px] font-bold text-on-surface outline-none focus:border-primary"
            >
              <option value="">— assign teacher —</option>
              {teachers.map((teacher) => (
                <option key={teacher.id} value={teacher.id}>
                  {teacher.full_name || teacher.email}
                </option>
              ))}
            </select>
          ) : (
            <span className="text-[11px] text-on-surface-variant">
              Teacher: <strong className="text-on-surface">{campaign.teacher?.full_name || "Not assigned"}</strong>
            </span>
          )}

          <span className="hidden h-5 w-px bg-outline-variant/60 md:block" />

          {/* Stat chips */}
          <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold">
            <span className="rounded-md border border-outline-variant/60 bg-surface-low px-1.5 py-0.5 text-on-surface" title="Days planned (shared)">
              📅 {stats.total} ({stats.shared} shared)
            </span>
            <span className="rounded-md border border-outline-variant/60 bg-surface-low px-1.5 py-0.5 text-primary" title="Videos submitted">
              🎬 {submissions.length}
            </span>
            <span className="rounded-md border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" title="Days done">
              ✅ {stats.done} ({stats.percent}%)
            </span>
            {stats.missed > 0 && (
              <span className="rounded-md border border-red-200 bg-red-50 px-1.5 py-0.5 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300" title="Days missed">
                ❌ {stats.missed}
              </span>
            )}
          </div>

          <span className="hidden h-5 w-px bg-outline-variant/60 md:block" />

          {/* Tabs */}
          <div className="hide-scrollbar flex items-center gap-1 overflow-x-auto">
            {[
              { id: "sheet" as const, label: "Sheet", icon: "table_chart" },
              { id: "plan" as const, label: "Day plan", icon: "calendar_month" },
              {
                id: "review" as const,
                label: "Review",
                icon: "movie",
                count: submissions.length,
                badge: pendingSubmissionsCount > 0 ? `${pendingSubmissionsCount} new` : undefined,
              },
              { id: "team" as const, label: "Team", icon: "group", count: members.length },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-lg px-2 text-[11px] font-bold transition-colors ${
                  tab === item.id ? "bg-primary text-on-primary shadow-xs" : "border border-outline-variant bg-surface-lowest text-on-surface-variant hover:text-primary"
                }`}
              >
                <Icon name={item.icon} className="text-[15px]" />
                <span>{item.label}</span>
                {item.badge ? (
                  <span className="rounded-full bg-amber-500 px-1.5 text-[9px] font-black text-white">{item.badge}</span>
                ) : item.count !== undefined && item.count > 0 ? (
                  <span className={`rounded-full px-1.5 text-[9px] font-black ${tab === item.id ? "bg-white/20 text-white" : "bg-surface-container text-on-surface"}`}>
                    {item.count}
                  </span>
                ) : null}
              </button>
            ))}
          </div>

          <div className="ml-auto flex items-center gap-1">
            {/* Share next N days */}
            <div className="flex items-center overflow-hidden rounded-lg border border-primary/40" title="Students only see the days you publish. Share the next N days.">
              <input
                type="number"
                min={1}
                max={60}
                value={publishCount}
                onChange={(event) => setPublishCount(event.target.value)}
                className="h-7 w-11 bg-surface-lowest px-1.5 text-[11px] text-on-surface outline-none"
              />
              <button
                onClick={() => void publishDays()}
                disabled={publishing}
                className="inline-flex h-7 items-center gap-1 bg-primary px-2 text-[11px] font-bold text-on-primary hover:bg-primary-container disabled:opacity-50"
              >
                <Icon name={publishing ? "sync" : "visibility"} className={`text-[14px] ${publishing ? "animate-spin" : ""}`} />
                <span>{publishing ? "Sharing…" : "Share next"}</span>
              </button>
            </div>

            <a
              href={campaign.drive_folder_url || "https://drive.google.com/drive/folders/1uufJf0w7v5_4JGfqmMKuCZmyuqckC-tP"}
              target="_blank"
              rel="noreferrer"
              title="Synced Drive folder"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-primary/30 bg-primary/5 text-primary hover:bg-primary/10 transition"
            >
              <Icon name="folder_open" className="text-[15px]" />
            </a>

            {role === "admin" && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMoreMenuOpen((open) => !open)}
                  title="More actions"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-outline-variant text-on-surface-variant hover:text-primary hover:border-primary/50 transition"
                >
                  <Icon name="more_vert" className="text-[16px]" />
                </button>
                {moreMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setMoreMenuOpen(false)} />
                    <div className="absolute right-0 top-8 z-50 w-44 overflow-hidden rounded-xl border border-outline-variant bg-surface-lowest py-1 shadow-lg">
                      <button
                        type="button"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          setIsEditingCampaign(true);
                        }}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-bold text-on-surface hover:bg-surface-low"
                      >
                        <Icon name="edit" className="text-[15px] text-primary" /> Edit Campaign
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setMoreMenuOpen(false);
                          if (!confirm(`Delete the campaign for ${campaign.client_name}? This removes all ${days.length} planned days and cannot be undone.`)) return;
                          const res = await deleteCampaign(campaignId);
                          if (!res.success) {
                            setToast({ type: "error", message: res.error || "Could not delete this campaign." });
                            return;
                          }
                          onBack();
                        }}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                      >
                        <Icon name="delete" className="text-[15px]" /> Delete Campaign
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="mt-1 h-0.5 w-full overflow-hidden rounded-full bg-surface-container">
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${stats.percent}%` }} />
        </div>
      </div>

      {tab === "sheet" && campaign && (
        <SheetTrackerPanel
          campaign={campaign}
          days={days}
          members={members}
          submissions={submissions}
          onReload={load}
          onAddDay={() => setAddingDay(true)}
          onAddWeek={() => setAddingWeek(true)}
          onEditDay={(day) => setEditingDay(day)}
          setToast={setToast}
        />
      )}

      {tab === "plan" && (
        <div className="overflow-hidden rounded-2xl border border-outline-variant bg-surface-lowest">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant bg-surface-low/70 p-3.5 sm:p-4">
            <div>
              <h3 className="text-sm font-bold text-on-surface">Campaign Day Plan</h3>
              <p className="text-xs text-on-surface-variant">
                Total {days.length} planned days · Add single days, upload bulk plans, or download template
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={downloadCampaignTemplate}
                className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-lowest px-3 py-1.5 text-xs font-bold text-on-surface hover:border-primary hover:text-primary transition-colors"
                title="Download standard plan template (.xlsx) with all columns"
              >
                <Icon name="download" className="text-[15px] text-primary" />
                <span>Download template (.xlsx)</span>
              </button>

              <button
                type="button"
                onClick={() => setAddingDay(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary/20 transition-colors"
              >
                <Icon name="add" className="text-[16px]" />
                <span>+ Add next day</span>
              </button>

              <label className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-on-primary hover:bg-primary-container transition-colors cursor-pointer">
                <Icon name={uploadingDays ? "sync" : "upload_file"} className={`text-[15px] ${uploadingDays ? "animate-spin" : ""}`} />
                <span>{uploadingDays ? "Reading…" : "Upload plan (.xlsx)"}</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  disabled={uploadingDays}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handlePlanUpload(file);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          </div>

          {days.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <Icon name="calendar_month" className="text-4xl text-on-surface-variant/40" />
              <p className="text-sm font-semibold text-on-surface">No day plan uploaded for this campaign yet.</p>
              <p className="text-xs text-on-surface-variant max-w-md mx-auto">
                You can upload a multi-day plan in Excel (.xlsx / .csv) or start by adding Day #1 manually.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddingDay(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-on-primary hover:bg-primary-container"
                >
                  <Icon name="add" className="text-[16px]" /> Add Day #1
                </button>
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-lowest px-4 py-2 text-xs font-bold text-on-surface hover:border-primary hover:text-primary cursor-pointer">
                  <Icon name="upload_file" className="text-[16px] text-primary" /> Upload Excel Plan
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handlePlanUpload(file);
                      e.target.value = "";
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={downloadCampaignTemplate}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-lowest px-4 py-2 text-xs font-bold text-on-surface-variant hover:border-primary hover:text-primary"
                >
                  <Icon name="download" className="text-[16px]" /> Download template (.xlsx)
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="bg-surface-low text-on-surface-variant">
                  <tr>
                    <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide">Day</th>
                    <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide">Date</th>
                    <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide">Theme</th>
                    <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide">Status</th>
                    <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide">Student Submissions</th>
                    <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide">Student View</th>
                    <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide">Teacher</th>
                    <th className="px-4 py-3 text-xs font-bold uppercase tracking-wide">Admin</th>
                    <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wide">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/60">
                  {days.map((day) => {
                    const state = dayState(day);
                    const isOpen = Boolean(expanded[day.id]);
                    const daySubmissions = submissionsByDay[day.id] ?? [];
                    const pendingCount = daySubmissions.filter((s) => s.status === "pending" || s.status === "submitted").length;
                    const hasSelected = daySubmissions.some((s) => s.status === "selected" || s.is_selected);
                    return (
                      <Fragment key={day.id}>
                        <tr className="align-top hover:bg-surface-low/60">
                          <td className="px-4 py-3 font-bold text-on-surface">#{day.day_number}</td>
                          <td className="px-4 py-3 whitespace-nowrap text-on-surface-variant">{formatDate(day.post_date)}</td>
                          <td className="px-4 py-3">
                            <button
                              onClick={() => setExpanded((current) => ({ ...current, [day.id]: !current[day.id] }))}
                              className="flex items-start gap-1 text-left font-semibold text-on-surface hover:text-primary"
                            >
                              <Icon name={isOpen ? "expand_less" : "expand_more"} className="mt-0.5 text-[16px] text-on-surface-variant" />
                              <span className="line-clamp-2 max-w-[280px]">{day.theme || "Untitled day"}</span>
                            </button>
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${state.tone}`}>{state.label}</span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {daySubmissions.length === 0 ? (
                              <span className="inline-flex items-center gap-1 text-xs text-on-surface-variant/50">
                                <Icon name="hourglass_empty" className="text-[14px]" />
                                <span>No videos yet</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setExpanded((current) => ({ ...current, [day.id]: !current[day.id] }))}
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold transition-all shadow-sm cursor-pointer ${
                                  pendingCount > 0
                                    ? "border-amber-300 bg-amber-100 text-amber-900 hover:bg-amber-200 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200"
                                    : hasSelected
                                    ? "border-emerald-300 bg-emerald-100 text-emerald-900 hover:bg-emerald-200 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200"
                                    : "border-primary/30 bg-primary/10 text-primary hover:bg-primary/20"
                                }`}
                                title="Click to view & review student videos"
                              >
                                <Icon name="movie" className="text-[14px]" />
                                <span>
                                  {daySubmissions.length} {daySubmissions.length === 1 ? "Video" : "Videos"}
                                </span>
                                {pendingCount > 0 ? (
                                  <span className="rounded-full bg-amber-600 px-1.5 py-0.2 text-[10px] font-black text-white animate-pulse">
                                    Review ({pendingCount})
                                  </span>
                                ) : hasSelected ? (
                                  <span className="rounded-full bg-emerald-600 px-1.5 py-0.2 text-[10px] font-black text-white">
                                    ✓ Final Picked
                                  </span>
                                ) : null}
                                <Icon name={isOpen ? "expand_less" : "expand_more"} className="text-[14px]" />
                              </button>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <button
                              role="switch"
                              aria-checked={Boolean(day.visible_to_students)}
                              aria-label="Share this day with students"
                              disabled={busyDayId === day.id}
                              onClick={() => void toggleVisibility(day)}
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-bold transition-colors ${
                                day.visible_to_students
                                  ? "border-primary/30 bg-primary/10 text-primary"
                                  : "border-outline-variant bg-surface-lowest text-on-surface-variant hover:border-primary/40"
                              } ${busyDayId === day.id ? "opacity-50" : ""}`}
                            >
                              <Icon name={day.visible_to_students ? "visibility" : "visibility_off"} className="text-[14px]" />
                              {day.visible_to_students ? "Shared" : "Hidden"}
                            </button>
                          </td>
                          <td className="px-4 py-3">
                            <ApprovalToggle
                              done={day.teacher_status === "done"}
                              disabled={busyDayId === day.id}
                              onClick={() => void toggleApproval(day, "teacher", day.teacher_status !== "done")}
                              label="Teacher"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <ApprovalToggle
                              done={day.admin_status === "done"}
                              disabled={busyDayId === day.id}
                              onClick={() => void toggleApproval(day, "admin", day.admin_status !== "done")}
                              label="Admin"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex justify-end gap-1">
                              <button
                                onClick={() => setEditingDay(day)}
                                title="Edit day content"
                                className="rounded-lg border border-outline-variant p-1.5 text-on-surface-variant hover:border-primary hover:text-primary"
                              >
                                <Icon name="edit" className="text-[16px]" />
                              </button>
                              <button
                                onClick={() => {
                                  const url = prompt("Published post URL (leave empty to clear):", day.published_url || "");
                                  if (url !== null) void savePublished(day, url);
                                }}
                                title="Mark published"
                                className="rounded-lg border border-outline-variant p-1.5 text-on-surface-variant hover:border-emerald-500 hover:text-emerald-600"
                              >
                                <Icon name="link" className="text-[16px]" />
                              </button>
                              <button
                                onClick={() => void removeDay(day)}
                                title="Delete this day"
                                className="rounded-lg border border-outline-variant p-1.5 text-on-surface-variant hover:border-red-400 hover:text-red-600"
                              >
                                <Icon name="delete" className="text-[16px]" />
                              </button>
                            </div>
                          </td>
                        </tr>
                        {isOpen && (
                          <tr className="bg-surface-low/40">
                            <td colSpan={9} className="px-4 py-4">
                              <DayDetail
                                day={day}
                                submissions={submissionsByDay[day.id] ?? []}
                                onReview={(submission, status) => void review(day, submission, status)}
                              />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === "review" && (
        <SubmissionsReviewPanel
          submissions={submissions}
          days={days}
          onReview={review}
        />
      )}

      {tab === "team" && (
        <TeamPanel
          campaign={campaign}
          members={members}
          role={role}
          onReload={load}
          setToast={setToast}
        />
      )}

      {editingDay && (
        <DayEditModal
          day={editingDay}
          onClose={() => setEditingDay(null)}
          onSaved={(patch) => {
            setDays((current) => current.map((row) => (row.id === editingDay.id ? { ...row, ...patch } : row)));
            setEditingDay(null);
            setToast({ type: "success", message: "Day updated" });
          }}
        />
      )}

      {addingDay && campaign && (
        <DayAddModal
          campaign={campaign}
          days={days}
          onClose={() => setAddingDay(false)}
          onAdded={async () => {
            await load();
            setToast({ type: "success", message: "New day added to plan" });
          }}
        />
      )}

      {addingWeek && campaign && (
        <WeekPlanModal
          campaign={campaign}
          days={days}
          onClose={() => setAddingWeek(false)}
          onAdded={async (count) => {
            await load();
            setToast({ type: "success", message: `Weekly plan added: ${count} day slots created` });
          }}
        />
      )}

      {uploadChoice && campaign && (
        <UploadChoiceModal
          choice={uploadChoice}
          daysCount={days.length}
          onClose={() => setUploadChoice(null)}
          onAppend={async () => {
            const parsed = uploadChoice.parsed;
            setUploadChoice(null);
            setUploadingDays(true);
            const res = await appendCampaignDays(campaign.id, parsed.days);
            setUploadingDays(false);
            if (!res.success) {
              setToast({ type: "error", message: res.error || "Append failed." });
              return;
            }
            await load();
            setToast({ type: "success", message: `Appended ${res.addedCount} new days (Total: ${days.length + res.addedCount} days)` });
          }}
          onReplace={async () => {
            const parsed = uploadChoice.parsed;
            setUploadChoice(null);
            setUploadingDays(true);
            const res = await replaceCampaignDays(campaign.id, parsed.days);
            setUploadingDays(false);
            if (!res.success) {
              setToast({ type: "error", message: res.error || "Replace failed." });
              return;
            }
            await load();
            setToast({ type: "success", message: `Replaced plan with ${res.dayCount} days` });
          }}
        />
      )}

      {isEditingCampaign && campaign && (
        <EditCampaignModal
          campaign={campaign}
          teachers={teachers}
          role={role}
          onClose={() => setIsEditingCampaign(false)}
          onSaved={(updated) => {
            setCampaign((prev: any) => ({ ...prev, ...updated }));
            setIsEditingCampaign(false);
            setToast({ type: "success", message: `Campaign "${updated.client_name}" updated successfully` });
          }}
          onDeleted={() => {
            setIsEditingCampaign(false);
            onBack();
          }}
          onError={(message) => setToast({ type: "error", message })}
        />
      )}
    </div>
  );
}

function ApprovalToggle({ done, disabled, onClick, label }: { done: boolean; disabled: boolean; onClick: () => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={done}
      aria-label={`${label} approval`}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-bold transition-colors ${
        done ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-outline-variant bg-surface-lowest text-on-surface-variant hover:border-primary/40"
      } ${disabled ? "opacity-50" : ""}`}
    >
      <Icon name={done ? "check_circle" : "radio_button_unchecked"} className="text-[14px]" />
      {done ? "Done" : "Pending"}
    </button>
  );
}

function DayDetail({
  day,
  submissions,
  onReview,
}: {
  day: Row;
  submissions: Row[];
  onReview: (submission: Row, status: "approved" | "rejected" | "revision" | "selected") => void;
}) {
  const blocks: { label: string; value?: string | null }[] = [
    { label: "Goal", value: day.goal },
    { label: "Hook text", value: day.x_draft },
    { label: "Video prompt / Visual guidance", value: day.image_headline },
    { label: "Reel script / Scene-by-scene script", value: day.reel_script },
    { label: "Post caption", value: day.caption },
    { label: "Platform plan", value: day.platform_plan },
    { label: "Hashtags", value: day.hashtags },
    { label: "Call to Action (CTA)", value: day.cta },
    { label: "Research / verify", value: day.research_note },
    { label: "Engagement action", value: day.engagement_action },
    { label: "Metrics to record", value: day.metrics_to_record },
  ];

  return (
    <div className="space-y-4">
      {/* Student Submissions Section (Prominently placed at the top) */}
      <div className={`rounded-xl border p-4 shadow-sm ${
        submissions.length > 0
          ? "border-primary/40 bg-surface-lowest ring-1 ring-primary/20"
          : "border-outline-variant bg-surface-lowest"
      }`}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/60 pb-2.5">
          <div className="flex items-center gap-2">
            <Icon name="movie" className="text-base text-primary" />
            <h4 className="text-xs font-black uppercase tracking-wider text-on-surface">
              Student Video Submissions ({submissions.length})
            </h4>
          </div>
          <p className="text-[11px] text-on-surface-variant">
            {day.visible_to_students ? "Shared with students" : "Hidden — students cannot submit yet."}
          </p>
        </div>

        {submissions.length === 0 ? (
          <p className="mt-3 text-xs text-on-surface-variant/70 italic">
            No videos submitted for this day yet. Once assigned students submit their reels, you can preview and approve them here.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {submissions.map((submission) => (
              <SubmissionCard key={submission.id} submission={submission} onReview={onReview} />
            ))}
          </div>
        )}
      </div>

      {day.source_link && (
        <div className="flex items-center justify-between rounded-xl border border-primary/20 bg-primary/5 p-3">
          <div className="flex items-center gap-2 text-xs font-bold text-primary">
            <Icon name="description" className="text-base" />
            <span>Official Google Doc Brief Attached</span>
          </div>
          <a
            href={day.source_link}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-on-primary hover:bg-primary/90"
          >
            <Icon name="open_in_new" className="text-[14px]" /> Open Google Doc
          </a>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {blocks
          .filter((block) => block.value)
          .map((block) => (
            <div key={block.label} className="rounded-lg border border-outline-variant bg-surface-lowest p-3">
              <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">{block.label}</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-on-surface">{block.value}</p>
            </div>
          ))}
      </div>
      {day.published_url && (
        <div className="flex flex-wrap gap-3 text-xs">
          <a href={day.published_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline">
            <Icon name="open_in_new" className="text-[14px]" /> Published post
          </a>
        </div>
      )}
    </div>
  );
}

const SUBMISSION_TONE: Record<string, string> = {
  submitted: "bg-amber-50 text-amber-700 border-amber-200",
  revision: "bg-orange-50 text-orange-700 border-orange-200",
  rejected: "bg-red-50 text-red-700 border-red-200",
  approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  selected: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

function SubmissionCard({
  submission,
  onReview,
}: {
  submission: Row;
  onReview: (submission: Row, status: "approved" | "rejected" | "revision" | "selected") => void;
}) {
  const [feedback, setFeedback] = useState(submission.feedback || "");
  const [showVideo, setShowVideo] = useState(true);
  const links: { label: string; url?: string | null }[] = [
    { label: "Video", url: submission.video_url },
    { label: "Post", url: submission.post_url },
    { label: "Doc", url: submission.doc_url },
    ...(Array.isArray(submission.image_urls) ? submission.image_urls.map((url: string, index: number) => ({ label: `Image ${index + 1}`, url })) : []),
  ];

  const drivePreviewUrl = submission.video_url ? getGoogleDrivePreviewUrl(submission.video_url) : null;
  const youtubeEmbedUrl = submission.video_url ? getYouTubeEmbedUrl(submission.video_url) : null;

  return (
    <div className={`rounded-lg border p-3 ${submission.is_selected ? "border-emerald-300 bg-emerald-50/50" : "border-outline-variant bg-surface-low"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-on-surface">
            {submission.student?.full_name || "Student"}
            {submission.is_selected && <span className="ml-2 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-black text-white">FINAL</span>}
          </p>
          <div className="mt-1 flex flex-wrap gap-2">
            {links
              .filter((link) => link.url)
              .map((link) => (
                <a
                  key={link.label}
                  href={link.url as string}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline"
                >
                  <Icon name="open_in_new" className="text-[12px]" /> {link.label}
                </a>
              ))}
          </div>
          {submission.note && <p className="mt-1 text-[11px] text-on-surface-variant">Note: {submission.note}</p>}
        </div>
        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${SUBMISSION_TONE[submission.status] || SUBMISSION_TONE.submitted}`}>
          {submission.is_selected ? "Winner" : submission.status}
        </span>
      </div>

      {submission.video_url && (
        <div className="mt-3">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">
              <Icon name="movie" className="text-[14px] text-primary" /> Submitted Video Preview
            </span>
            <button
              type="button"
              onClick={() => setShowVideo(!showVideo)}
              className="text-[11px] font-medium text-primary hover:underline"
            >
              {showVideo ? "Hide player" : "Show player"}
            </button>
          </div>
          {showVideo && (
            <div className="relative aspect-video w-full max-w-xl overflow-hidden rounded-xl border border-outline-variant bg-black shadow-inner">
              {drivePreviewUrl ? (
                <iframe
                  src={drivePreviewUrl}
                  className="h-full w-full border-0"
                  allow="autoplay; encrypted-media"
                  allowFullScreen
                  title="Google Drive submission video"
                />
              ) : youtubeEmbedUrl ? (
                <iframe
                  src={youtubeEmbedUrl}
                  className="h-full w-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  title="YouTube submission video"
                />
              ) : (
                <video
                  controls
                  src={submission.video_url}
                  className="h-full w-full object-contain"
                  preload="metadata"
                />
              )}
            </div>
          )}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <input
          value={feedback}
          onChange={(event) => setFeedback(event.target.value)}
          placeholder="Feedback for the student…"
          className="min-w-[160px] flex-1 rounded-lg border border-outline-variant bg-surface-lowest px-2 py-1.5 text-xs text-on-surface outline-none focus:border-primary"
        />
        <button
          onClick={() => onReview({ ...submission, feedback }, "selected")}
          className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold shadow-sm transition ${
            submission.is_selected
              ? "bg-amber-500 text-white hover:bg-amber-600"
              : "bg-emerald-600 text-white hover:bg-emerald-700"
          }`}
          title="Pick this student's submission as the official Winner for this day"
        >
          {submission.is_selected ? "Winner Picked ⭐" : "Pick Winner ⭐"}
        </button>
        <button
          onClick={() => onReview({ ...submission, feedback }, "revision")}
          className="rounded-lg border border-outline-variant px-2.5 py-1.5 text-[11px] font-bold text-on-surface-variant hover:border-orange-400 hover:text-orange-600"
        >
          Needs changes
        </button>
        <button
          onClick={() => onReview({ ...submission, feedback }, "rejected")}
          className="rounded-lg border border-outline-variant px-2.5 py-1.5 text-[11px] font-bold text-on-surface-variant hover:border-red-400 hover:text-red-600"
        >
          Reject
        </button>
      </div>
    </div>
  );
}

function SubmissionsReviewPanel({
  submissions,
  days,
  onReview,
}: {
  submissions: Row[];
  days: Row[];
  onReview: (day: Row, submission: Row, status: "approved" | "rejected" | "revision" | "selected") => Promise<void> | void;
}) {
  const [filter, setFilter] = useState<"all" | "pending" | "selected" | "revision">("all");
  const [search, setSearch] = useState("");

  const daysById = useMemo(() => {
    const map: Record<string, Row> = {};
    for (const d of days) map[d.id] = d;
    return map;
  }, [days]);

  const filtered = useMemo(() => {
    return submissions.filter((s) => {
      const day = daysById[s.day_id];
      if (filter === "pending" && s.status !== "pending" && s.status !== "submitted") return false;
      if (filter === "selected" && !s.is_selected && s.status !== "selected") return false;
      if (filter === "revision" && s.status !== "revision") return false;

      if (search) {
        const query = search.toLowerCase();
        const studentName = String(s.student?.full_name || "").toLowerCase();
        const theme = String(day?.theme || "").toLowerCase();
        const dayNumber = String(day?.day_number || "");
        if (!studentName.includes(query) && !theme.includes(query) && !dayNumber.includes(query)) {
          return false;
        }
      }
      return true;
    });
  }, [submissions, daysById, filter, search]);

  const counts = useMemo(() => {
    const pending = submissions.filter((s) => s.status === "pending" || s.status === "submitted").length;
    const selected = submissions.filter((s) => s.is_selected || s.status === "selected").length;
    const revision = submissions.filter((s) => s.status === "revision").length;
    return { all: submissions.length, pending, selected, revision };
  }, [submissions]);

  return (
    <div className="space-y-4">
      {/* Header and Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-outline-variant bg-surface-lowest p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
              filter === "all" ? "bg-primary text-on-primary" : "border border-outline-variant bg-surface-lowest text-on-surface-variant hover:bg-surface-container"
            }`}
          >
            All Submissions ({counts.all})
          </button>
          <button
            type="button"
            onClick={() => setFilter("pending")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
              filter === "pending"
                ? "bg-amber-600 text-white"
                : "border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300"
            }`}
          >
            Pending Review ({counts.pending})
          </button>
          <button
            type="button"
            onClick={() => setFilter("selected")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
              filter === "selected"
                ? "bg-emerald-600 text-white"
                : "border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
            }`}
          >
            Final Winners ({counts.selected})
          </button>
          <button
            type="button"
            onClick={() => setFilter("revision")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
              filter === "revision" ? "bg-orange-600 text-white" : "border border-outline-variant bg-surface-lowest text-on-surface-variant hover:bg-surface-container"
            }`}
          >
            Needs Changes ({counts.revision})
          </button>
        </div>

        <div className="w-full sm:w-64">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student or day…"
            className={FIELD_CLASS}
          />
        </div>
      </div>

      {/* Submissions List */}
      {submissions.length === 0 ? (
        <div className="rounded-2xl border border-outline-variant bg-surface-lowest p-12 text-center space-y-3">
          <Icon name="movie" className="text-4xl text-on-surface-variant/40" />
          <p className="text-base font-bold text-on-surface">No student video submissions yet</p>
          <p className="text-xs text-on-surface-variant max-w-md mx-auto">
            When assigned students upload their reels or videos on their portal, they will appear here automatically for you to watch, give feedback, and pick the winning post.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-outline-variant bg-surface-lowest p-8 text-center text-sm text-on-surface-variant">
          No submissions match the selected filter.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((submission) => {
            const day = daysById[submission.day_id];
            return (
              <div key={submission.id} className="rounded-2xl border border-outline-variant bg-surface-lowest p-4 sm:p-5 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/60 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-primary/10 px-2.5 py-1 text-xs font-black text-primary">
                      Day #{day?.day_number ?? "—"}
                    </span>
                    <span className="font-bold text-sm text-on-surface">{day?.theme ?? "Campaign Day"}</span>
                  </div>
                  <div className="text-xs text-on-surface-variant">
                    {submission.created_at ? new Date(submission.created_at).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—"}
                  </div>
                </div>

                <SubmissionCard
                  submission={submission}
                  onReview={(sub, status) => {
                    if (day) void onReview(day, sub, status);
                  }}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function DayEditModal({ day, onClose, onSaved }: { day: Row; onClose: () => void; onSaved: (patch: Row) => void }) {
  const [form, setForm] = useState({
    post_date: day.post_date || "",
    theme: day.theme || "",
    source_link: day.source_link || "", // Google Docs Brief Link
    research_note: day.research_note || "", // ChatGPT Link
    image_headline: day.image_headline || "", // Assets / Drive Link
    caption: day.caption || "",
    goal: day.goal || "",
    platform_plan: day.platform_plan || "",
    x_draft: day.x_draft || "",
    reel_script: day.reel_script || "",
    hashtags: day.hashtags || "",
    engagement_action: day.engagement_action || "",
    cta: day.cta || "",
    metrics_to_record: day.metrics_to_record || "",
  });
  const [showAdvanced, setShowAdvanced] = useState(
    Boolean(day.reel_script || day.engagement_action || day.hashtags || day.cta || day.goal || day.platform_plan)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!form.theme.trim()) {
      setError("Topic / Title is required.");
      return;
    }
    setSaving(true);
    setError("");
    const res = await updateCampaignDay(day.id, form);
    setSaving(false);
    if (!res.success) {
      setError(res.error || "Could not save this day.");
      return;
    }
    onSaved(form);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-2 sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-outline-variant bg-surface-lowest shadow-2xl">
        <div className="flex items-center justify-between border-b border-outline-variant bg-surface-low p-4">
          <div>
            <h3 className="text-base font-bold text-on-surface">Edit Day #{day.day_number} Plan</h3>
            <p className="text-xs text-on-surface-variant">Update the topic and your shared links (Docs, ChatGPT, Drive).</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-on-surface-variant hover:bg-surface-container">
            <Icon name="close" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 custom-scrollbar sm:p-6 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLASS}>Post Date</label>
              <input
                type="date"
                value={form.post_date}
                onChange={(e) => setForm({ ...form, post_date: e.target.value })}
                className={FIELD_CLASS}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Topic / Title * (Required)</label>
              <input
                value={form.theme}
                onChange={(e) => setForm({ ...form, theme: e.target.value })}
                className={FIELD_CLASS}
                placeholder="e.g. 3 Free AI Tools You Didn't Know Existed"
                required
              />
            </div>
          </div>

          {/* Quick Sharing Links */}
          <div className="space-y-3 rounded-xl border border-primary/20 bg-primary/5 p-3.5">
            <p className="text-xs font-black text-primary flex items-center gap-1.5">
              <Icon name="link" className="text-sm" /> Quick Sharing Links for Students
            </p>

            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-bold text-on-surface">
                <Icon name="description" className="text-xs text-blue-600" /> Google Docs Brief / Requirements Link
              </label>
              <input
                value={form.source_link}
                onChange={(e) => setForm({ ...form, source_link: e.target.value })}
                className={FIELD_CLASS}
                placeholder="https://docs.google.com/document/d/... (Full guidelines & brief)"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-bold text-on-surface">
                <Icon name="smart_toy" className="text-xs text-emerald-600" /> ChatGPT Chat / Script Link
              </label>
              <input
                value={form.research_note}
                onChange={(e) => setForm({ ...form, research_note: e.target.value })}
                className={FIELD_CLASS}
                placeholder="https://chatgpt.com/share/... (ChatGPT conversation or prompt link)"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-bold text-on-surface">
                <Icon name="folder_open" className="text-xs text-amber-600" /> Google Drive Assets / Raw Footage Link
              </label>
              <input
                value={form.image_headline}
                onChange={(e) => setForm({ ...form, image_headline: e.target.value })}
                className={FIELD_CLASS}
                placeholder="https://drive.google.com/... (Raw videos, logos, audio, images)"
              />
            </div>
          </div>

          <div>
            <label className={LABEL_CLASS}>Quick Note / Instructions for Students (Optional)</label>
            <textarea
              rows={2}
              value={form.caption}
              onChange={(e) => setForm({ ...form, caption: e.target.value })}
              className={FIELD_CLASS}
              placeholder="e.g. Please watch the first scene in the doc and record demo..."
            />
          </div>

          {/* Optional Advanced Fields Accordion */}
          <div className="border-t border-outline-variant/60 pt-3">
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
            >
              <Icon name={showAdvanced ? "expand_less" : "expand_more"} className="text-sm" />
              {showAdvanced ? "Hide Advanced Content Fields" : "+ Optional: Advanced Fields (Hook, Script, Hashtags, CTA)"}
            </button>

            {showAdvanced && (
              <div className="mt-3 space-y-3 rounded-xl border border-outline-variant bg-surface-low/40 p-3.5">
                <div>
                  <label className={LABEL_CLASS}>Hook Text (First 3-5 Seconds)</label>
                  <textarea
                    rows={2}
                    value={form.engagement_action}
                    onChange={(e) => setForm({ ...form, engagement_action: e.target.value })}
                    className={FIELD_CLASS}
                    placeholder="Attention-grabbing opening hook..."
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Full Reel Script / Scene Breakdown</label>
                  <textarea
                    rows={4}
                    value={form.reel_script}
                    onChange={(e) => setForm({ ...form, reel_script: e.target.value })}
                    className={FIELD_CLASS}
                    placeholder="Scene 1: Hook... Scene 2: Problem... Scene 3: Solution..."
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className={LABEL_CLASS}>Hashtags</label>
                    <input
                      value={form.hashtags}
                      onChange={(e) => setForm({ ...form, hashtags: e.target.value })}
                      className={FIELD_CLASS}
                      placeholder="#AI #Automation #Growth"
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Call To Action (CTA)</label>
                    <input
                      value={form.cta}
                      onChange={(e) => setForm({ ...form, cta: e.target.value })}
                      className={FIELD_CLASS}
                      placeholder="Comment TOOLS for link"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {error && <p className="rounded-lg bg-red-100 p-2.5 text-xs font-semibold text-red-700">{error}</p>}
        </div>

        <div className="flex gap-3 border-t border-outline-variant bg-surface-low p-4">
          <button
            onClick={() => void submit()}
            disabled={saving || !form.theme.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-bold text-on-primary hover:bg-primary-container disabled:opacity-50"
          >
            <Icon name={saving ? "sync" : "save"} className={`text-[18px] ${saving ? "animate-spin" : ""}`} />
            {saving ? "Saving…" : "Save day"}
          </button>
          <button
            onClick={onClose}
            className="rounded-lg border border-outline-variant px-5 py-2 text-sm font-bold text-on-surface-variant hover:bg-surface-container"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

function DayAddModal({
  campaign,
  days,
  onClose,
  onAdded,
}: {
  campaign: Row;
  days: Row[];
  onClose: () => void;
  onAdded: () => Promise<void>;
}) {
  const lastDay = days.length > 0 ? days[days.length - 1] : null;
  const nextDayNumber = Math.max(0, ...days.map((d) => Number(d.day_number) || 0)) + 1;

  const defaultDate = (() => {
    if (lastDay?.post_date) {
      const d = new Date(`${lastDay.post_date}T00:00:00Z`);
      if (!Number.isNaN(d.getTime())) {
        d.setUTCDate(d.getUTCDate() + 1);
        return d.toISOString().slice(0, 10);
      }
    }
    if (campaign?.period_start) {
      const d = new Date(`${campaign.period_start}T00:00:00Z`);
      if (!Number.isNaN(d.getTime())) {
        d.setUTCDate(d.getUTCDate() + nextDayNumber - 1);
        return d.toISOString().slice(0, 10);
      }
    }
    return new Date().toISOString().slice(0, 10);
  })();

  const [form, setForm] = useState({
    day_number: String(nextDayNumber),
    post_date: defaultDate,
    theme: "",
    doc_url: "", // Google Docs Brief Link
    chatgpt_url: "", // ChatGPT Link
    assets_url: "", // Google Drive Assets Link
    note: "", // Quick Note / Instructions
    // Advanced fields (optional)
    hook: "",
    prompt: "",
    script: "",
    hashtags: "",
    cta: "",
    goal: "",
    platform_plan: "",
    visible_to_students: true,
  });
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!form.theme.trim()) {
      setError("Topic / Title is required.");
      return;
    }
    setSaving(true);
    setError("");
    const res = await addCampaignDay(campaign.id, {
      day_number: Number(form.day_number) || nextDayNumber,
      post_date: form.post_date,
      theme: form.theme,
      source_link: form.doc_url,
      research_note: form.chatgpt_url,
      image_headline: form.assets_url,
      caption: form.note,
      engagement_action: form.hook,
      reel_script: form.script,
      hashtags: form.hashtags,
      cta: form.cta,
      goal: form.goal,
      platform_plan: form.platform_plan,
      visible_to_students: form.visible_to_students,
    });
    setSaving(false);
    if (!res.success) {
      setError(res.error || "Could not add this day.");
      return;
    }
    await onAdded();
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-2 sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-outline-variant bg-surface-lowest shadow-2xl">
        <div className="flex items-center justify-between border-b border-outline-variant bg-surface-low p-4">
          <div>
            <h3 className="text-base font-bold text-on-surface">Add Day #{form.day_number} Plan</h3>
            <p className="text-xs text-on-surface-variant">Just enter the Title and paste your links (Docs, ChatGPT, Drive).</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-on-surface-variant hover:bg-surface-container">
            <Icon name="close" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 custom-scrollbar sm:p-6 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLASS}>Day Number *</label>
              <input
                type="number"
                min="1"
                value={form.day_number}
                onChange={(e) => setForm({ ...form, day_number: e.target.value })}
                className={FIELD_CLASS}
              />
            </div>
            <div>
              <label className={LABEL_CLASS}>Post Date</label>
              <input
                type="date"
                value={form.post_date}
                onChange={(e) => setForm({ ...form, post_date: e.target.value })}
                className={FIELD_CLASS}
              />
            </div>
          </div>

          <div>
            <label className={LABEL_CLASS}>Topic / Title * (Required)</label>
            <input
              value={form.theme}
              onChange={(e) => setForm({ ...form, theme: e.target.value })}
              className={FIELD_CLASS}
              placeholder="e.g. 3 Free AI Tools You Didn't Know Existed"
              required
              autoFocus
            />
          </div>

          {/* Quick Sharing Links (Google Docs, ChatGPT, Drive Assets) */}
          <div className="space-y-3 rounded-xl border border-primary/20 bg-primary/5 p-3.5">
            <p className="text-xs font-black text-primary flex items-center gap-1.5">
              <Icon name="link" className="text-sm" /> Quick Sharing Links for Students
            </p>

            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-bold text-on-surface">
                <Icon name="description" className="text-xs text-blue-600" /> Google Docs Brief / Requirements Link (Optional)
              </label>
              <input
                value={form.doc_url}
                onChange={(e) => setForm({ ...form, doc_url: e.target.value })}
                className={FIELD_CLASS}
                placeholder="https://docs.google.com/document/d/... (Full guidelines & brief)"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-bold text-on-surface">
                <Icon name="smart_toy" className="text-xs text-emerald-600" /> ChatGPT Chat / Script Link (Optional)
              </label>
              <input
                value={form.chatgpt_url}
                onChange={(e) => setForm({ ...form, chatgpt_url: e.target.value })}
                className={FIELD_CLASS}
                placeholder="https://chatgpt.com/share/... (ChatGPT conversation or prompt link)"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-bold text-on-surface">
                <Icon name="folder_open" className="text-xs text-amber-600" /> Google Drive Assets / Raw Footage Link (Optional)
              </label>
              <input
                value={form.assets_url}
                onChange={(e) => setForm({ ...form, assets_url: e.target.value })}
                className={FIELD_CLASS}
                placeholder="https://drive.google.com/... (Raw videos, logos, audio, images)"
              />
            </div>
          </div>

          <div>
            <label className={LABEL_CLASS}>Quick Note / Instructions for Students (Optional)</label>
            <textarea
              rows={2}
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              className={FIELD_CLASS}
              placeholder="e.g. Please read the Google Doc carefully and follow Scene 1..."
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="visible_students"
              checked={form.visible_to_students}
              onChange={(e) => setForm({ ...form, visible_to_students: e.target.checked })}
              className="h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary cursor-pointer"
            />
            <label htmlFor="visible_students" className="text-xs font-bold text-on-surface cursor-pointer">
              Share with students immediately (Active on their portal)
            </label>
          </div>

          {/* Optional Advanced Fields Accordion */}
          <div className="border-t border-outline-variant/60 pt-3">
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
            >
              <Icon name={showAdvanced ? "expand_less" : "expand_more"} className="text-sm" />
              {showAdvanced ? "Hide Advanced Content Fields" : "+ Optional: Advanced Fields (Hook, Script, Hashtags, CTA)"}
            </button>

            {showAdvanced && (
              <div className="mt-3 space-y-3 rounded-xl border border-outline-variant bg-surface-low/40 p-3.5">
                <div>
                  <label className={LABEL_CLASS}>Hook Text (First 3-5 Seconds)</label>
                  <textarea
                    rows={2}
                    value={form.hook}
                    onChange={(e) => setForm({ ...form, hook: e.target.value })}
                    className={FIELD_CLASS}
                    placeholder="Attention-grabbing opening hook..."
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Full Reel Script / Scene Breakdown</label>
                  <textarea
                    rows={4}
                    value={form.script}
                    onChange={(e) => setForm({ ...form, script: e.target.value })}
                    className={FIELD_CLASS}
                    placeholder="Scene 1: Hook... Scene 2: Problem... Scene 3: Solution..."
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className={LABEL_CLASS}>Hashtags</label>
                    <input
                      value={form.hashtags}
                      onChange={(e) => setForm({ ...form, hashtags: e.target.value })}
                      className={FIELD_CLASS}
                      placeholder="#AI #Automation #Growth"
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Call To Action (CTA)</label>
                    <input
                      value={form.cta}
                      onChange={(e) => setForm({ ...form, cta: e.target.value })}
                      className={FIELD_CLASS}
                      placeholder="Comment TOOLS for link"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {error && <p className="rounded-lg bg-red-100 p-2.5 text-xs font-semibold text-red-700">{error}</p>}
        </div>

        <div className="flex gap-3 border-t border-outline-variant bg-surface-low p-4">
          <button
            onClick={() => void submit()}
            disabled={saving || !form.theme.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-bold text-on-primary hover:bg-primary-container disabled:opacity-50"
          >
            <Icon name={saving ? "sync" : "add"} className={`text-[18px] ${saving ? "animate-spin" : ""}`} />
            {saving ? "Adding…" : "Add day"}
          </button>
          <button
            onClick={onClose}
            className="rounded-lg border border-outline-variant px-5 py-2 text-sm font-bold text-on-surface-variant hover:bg-surface-container"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

/** Turns a Google Drive share link into a direct thumbnail URL so the plan image can be previewed. */
function previewImageUrl(url: string) {
  const trimmed = url.trim();
  const driveId = trimmed.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]+)/)?.[1];
  if (driveId) return `https://drive.google.com/thumbnail?id=${driveId}&sz=w1000`;
  return trimmed;
}

function addDaysIso(iso: string, offset: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

/** One plan image → a whole week (7 day slots) that students upload into. */
function WeekPlanModal({
  campaign,
  days,
  onClose,
  onAdded,
}: {
  campaign: Row;
  days: Row[];
  onClose: () => void;
  onAdded: (count: number) => Promise<void>;
}) {
  const maxDay = Math.max(0, ...days.map((d) => Number(d.day_number) || 0));
  const firstDayNumber = maxDay + 1;
  const weekNumber = Math.ceil(firstDayNumber / 7);
  const lastDay = days.reduce<Row | null>((best, d) => (!best || Number(d.day_number) > Number(best.day_number) ? d : best), null);

  const defaultStart = (() => {
    if (lastDay?.post_date) {
      const next = addDaysIso(lastDay.post_date, 1);
      if (next) return next;
    }
    if (campaign?.period_start) {
      const fromStart = addDaysIso(campaign.period_start, firstDayNumber - 1);
      if (fromStart) return fromStart;
    }
    return new Date().toISOString().slice(0, 10);
  })();

  const [imageUrl, setImageUrl] = useState("");
  const [startDate, setStartDate] = useState(defaultStart);
  const [slotCount, setSlotCount] = useState(7);
  const [weekTitle, setWeekTitle] = useState(`Week ${weekNumber}`);
  const [topics, setTopics] = useState<string[]>(Array(7).fill(""));
  const [docUrl, setDocUrl] = useState("");
  const [note, setNote] = useState("");
  const [imageFailed, setImageFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const validUrl = /^https?:\/\/\S+$/i.test(imageUrl.trim());

  async function submit() {
    if (!validUrl) {
      setError("Paste a valid image URL (starting with http:// or https://).");
      return;
    }
    setSaving(true);
    setError("");
    const rows = Array.from({ length: slotCount }, (_, i) => {
      const dayNumber = firstDayNumber + i;
      const topic = topics[i]?.trim();
      return {
        post_date: addDaysIso(startDate, i) || null,
        theme: topic || `${weekTitle.trim() || `Week ${weekNumber}`} · Day ${dayNumber}`,
        image_headline: imageUrl.trim(),
        source_link: docUrl.trim(),
        caption: note.trim() || "See the weekly plan image for today's task, then upload your work in this slot.",
      };
    });
    const res = await appendCampaignDays(campaign.id, rows);
    setSaving(false);
    if (!res.success) {
      setError(res.error || "Could not create the weekly plan.");
      return;
    }
    await onAdded(res.addedCount);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-2 sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-outline-variant bg-surface-lowest shadow-2xl">
        <div className="flex items-center justify-between border-b border-outline-variant bg-surface-low p-4">
          <div>
            <h3 className="text-base font-bold text-on-surface">
              Weekly Plan · Days {firstDayNumber}–{firstDayNumber + slotCount - 1}
            </h3>
            <p className="text-xs text-on-surface-variant">Paste the week&apos;s plan image URL. A slot is created for every day so students can upload.</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-on-surface-variant hover:bg-surface-container">
            <Icon name="close" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 custom-scrollbar sm:p-6">
          <div>
            <label className={LABEL_CLASS}>Weekly Plan Image URL * (Required)</label>
            <input
              value={imageUrl}
              onChange={(e) => {
                setImageUrl(e.target.value);
                setImageFailed(false);
              }}
              className={FIELD_CLASS}
              placeholder="https://... (image link or Google Drive share link)"
              autoFocus
            />
            {validUrl && (
              <div className="mt-2 overflow-hidden rounded-xl border border-outline-variant bg-surface-low">
                {imageFailed ? (
                  <p className="p-3 text-xs text-on-surface-variant">
                    Preview not available (the link may need to be public). Students will still get this link in every slot.
                  </p>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={previewImageUrl(imageUrl)}
                    alt="Weekly plan preview"
                    className="max-h-64 w-full object-contain"
                    onError={() => setImageFailed(true)}
                  />
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className={LABEL_CLASS}>Week Title</label>
              <input value={weekTitle} onChange={(e) => setWeekTitle(e.target.value)} className={FIELD_CLASS} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Start Date (Day {firstDayNumber})</label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={FIELD_CLASS} />
            </div>
            <div>
              <label className={LABEL_CLASS}>Day Slots</label>
              <select value={slotCount} onChange={(e) => setSlotCount(Number(e.target.value))} className={FIELD_CLASS}>
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? "day" : "days"}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-primary/20 bg-primary/5 p-3.5">
            <p className="flex items-center gap-1.5 text-xs font-black text-primary">
              <Icon name="date_range" className="text-sm" /> Day slots (topic is optional)
            </p>
            {Array.from({ length: slotCount }, (_, i) => {
              const dayNumber = firstDayNumber + i;
              const date = addDaysIso(startDate, i);
              return (
                <div key={i} className="flex items-center gap-2">
                  <span className="w-28 shrink-0 text-[11px] font-bold text-on-surface">
                    Day {dayNumber}
                    <span className="ml-1 font-normal text-on-surface-variant">{date ? formatDate(date) : ""}</span>
                  </span>
                  <input
                    value={topics[i]}
                    onChange={(e) => setTopics((current) => current.map((t, idx) => (idx === i ? e.target.value : t)))}
                    className={FIELD_CLASS}
                    placeholder={`${weekTitle.trim() || `Week ${weekNumber}`} · Day ${dayNumber}`}
                  />
                </div>
              );
            })}
          </div>

          <div>
            <label className={LABEL_CLASS}>Google Docs Brief Link (Optional, same for the whole week)</label>
            <input value={docUrl} onChange={(e) => setDocUrl(e.target.value)} className={FIELD_CLASS} placeholder="https://docs.google.com/document/d/..." />
          </div>

          <div>
            <label className={LABEL_CLASS}>Note / Instructions for Students (Optional)</label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={FIELD_CLASS}
              placeholder="e.g. Follow the plan image for each day and upload before 9 PM."
            />
          </div>

          <p className="text-[11px] text-on-surface-variant">All slots are shared with students immediately.</p>

          {error && <p className="rounded-lg bg-red-100 p-2.5 text-xs font-semibold text-red-700">{error}</p>}
        </div>

        <div className="flex gap-3 border-t border-outline-variant bg-surface-low p-4">
          <button
            onClick={() => void submit()}
            disabled={saving || !validUrl}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-bold text-on-primary hover:bg-primary-container disabled:opacity-50"
          >
            <Icon name={saving ? "sync" : "date_range"} className={`text-[18px] ${saving ? "animate-spin" : ""}`} />
            {saving ? "Creating…" : `Create ${slotCount} day slots`}
          </button>
          <button
            onClick={onClose}
            className="rounded-lg border border-outline-variant px-5 py-2 text-sm font-bold text-on-surface-variant hover:bg-surface-container"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

function UploadChoiceModal({
  choice,
  daysCount,
  onClose,
  onAppend,
  onReplace,
}: {
  choice: { parsed: any; file: File };
  daysCount: number;
  onClose: () => void;
  onAppend: () => Promise<void>;
  onReplace: () => Promise<void>;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-md rounded-2xl border border-outline-variant bg-surface-lowest p-6 shadow-2xl">
        <div className="flex items-center gap-2 text-primary font-bold text-base">
          <Icon name="playlist_add" className="text-xl" />
          <span>Import {choice.parsed.days.length} Days</span>
        </div>
        <p className="mt-2 text-xs text-on-surface-variant leading-relaxed">
          This campaign currently has <strong>{daysCount} planned days</strong>. How would you like to import the new sheet (&quot;{choice.parsed.sheetName}&quot;)?
        </p>

        <div className="mt-5 space-y-3">
          <button
            type="button"
            onClick={() => void onAppend()}
            className="w-full text-left rounded-xl border border-primary/30 bg-primary/5 p-3.5 hover:bg-primary/10 transition-colors"
          >
            <div className="flex items-center justify-between font-bold text-xs text-primary">
              <span>➕ Append to existing days (Recommended)</span>
              <span className="text-[10px] uppercase bg-primary/20 px-2 py-0.5 rounded-full font-bold">Safe</span>
            </div>
            <p className="mt-1 text-[11px] text-on-surface-variant">
              Keeps existing Day #1 - #{daysCount} and student submissions intact. Adds new days starting at Day #{daysCount + 1}.
            </p>
          </button>

          <button
            type="button"
            onClick={() => void onReplace()}
            className="w-full text-left rounded-xl border border-red-200 bg-red-50/50 p-3.5 hover:bg-red-100/60 transition-colors dark:border-red-900/60 dark:bg-red-950/20"
          >
            <div className="font-bold text-xs text-red-700 dark:text-red-400">
              ⚠️ Replace entire plan
            </div>
            <p className="mt-1 text-[11px] text-on-surface-variant">
              Deletes current days and replaces them completely with the uploaded sheet.
            </p>
          </button>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-outline-variant px-4 py-1.5 text-xs font-bold text-on-surface-variant hover:bg-surface-container"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

function TeamPanel({
  campaign,
  members,
  role,
  onReload,
  setToast,
}: {
  campaign: Row;
  members: Row[];
  role: string;
  onReload: () => Promise<void>;
  setToast: (state: ToastState) => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Row[]>([]);
  const [searching, setSearching] = useState(false);
  const [assigning, setAssigning] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [mode, setMode] = useState<"existing" | "new">("existing");
  const [newStudent, setNewStudent] = useState({ full_name: "", email: "", phone: "", password: "" });
  const [creating, setCreating] = useState(false);
  const [duplicates, setDuplicates] = useState<Row[]>([]);
  const [createError, setCreateError] = useState("");
  const [checkingDuplicate, setCheckingDuplicate] = useState(false);

  useEffect(() => {
    if (mode !== "existing") return;
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      const res = await searchCampaignStudents(query, 30);
      if (cancelled) return;
      if (res.success) setResults(res.students as Row[]);
      setSearching(false);
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, mode]);

  async function assign(student: Row) {
    setAssigning(student.id);
    const res = await addCampaignMember(campaign.id, student.id, "");
    setAssigning(null);
    if (!res.success) {
      setToast({ type: "error", message: res.error || "Could not assign this student." });
      return;
    }
    setQuery("");
    await onReload();
    const wasInactive = student.status === "rejected" || student.status === "inactive";
    setToast({
      type: "success",
      message: wasInactive
        ? `${student.full_name || "Student"} account activated & assigned to campaign!`
        : `${student.full_name || "Student"} assigned to campaign.`,
    });
  }

  async function remove(member: Row) {
    if (!confirm(`Remove ${member.student?.full_name || "this student"} from the campaign?`)) return;
    const res = await removeCampaignMember(member.id);
    if (!res.success) {
      setToast({ type: "error", message: res.error || "Could not remove this student." });
      return;
    }
    await onReload();
    setToast({ type: "success", message: "Student removed" });
  }

  async function reimportPlan(file: File) {
    setUploading(true);
    try {
      const buffer = await file.arrayBuffer();
      const parsed = await parseCampaignPlan(buffer);
      if (parsed.days.length === 0) {
        setToast({ type: "error", message: parsed.warnings[0] || "No day rows found in this file." });
        return;
      }
      if (!confirm(`Replace the current day plan with ${parsed.days.length} days from "${parsed.sheetName}"? Existing approvals on those days will be lost.`)) {
        return;
      }
      const res = await replaceCampaignDays(campaign.id, parsed.days);
      if (!res.success) {
        setToast({ type: "error", message: res.error || "Import failed." });
        return;
      }
      await onReload();
      setToast({ type: "success", message: `Imported ${res.dayCount} days` });
    } finally {
      setUploading(false);
    }
  }

  async function setRegistration(member: Row, status: "pending" | "registered" | "approved" | "rejected") {
    const res = await setMemberRegistration(member.id, status);
    if (!res.success) {
      setToast({ type: "error", message: res.error || "Could not update the registration." });
      return;
    }
    await onReload();
    setToast({
      type: "success",
      message:
        status === "approved"
          ? `${member.student?.full_name || "Student"} approved — they can now see shared days`
          : `Registration marked ${status}`,
    });
  }

  async function saveMenus(member: Row, menus: Record<string, boolean>) {
    const res = await setMemberMenus(member.id, menus);
    if (!res.success) {
      setToast({ type: "error", message: res.error || "Could not update this student's menus." });
      return;
    }
    await onReload();
    setToast({ type: "success", message: "Student menus updated" });
  }

  /** Runs before we ever create an account, so the same person is never duplicated. */
  async function checkDuplicates() {
    if (!newStudent.email && !newStudent.phone && (!newStudent.full_name || newStudent.full_name.trim().length < 2)) {
      setDuplicates([]);
      return;
    }
    setCheckingDuplicate(true);
    const res = await findStudentDuplicates({
      email: newStudent.email,
      phone: newStudent.phone,
      full_name: newStudent.full_name,
    });
    setCheckingDuplicate(false);
    if (!res.success) return;
    const matches = (res.matches as Row[]).filter((match) => !assignedIds.has(match.id));
    setDuplicates(matches);
  }

  async function createStudent() {
    setCreating(true);
    setCreateError("");
    const res = await createCampaignStudent({ campaign_id: campaign.id, ...newStudent });
    setCreating(false);
    if (!res.success) {
      if ((res as any).duplicate) setDuplicates(((res as any).matches ?? []) as Row[]);
      setCreateError(res.error || "Could not create this student.");
      return;
    }
    const created = newStudent;
    setNewStudent({ full_name: "", email: "", phone: "", password: "" });
    setDuplicates([]);
    await onReload();
    setToast({
      type: "success",
      message: `${created.full_name} added — they can log in at /login with ${created.email}`,
    });
  }

  async function attachExisting(student: Row) {
    setCreating(true);
    setCreateError("");
    const res = await createCampaignStudent({
      campaign_id: campaign.id,
      use_existing_id: student.id,
    });
    setCreating(false);
    if (!res.success) {
      setCreateError(res.error || "Could not assign this student.");
      return;
    }
    setDuplicates([]);
    setNewStudent({ full_name: "", email: "", phone: "", password: "" });
    await onReload();
    const wasInactive = student.status === "rejected" || student.status === "inactive";
    setToast({
      type: "success",
      message: wasInactive
        ? `${student.full_name || "Student"} account activated & assigned to this campaign!`
        : `${student.full_name || "Student"} assigned to this campaign`,
    });
  }

  const assignedIds = new Set(members.map((member) => member.student_id));

  const normalizedNewEmail = (newStudent.email || "").trim().toLowerCase();
  const normalizedNewPhone = (newStudent.phone || "").replace(/\D/g, "");

  const exactDuplicates = duplicates.filter((match) => {
    const matchEmail = (match.email || "").trim().toLowerCase();
    const matchPhone = (match.phone || "").replace(/\D/g, "");
    return (
      (normalizedNewEmail && matchEmail === normalizedNewEmail) ||
      (normalizedNewPhone && normalizedNewPhone.length >= 7 && matchPhone === normalizedNewPhone)
    );
  });

  const hasExactDuplicate = exactDuplicates.length > 0;
  const nameSuggestions = duplicates.filter((match) => !exactDuplicates.some((e) => e.id === match.id));

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 sm:p-5 dark:border-emerald-800 dark:bg-emerald-950/30">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <Icon name="cloud_done" className="text-xl" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-emerald-950 dark:text-emerald-200">
                Google Drive Video Sync Active
              </h3>
              <p className="text-xs text-emerald-700 dark:text-emerald-400">
                All campaign videos are automatically uploaded directly to your central Google Drive folder with 0% Supabase storage usage.
              </p>
            </div>
          </div>
          <a
            href="https://drive.google.com/drive/folders/1uufJf0w7v5_4JGfqmMKuCZmyuqckC-tP"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-bold text-emerald-800 shadow-sm hover:bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-900 dark:text-emerald-200"
          >
            <Icon name="folder_open" className="text-[14px]" /> Open Synced Drive Folder
          </a>
        </div>
      </div>

      <div className="rounded-2xl border border-outline-variant bg-surface-lowest p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-on-surface">Assigned students</h3>
            <p className="text-xs text-on-surface-variant">{members.length} student{members.length === 1 ? "" : "s"} · a student can be on several campaigns.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={downloadCampaignTemplate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/5 px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary/10"
              title="Download pre-formatted Excel template"
            >
              <Icon name="download" className="text-[16px]" />
              Download template
            </button>
            {role === "admin" && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-outline-variant px-3 py-1.5 text-xs font-bold text-on-surface-variant hover:border-primary hover:text-primary">
                <Icon name={uploading ? "sync" : "upload_file"} className={`text-[16px] ${uploading ? "animate-spin" : ""}`} />
                {uploading ? "Importing…" : "Re-import plan"}
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  disabled={uploading}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void reimportPlan(file);
                    e.target.value = "";
                  }}
                />
              </label>
            )}
          </div>
        </div>

        <div className="mt-4 space-y-2">
          {members.length === 0 && <p className="text-sm text-on-surface-variant">No students assigned yet.</p>}
          {members.map((member) => (
            <MemberRow
              key={member.id}
              member={member}
              canManage={role === "admin"}
              onRemove={remove}
              onRegistration={setRegistration}
              onSaveMenus={saveMenus}
            />
          ))}
        </div>

        {role === "admin" ? (
        <div className="mt-5 rounded-xl border border-dashed border-outline-variant bg-surface-low p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-on-surface">Add a student</p>
            <div className="flex gap-0.5 rounded-lg border border-outline-variant bg-surface-lowest p-0.5">
              {[
                { id: "existing" as const, label: "Existing account" },
                { id: "new" as const, label: "New student" },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    setMode(item.id);
                    setCreateError("");
                    setDuplicates([]);
                  }}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    mode === item.id ? "bg-primary text-on-primary" : "text-on-surface-variant hover:text-primary"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {mode === "existing" ? (
            <>
              <div className="mt-2">
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className={FIELD_CLASS}
                  placeholder="Search student by name, email or phone (shows active & inactive accounts)…"
                />
              </div>
              {searching && <p className="mt-2 text-xs text-on-surface-variant">Searching students…</p>}
              {results.length > 0 && (
                <div className="mt-2 max-h-64 overflow-auto rounded-lg border border-outline-variant bg-surface-lowest custom-scrollbar divide-y divide-outline-variant/60">
                  {results.map((student) => {
                    const already = assignedIds.has(student.id);
                    const isInactive = student.status === "rejected" || student.status === "inactive";
                    const isPending = student.status === "pending";
                    return (
                      <div
                        key={student.id}
                        className="flex w-full items-center justify-between gap-3 p-2.5 hover:bg-surface-low transition-colors"
                      >
                        <span className="min-w-0">
                          <span className="flex items-center gap-2">
                            <span className="truncate text-sm font-bold text-on-surface">{student.full_name || "Unnamed student"}</span>
                            {isInactive ? (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                Inactive (Will Activate)
                              </span>
                            ) : isPending ? (
                              <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                                Pending
                              </span>
                            ) : (
                              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                                Active
                              </span>
                            )}
                          </span>
                          <span className="block truncate text-xs text-on-surface-variant">
                            {student.email || "No email"} {student.phone ? `· ${student.phone}` : ""}
                          </span>
                        </span>
                        <button
                          disabled={already || assigning === student.id}
                          onClick={() => void assign(student)}
                          className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition-all disabled:opacity-50 ${
                            already
                              ? "bg-surface-container text-on-surface-variant"
                              : isInactive
                              ? "bg-amber-600 text-white hover:bg-amber-700 shadow-sm"
                              : "bg-primary text-on-primary hover:bg-primary-container"
                          }`}
                        >
                          {already
                            ? "Assigned"
                            : assigning === student.id
                            ? "Activating…"
                            : isInactive
                            ? "⚡ Activate & Assign"
                            : "+ Assign"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <div className="mt-2 space-y-2">
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label className={LABEL_CLASS}>Student name</label>
                  <input
                    value={newStudent.full_name}
                    onChange={(e) => setNewStudent({ ...newStudent, full_name: e.target.value })}
                    onBlur={() => void checkDuplicates()}
                    className={FIELD_CLASS}
                    placeholder="Full name (e.g. Arham)"
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Email (their login)</label>
                  <input
                    type="email"
                    value={newStudent.email}
                    onChange={(e) => setNewStudent({ ...newStudent, email: e.target.value })}
                    onBlur={() => void checkDuplicates()}
                    className={FIELD_CLASS}
                    placeholder="student@email.com"
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Phone</label>
                  <input
                    value={newStudent.phone}
                    onChange={(e) => setNewStudent({ ...newStudent, phone: e.target.value })}
                    onBlur={() => void checkDuplicates()}
                    className={FIELD_CLASS}
                    placeholder="03xx-xxxxxxx"
                  />
                </div>
                <div>
                  <label className={LABEL_CLASS}>Password</label>
                  <input
                    value={newStudent.password}
                    onChange={(e) => setNewStudent({ ...newStudent, password: e.target.value })}
                    className={FIELD_CLASS}
                    placeholder="At least 8 characters"
                  />
                </div>
              </div>

              <p className="text-[11px] text-on-surface-variant">
                The student logs in at <span className="font-bold">/login</span> with this email and password — no separate
                application or registration needed. {checkingDuplicate && "Checking for an existing account…"}
              </p>

              {/* Exact duplicates: account with the same email or phone */}
              {exactDuplicates.length > 0 && (
                <div className="rounded-lg border border-red-300 bg-red-50 p-2.5 dark:border-red-800 dark:bg-red-950/40">
                  <p className="text-[11px] font-bold text-red-900 dark:text-red-200">
                    Existing account with this email/phone found! Click below to assign them directly:
                  </p>
                  <div className="mt-1.5 space-y-1">
                    {exactDuplicates.map((match) => {
                      const isInactive = match.status === "rejected" || match.status === "inactive";
                      return (
                        <div key={match.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-white/80 p-2 dark:bg-surface-lowest">
                          <span className="min-w-0">
                            <span className="flex items-center gap-1.5">
                              <span className="block truncate text-xs font-bold text-on-surface">{match.full_name || "Unnamed"}</span>
                              {isInactive && (
                                <span className="rounded bg-amber-100 px-1.5 py-0.2 text-[9px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                                  Inactive
                                </span>
                              )}
                            </span>
                            <span className="block truncate text-[11px] text-on-surface-variant">
                              {match.email || match.phone || "—"}
                            </span>
                          </span>
                          <button
                            onClick={() => void attachExisting(match)}
                            disabled={creating || assignedIds.has(match.id)}
                            className="shrink-0 rounded-md bg-amber-600 hover:bg-amber-700 px-2.5 py-1 text-[11px] font-bold text-white disabled:opacity-50 shadow-sm"
                          >
                            {assignedIds.has(match.id)
                              ? "Already on campaign"
                              : creating
                              ? "Activating…"
                              : isInactive
                              ? "⚡ Activate & Assign"
                              : "Assign Existing"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Name-only suggestions: different email */}
              {nameSuggestions.length > 0 && exactDuplicates.length === 0 && (
                <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-2.5 dark:border-blue-900/50 dark:bg-blue-950/30">
                  <p className="text-[11px] font-bold text-blue-900 dark:text-blue-200">
                    Similar name in directory (different email). If this is a new student, you can proceed with the button below, or assign the existing profile:
                  </p>
                  <div className="mt-1.5 space-y-1">
                    {nameSuggestions.map((match) => {
                      const isInactive = match.status === "rejected" || match.status === "inactive";
                      return (
                        <div key={match.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-white/80 p-2 dark:bg-surface-lowest">
                          <span className="min-w-0">
                            <span className="flex items-center gap-1.5">
                              <span className="block truncate text-xs font-bold text-on-surface">{match.full_name || "Unnamed"}</span>
                              {isInactive && (
                                <span className="rounded bg-amber-100 px-1.5 py-0.2 text-[9px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                                  Inactive
                                </span>
                              )}
                            </span>
                            <span className="block truncate text-[11px] text-on-surface-variant">
                              {match.email || match.phone || "—"}
                            </span>
                          </span>
                          <button
                            onClick={() => void attachExisting(match)}
                            disabled={creating || assignedIds.has(match.id)}
                            className="shrink-0 rounded-md bg-amber-600 hover:bg-amber-700 px-2.5 py-1 text-[11px] font-bold text-white disabled:opacity-50 shadow-sm"
                          >
                            {assignedIds.has(match.id)
                              ? "Already on campaign"
                              : creating
                              ? "Activating…"
                              : isInactive
                              ? "⚡ Activate & Assign"
                              : "Assign Existing"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {createError && <p className="rounded-lg bg-error/10 px-3 py-2 text-xs font-semibold text-error">{createError}</p>}

              <button
                onClick={() => void createStudent()}
                disabled={creating || hasExactDuplicate || !newStudent.full_name.trim() || !newStudent.email.trim() || newStudent.password.length < 8}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-on-primary hover:bg-primary-container disabled:opacity-50"
              >
                <Icon name={creating ? "sync" : "person_add"} className={`text-[16px] ${creating ? "animate-spin" : ""}`} />
                {creating ? "Creating…" : "Create student & add to campaign"}
              </button>
            </div>
          )}
        </div>
        ) : (
          <div className="mt-5 flex items-start gap-2 rounded-xl border border-dashed border-outline-variant bg-surface-low p-3">
            <Icon name="lock" className="mt-0.5 shrink-0 text-[15px] text-on-surface-variant" />
            <p className="text-[11px] font-semibold text-on-surface-variant">
              Only an admin can add or remove students on a campaign. Ask your admin to assign someone.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

const REGISTRATION_TONE: Record<string, { label: string; tone: string }> = {
  pending: { label: "Not registered", tone: "bg-surface-container text-on-surface-variant border-outline-variant" },
  registered: { label: "Awaiting approval", tone: "bg-amber-50 text-amber-700 border-amber-200" },
  approved: { label: "Approved", tone: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  rejected: { label: "Rejected", tone: "bg-red-50 text-red-700 border-red-200" },
};

const MENU_LABELS: { key: "plan" | "submit" | "history"; label: string }[] = [
  { key: "plan", label: "Plan" },
  { key: "submit", label: "Submit" },
  { key: "history", label: "History" },
];

function MemberRow({
  member,
  canManage,
  onRemove,
  onRegistration,
  onSaveMenus,
}: {
  member: Row;
  canManage: boolean;
  onRemove: (member: Row) => Promise<void>;
  onRegistration: (member: Row, status: "pending" | "registered" | "approved" | "rejected") => Promise<void>;
  onSaveMenus: (member: Row, menus: Record<string, boolean>) => Promise<void>;
}) {
  const registration = member.registration_status || "pending";
  const tone = REGISTRATION_TONE[registration] ?? REGISTRATION_TONE.pending;
  const menus = (member.menu_permissions && typeof member.menu_permissions === "object" ? member.menu_permissions : {}) as Record<string, boolean>;
  const handleList = Object.keys(member.social_handles ?? {});

  return (
    <div className="rounded-xl border border-outline-variant bg-surface-low p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-on-surface">{member.student?.full_name || "Unnamed student"}</p>
          <p className="truncate text-xs text-on-surface-variant">{member.student?.email || member.student?.phone || "—"}</p>
          {handleList.length > 0 && (
            <p className="mt-1 truncate text-[11px] text-on-surface-variant">
              Registered handles: {handleList.map((key) => `${key}${member.social_handles[key] ? ` (${member.social_handles[key]})` : ""}`).join(", ")}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${tone.tone}`}>{tone.label}</span>
          {registration !== "approved" && (
            <button
              onClick={() => void onRegistration(member, "approved")}
              className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
            >
              Approve
            </button>
          )}
          {registration === "approved" && (
            <button
              onClick={() => void onRegistration(member, "rejected")}
              className="rounded-lg border border-outline-variant px-2.5 py-1 text-[11px] font-bold text-on-surface-variant hover:border-red-300 hover:text-red-600"
            >
              Revoke
            </button>
          )}
          {canManage && (
            <button onClick={() => void onRemove(member)} className="rounded-lg p-1.5 text-red-500 hover:bg-red-50" title="Remove">
              <Icon name="close" className="text-[16px]" />
            </button>
          )}
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-outline-variant/50 pt-2">
        <span className="text-[11px] font-bold text-on-surface-variant">Menus:</span>
        {MENU_LABELS.map((item) => {
          const on = menus[item.key] !== false;
          return (
            <button
              key={item.key}
              role="switch"
              aria-checked={on}
              onClick={() => void onSaveMenus(member, { ...menus, [item.key]: !on })}
              className={`rounded-full border px-2 py-0.5 text-[11px] font-bold transition-colors ${
                on ? "border-primary/30 bg-primary/10 text-primary" : "border-outline-variant bg-surface-lowest text-on-surface-variant line-through"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
