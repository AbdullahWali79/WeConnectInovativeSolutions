/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { type ToastState } from "@/components/toast";
import { toPng } from "html-to-image";
import {
  setDayPublished,
  toggleWinnerSubmission,
  deleteSubmissionByAdmin,
  setSubmissionFeedback,
} from "@/app/admin/social-media-campaigns/actions";
import { extractSubmissionLinks } from "@/lib/proof-links";

type Row = any;

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short" });
}

export function SheetTrackerPanel({
  campaign,
  days,
  members,
  submissions,
  onReload,
  onAddDay,
  onAddWeek,
  onEditDay,
  setToast,
}: {
  campaign: Row;
  days: Row[];
  members: Row[];
  submissions: Row[];
  onReload: () => Promise<void>;
  onAddDay?: () => void;
  onAddWeek?: () => void;
  onEditDay?: (day: Row) => void;
  setToast: (toast: ToastState) => void;
}) {
  const [selectedWeek, setSelectedWeek] = useState<number | "all">("all");
  const [activeDayDetail, setActiveDayDetail] = useState<Row | null>(null);
  const [busySubId, setBusySubId] = useState<string | null>(null);
  // Review comment popup: which submission is being commented on.
  const [commentTarget, setCommentTarget] = useState<{ sub: Row; day: Row; member: Row } | null>(null);
  const [commentText, setCommentText] = useState("");
  const [savingComment, setSavingComment] = useState(false);
  const [editingPublishDayId, setEditingPublishDayId] = useState<string | null>(null);
  const [publishedUrlInput, setPublishedUrlInput] = useState("");
  const [savingPublish, setSavingPublish] = useState(false);
  const [showAttendanceCards, setShowAttendanceCards] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  // Rows are compact by default so the admin sees many days at once; each row can be expanded.
  const [rowsExpandedByDefault, setRowsExpandedByDefault] = useState(false);
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [isExportingAttendancePng, setIsExportingAttendancePng] = useState(false);
  const attendanceCardRef = useRef<HTMLDivElement>(null);
  const sheetScrollRef = useRef<HTMLDivElement>(null);

  // Mouse wheel scrolls the sheet sideways (students are columns).
  // If the rows overflow vertically, the wheel scrolls rows as usual and the
  // header row (student names) or Shift+wheel scrolls sideways instead.
  useEffect(() => {
    const el = sheetScrollRef.current;
    if (!el) return;
    function onWheel(e: WheelEvent) {
      if (!el || e.ctrlKey || e.shiftKey) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; // trackpad already scrolls sideways
      const canScrollX = el.scrollWidth > el.clientWidth + 1;
      if (!canScrollX) return;
      const canScrollY = el.scrollHeight > el.clientHeight + 1;
      const overHeader = (e.target as HTMLElement | null)?.closest?.("thead");
      if (canScrollY && !overHeader) return;
      const atStart = el.scrollLeft <= 0 && e.deltaY < 0;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 && e.deltaY > 0;
      if (atStart || atEnd) return; // let the page scroll once the sheet hits an edge
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    }
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  async function handleExportAttendancePng() {
    setIsExportingAttendancePng(true);
    try {
      await new Promise<void>((resolve) => setTimeout(resolve, 200));
      if (!attendanceCardRef.current) throw new Error("Tracker element not ready.");

      const dataUrl = await toPng(attendanceCardRef.current, {
        cacheBust: true,
        backgroundColor: "#0B1329",
        pixelRatio: 2,
      });

      const campName = (campaign?.client_name || campaign?.campaign_name || "campaign")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-");

      const link = document.createElement("a");
      link.download = `weconnect-attendance-${campName}-${todayIso()}.png`;
      link.href = dataUrl;
      link.click();

      setToast({ type: "success", message: "📸 Attendance card image downloaded!" });
    } catch (err: any) {
      setToast({ type: "error", message: err?.message || "Could not generate attendance image." });
    } finally {
      setIsExportingAttendancePng(false);
    }
  }

  const [exportingDay, setExportingDay] = useState<Row | null>(null);
  const [isExportingTaskPng, setIsExportingTaskPng] = useState(false);
  const taskCardRef = useRef<HTMLDivElement>(null);

  const [isExportingAllTasksPng, setIsExportingAllTasksPng] = useState(false);
  const allTasksCardRef = useRef<HTMLDivElement>(null);

  async function handleExportTaskPng(day: Row) {
    setExportingDay(day);
    setIsExportingTaskPng(true);
    try {
      await new Promise<void>((resolve) => setTimeout(resolve, 200));
      if (!taskCardRef.current) throw new Error("Task card element not ready.");

      const dataUrl = await toPng(taskCardRef.current, {
        cacheBust: true,
        backgroundColor: "#0B1329",
        pixelRatio: 2,
      });

      const campName = (campaign?.client_name || campaign?.campaign_name || "campaign")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-");

      const link = document.createElement("a");
      link.download = `weconnect-${campName}-day-${day.day_number}-task-report.png`;
      link.href = dataUrl;
      link.click();

      setToast({ type: "success", message: `📸 Day #${day.day_number} Task report image downloaded!` });
    } catch (err: any) {
      setToast({ type: "error", message: err?.message || "Could not generate task PNG." });
    } finally {
      setIsExportingTaskPng(false);
    }
  }

  async function handleExportAllTasksPng() {
    setIsExportingAllTasksPng(true);
    try {
      await new Promise<void>((resolve) => setTimeout(resolve, 200));
      if (!allTasksCardRef.current) throw new Error("Tasks card element not ready.");

      const dataUrl = await toPng(allTasksCardRef.current, {
        cacheBust: true,
        backgroundColor: "#0B1329",
        pixelRatio: 2,
      });

      const campName = (campaign?.client_name || campaign?.campaign_name || "campaign")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-");

      const weekLabel = selectedWeek === "all" ? "all-tasks" : `week-${selectedWeek}`;
      const link = document.createElement("a");
      link.download = `weconnect-${campName}-${weekLabel}-taskwise-report.png`;
      link.href = dataUrl;
      link.click();

      setToast({ type: "success", message: "📸 Task-wise summary image downloaded!" });
    } catch (err: any) {
      setToast({ type: "error", message: err?.message || "Could not generate task-wise image." });
    } finally {
      setIsExportingAllTasksPng(false);
    }
  }

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && isMaximized) {
        setIsMaximized(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isMaximized]);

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

  // Submissions map: key = `${day_id}_${student_id}`
  const submissionsMap = useMemo(() => {
    const map: Record<string, Row> = {};
    for (const sub of submissions) {
      const key = `${sub.day_id}_${sub.student_id}`;
      map[key] = sub;
    }
    return map;
  }, [submissions]);

  // Statistics for the single task currently being exported as PNG
  const exportingTaskStats = useMemo(() => {
    if (!exportingDay) return null;
    const daySubs = members
      .map((m) => {
        const sub = submissionsMap[`${exportingDay.id}_${m.student_id}`];
        if (!sub) return null;
        return {
          member: m,
          student: m.student,
          submission: sub,
          links: extractSubmissionLinks(sub),
          isWinner: sub.is_selected || sub.status === "selected",
        };
      })
      .filter(Boolean) as any[];

    const missing = members
      .filter((m) => !submissionsMap[`${exportingDay.id}_${m.student_id}`])
      .map((m) => ({
        member: m,
        student: m.student,
      }));

    const total = members.length;
    const submittedCount = daySubs.length;
    const rate = total > 0 ? Math.round((submittedCount / total) * 100) : 0;

    return {
      day: exportingDay,
      daySubs,
      missing,
      total,
      submittedCount,
      rate,
    };
  }, [exportingDay, members, submissionsMap]);

  // Overall attendance & submission stats per assigned student
  const studentStats = useMemo(() => {
    const today = todayIso();
    const pastOrTodayDays = days.filter((d) => !d.post_date || d.post_date <= today);
    const targetCount = pastOrTodayDays.length || days.length || 1;

    return members.map((member) => {
      const studentId = member.student_id;
      const studentSubmissions = submissions.filter((s) => s.student_id === studentId);
      const totalSubmitted = studentSubmissions.length;
      const winnerCount = studentSubmissions.filter((s) => s.is_selected).length;

      let missedCount = 0;
      for (const day of pastOrTodayDays) {
        if (!submissionsMap[`${day.id}_${studentId}`]) {
          missedCount += 1;
        }
      }

      const percent = Math.min(100, Math.round((totalSubmitted / targetCount) * 100));

      return {
        memberId: member.id,
        studentId,
        student: member.student,
        totalSubmitted,
        winnerCount,
        missedCount,
        percent,
      };
    });
  }, [days, members, submissions, submissionsMap]);

  // Visible days based on selected week
  const displayedDays = useMemo(() => {
    if (selectedWeek === "all") return days;
    return weeks[selectedWeek] ?? [];
  }, [days, selectedWeek, weeks]);

  const allRowsExpanded =
    displayedDays.length > 0 && displayedDays.every((d) => expandedRows[d.id] ?? rowsExpandedByDefault);

  function toggleRow(dayId: string) {
    setExpandedRows((current) => ({ ...current, [dayId]: !(current[dayId] ?? rowsExpandedByDefault) }));
  }

  // Winner selection / ranking toggle
  async function handleToggleWinner(submission: Row, day: Row) {
    setBusySubId(submission.id);
    const res = await toggleWinnerSubmission(submission.id, day.id);
    setBusySubId(null);
    if (!res.success) {
      setToast({ type: "error", message: res.error || "Could not update winner status." });
      return;
    }
    setToast({
      type: "success",
      message: res.is_selected
        ? `🏆 Marked as Winning Best Pick for Day #${day.day_number}!`
        : `Unmarked winning status for Day #${day.day_number}.`,
    });
    void onReload();
  }

  // Admin deletion of invalid submission
  async function handleDeleteSubmission(submissionId: string) {
    if (!confirm("Are you sure you want to remove this submission?")) return;
    setBusySubId(submissionId);
    const res = await deleteSubmissionByAdmin(submissionId);
    setBusySubId(null);
    if (!res.success) {
      setToast({ type: "error", message: res.error || "Could not delete submission." });
      return;
    }
    setToast({ type: "success", message: "Submission removed." });
    void onReload();
  }

  function openComment(sub: Row, day: Row, member: Row) {
    setCommentTarget({ sub, day, member });
    setCommentText(sub.feedback || "");
  }

  async function handleSaveComment(clear = false) {
    if (!commentTarget) return;
    setSavingComment(true);
    const res = await setSubmissionFeedback(commentTarget.sub.id, clear ? "" : commentText);
    setSavingComment(false);
    if (!res.success) {
      setToast({ type: "error", message: res.error || "Could not save the comment." });
      return;
    }
    setToast({
      type: "success",
      message: res.feedback
        ? `Comment saved — ${commentTarget.member.student?.full_name || "the student"} will see it on their portal.`
        : "Comment removed.",
    });
    setCommentTarget(null);
    void onReload();
  }

  // Save published Facebook link
  async function handleSavePublish(dayId: string) {
    setSavingPublish(true);
    const res = await setDayPublished(dayId, publishedUrlInput.trim());
    setSavingPublish(false);
    if (!res.success) {
      setToast({ type: "error", message: res.error || "Could not save published link." });
      return;
    }
    setEditingPublishDayId(null);
    setPublishedUrlInput("");
    setToast({ type: "success", message: "Published Facebook link saved!" });
    void onReload();
  }

  return (
    <div
      className={
        isMaximized
          ? "fixed inset-0 z-50 bg-[#f8f9fa] dark:bg-zinc-950 p-2 sm:p-3 overflow-auto space-y-2"
          : "space-y-2"
      }
    >
      {/* 1. One compact toolbar: weeks + attendance summary + exports + row controls */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-lowest px-2 py-1.5 shadow-2xs">
        <div className="hide-scrollbar flex min-w-0 items-center gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => setSelectedWeek("all")}
            className={`h-7 shrink-0 rounded-lg px-2 text-[11px] font-bold transition-all ${
              selectedWeek === "all"
                ? "bg-primary text-on-primary shadow-xs"
                : "border border-outline-variant bg-surface-lowest text-on-surface-variant hover:text-primary hover:bg-surface-low"
            }`}
          >
            All ({days.length})
          </button>
          {weekNumbers.map((wNum) => {
            const count = (weeks[wNum] ?? []).length;
            const startDay = (wNum - 1) * 7 + 1;
            const endDay = startDay + count - 1;
            return (
              <button
                key={wNum}
                type="button"
                onClick={() => setSelectedWeek(wNum)}
                title={`Days ${startDay}-${endDay}`}
                className={`h-7 shrink-0 rounded-lg px-2 text-[11px] font-bold transition-all ${
                  selectedWeek === wNum
                    ? "bg-primary text-on-primary shadow-xs"
                    : "border border-outline-variant bg-surface-lowest text-on-surface-variant hover:text-primary hover:bg-surface-low"
                }`}
              >
                W{String(wNum).padStart(2, "0")} <span className="font-normal opacity-80">({startDay}-{endDay})</span>
              </button>
            );
          })}
        </div>

        <span className="hidden h-5 w-px bg-outline-variant/60 md:block" />

        <button
          type="button"
          onClick={() => setShowAttendanceCards(!showAttendanceCards)}
          title="Show / hide student attendance cards"
          className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2 text-[11px] font-bold transition ${
            showAttendanceCards ? "border-primary bg-primary/10 text-primary" : "border-outline-variant bg-surface-low text-on-surface hover:border-primary/50"
          }`}
        >
          <Icon name="fact_check" className="text-[15px] text-primary" />
          <span>{members.length} Students</span>
          <span className="text-emerald-700 dark:text-emerald-400">✅ {studentStats.reduce((sum, s) => sum + s.totalSubmitted, 0)}</span>
          <span className="text-red-600 dark:text-red-400">❌ {studentStats.reduce((sum, s) => sum + s.missedCount, 0)}</span>
          <Icon name={showAttendanceCards ? "expand_less" : "expand_more"} className="text-[14px]" />
        </button>

        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setRowsExpandedByDefault(!allRowsExpanded);
              setExpandedRows({});
            }}
            title={allRowsExpanded ? "Collapse all rows" : "Expand all rows"}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-outline-variant bg-surface-lowest px-2 text-[11px] font-bold text-on-surface hover:text-primary hover:border-primary/50 transition"
          >
            <Icon name={allRowsExpanded ? "unfold_less" : "unfold_more"} className="text-[15px]" />
            <span className="hidden sm:inline">{allRowsExpanded ? "Collapse all" : "Expand all"}</span>
          </button>

          <button
            type="button"
            disabled={isExportingAttendancePng}
            onClick={handleExportAttendancePng}
            title="Download compact WhatsApp attendance image for this campaign"
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-50 px-2 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 transition"
          >
            <Icon name="photo_camera" className="text-[14px] text-emerald-600 dark:text-emerald-400" />
            <span className="hidden lg:inline">{isExportingAttendancePng ? "Saving..." : "WhatsApp"}</span>
          </button>

          <button
            type="button"
            disabled={isExportingAllTasksPng}
            onClick={handleExportAllTasksPng}
            title="Download a consolidated PNG of all tasks showing submitted and missing students"
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-50 px-2 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 transition"
          >
            <Icon name="summarize" className="text-[14px] text-emerald-600 dark:text-emerald-400" />
            <span className="hidden lg:inline">{isExportingAllTasksPng ? "Generating..." : "Task-wise PNG"}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsMaximized(!isMaximized)}
            title={isMaximized ? "Exit Fullscreen (Esc)" : "Maximize Sheet Workspace"}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition ${
              isMaximized
                ? "bg-primary text-on-primary"
                : "border border-outline-variant bg-surface-lowest text-on-surface hover:text-primary hover:border-primary/50"
            }`}
          >
            <Icon name={isMaximized ? "fullscreen_exit" : "fullscreen"} className="text-[16px]" />
          </button>

          {onAddWeek && (
            <button
              type="button"
              onClick={onAddWeek}
              title="Add a whole week (7 day slots) from one plan image"
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-primary/40 bg-primary/10 px-2.5 text-[11px] font-bold text-primary hover:bg-primary/20 transition-all"
            >
              <Icon name="date_range" className="text-[15px]" /> Weekly Plan
            </button>
          )}

          {onAddDay && (
            <button
              type="button"
              onClick={onAddDay}
              className="inline-flex h-7 items-center gap-1 rounded-lg bg-primary px-2.5 text-[11px] font-bold text-on-primary hover:bg-primary-container shadow-xs transition-all"
            >
              <Icon name="add" className="text-[15px]" /> Add Day
            </button>
          )}
        </div>
      </div>

      {/* Student attendance cards (only when opened from the toolbar) */}
      {showAttendanceCards && (
        <div className="rounded-xl border border-outline-variant bg-surface-lowest p-2.5 shadow-2xs animate-in fade-in duration-150">
          {members.length === 0 ? (
            <div className="py-3 text-center text-xs text-on-surface-variant">
              No students allotted yet. Go to the <span className="font-bold text-primary">Team</span> tab to assign students to this page.
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {studentStats.map((stat) => (
                <div
                  key={stat.studentId}
                  className="rounded-lg border border-outline-variant/80 bg-surface-low/50 p-2 transition hover:border-primary/40"
                >
                  <div className="flex items-start justify-between gap-1">
                    <p className="truncate text-xs font-bold text-on-surface" title={stat.student?.email || ""}>
                      {stat.student?.full_name || "Student"}
                    </p>
                    {stat.winnerCount > 0 && (
                      <span className="shrink-0 rounded-full bg-amber-100 px-1.5 text-[9px] font-black text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                        ⭐ {stat.winnerCount}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10px]">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">✅ {stat.totalSubmitted}</span>
                    <span className={`font-semibold ${stat.missedCount > 0 ? "text-red-600 dark:text-red-400" : "text-emerald-600"}`}>
                      ❌ {stat.missedCount}
                    </span>
                    <span className="font-black text-on-surface">{stat.percent}%</span>
                  </div>
                  <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-surface-container">
                    <div
                      className={`h-full transition-all duration-300 ${
                        stat.percent >= 80 ? "bg-emerald-500" : stat.percent >= 50 ? "bg-amber-500" : "bg-red-500"
                      }`}
                      style={{ width: `${stat.percent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. Google Sheet Interactive Grid — fills the viewport, header stays visible */}
      <div className="overflow-hidden rounded-xl border border-outline-variant bg-surface-lowest shadow-sm">
        <div
          ref={sheetScrollRef}
          className="overflow-auto"
          style={{ maxHeight: isMaximized ? "calc(100vh - 90px)" : "calc(100vh - 130px)" }}
        >
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 z-20">
              <tr className="border-b border-outline-variant bg-surface-low text-on-surface-variant">
                <th className="w-28 px-2 py-2 font-bold sticky left-0 bg-surface-low z-30 border-r border-outline-variant/60">
                  Day / Date
                </th>
                <th className="min-w-[200px] max-w-[260px] px-2 py-2 font-bold border-r border-outline-variant/60 bg-surface-low">
                  Topic
                </th>
                {members.map((member) => (
                  <th
                    key={member.student_id}
                    className="min-w-[150px] max-w-[220px] px-2 py-2 font-bold border-r border-outline-variant/60 bg-surface-low"
                  >
                    <div className="flex items-center gap-1">
                      <Icon name="person" className="text-sm text-primary" />
                      <span className="truncate">{member.student?.full_name || "Student"}</span>
                    </div>
                  </th>
                ))}
                <th className="min-w-[140px] px-2 py-2 font-bold border-r border-outline-variant/60 bg-surface-low">
                  Best Pick ⭐
                </th>
                <th className="min-w-[140px] px-2 py-2 font-bold bg-surface-low">
                  FB Post Link
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/40">
              {displayedDays.length === 0 ? (
                <tr>
                  <td colSpan={4 + members.length} className="p-8 text-center text-on-surface-variant">
                    No days planned in this week yet.
                  </td>
                </tr>
              ) : (
                displayedDays.map((day) => {
                  const today = todayIso();
                  const isToday = day.post_date === today;
                  const isPast = day.post_date && day.post_date < today;
                  const isOpen = expandedRows[day.id] ?? rowsExpandedByDefault;
                  const cellPad = isOpen ? "p-2.5" : "px-2 py-1.5";

                  // Find winning submission if any
                  const winningSub = submissions.find(
                    (s) => s.day_id === day.id && (s.is_selected || s.status === "selected")
                  );

                  return (
                    <tr
                      key={day.id}
                      className={`transition-colors hover:bg-surface-low/40 ${isToday ? "bg-primary/5" : ""}`}
                    >
                      {/* Day # and Date (row toggle) */}
                      <td className={`${cellPad} align-top font-bold text-on-surface sticky left-0 bg-surface-lowest z-10 border-r border-outline-variant/60`}>
                        <div className="flex items-start gap-1">
                          <button
                            type="button"
                            onClick={() => toggleRow(day.id)}
                            title={isOpen ? "Collapse row" : "Expand row"}
                            className="rounded p-0.5 text-on-surface-variant hover:bg-surface-low hover:text-primary"
                          >
                            <Icon name={isOpen ? "expand_less" : "expand_more"} className="text-[16px]" />
                          </button>
                          <div className="flex min-w-0 flex-col">
                            <span className="inline-flex items-center gap-1 whitespace-nowrap">
                              Day #{day.day_number}
                              {isToday && (
                                <span className="rounded-full bg-primary px-1 text-[8px] font-black text-on-primary uppercase">
                                  Today
                                </span>
                              )}
                            </span>
                            <span className="whitespace-nowrap text-[10px] font-normal text-on-surface-variant">
                              {formatDate(day.post_date)}
                            </span>
                            {isOpen && (
                              <button
                                type="button"
                                disabled={isExportingTaskPng && exportingDay?.id === day.id}
                                onClick={() => handleExportTaskPng(day)}
                                className="mt-1.5 inline-flex w-fit items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 transition"
                                title={`Download Task PNG for Day #${day.day_number} (Submitted & Missing students)`}
                              >
                                <Icon name="photo_camera" className="text-xs text-emerald-600 dark:text-emerald-400" />
                                <span>{isExportingTaskPng && exportingDay?.id === day.id ? "Saving…" : "Task PNG"}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Topic & Content Idea */}
                      <td className={`${cellPad} align-top border-r border-outline-variant/60`}>
                        {isOpen ? (
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-1">
                              <p className="font-bold text-on-surface leading-snug">{day.theme || "Topic not specified"}</p>
                              {onEditDay && (
                                <button
                                  type="button"
                                  onClick={() => onEditDay(day)}
                                  title="Edit day content & links"
                                  className="rounded p-1 text-on-surface-variant hover:text-primary hover:bg-surface-low"
                                >
                                  <Icon name="edit" className="text-xs" />
                                </button>
                              )}
                            </div>

                            {day.caption && <p className="line-clamp-2 text-[11px] text-on-surface-variant">{day.caption}</p>}

                            <div className="flex flex-wrap items-center gap-1 pt-0.5">
                              {day.source_link && (
                                <a
                                  href={day.source_link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 hover:underline dark:bg-blue-950 dark:text-blue-300"
                                  title="Open Google Docs Brief"
                                >
                                  <Icon name="description" className="text-xs" /> Docs Brief ↗
                                </a>
                              )}
                              {day.research_note && day.research_note.startsWith("http") && (
                                <a
                                  href={day.research_note}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 hover:underline dark:bg-emerald-950 dark:text-emerald-300"
                                  title="Open ChatGPT Script / Chat"
                                >
                                  <Icon name="smart_toy" className="text-xs" /> ChatGPT ↗
                                </a>
                              )}
                              {day.image_headline && day.image_headline.startsWith("http") && (
                                <a
                                  href={day.image_headline}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 hover:underline dark:bg-amber-950 dark:text-amber-300"
                                  title="Open Drive Assets"
                                >
                                  <Icon name="folder_open" className="text-xs" /> Assets ↗
                                </a>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => setActiveDayDetail(day)}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline"
                            >
                              <Icon name="visibility" className="text-xs" /> View Full Brief & Details
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => toggleRow(day.id)}
                              className="min-w-0 flex-1 truncate text-left font-bold text-on-surface hover:text-primary"
                              title={day.theme || "Topic not specified"}
                            >
                              {day.theme || "Topic not specified"}
                            </button>
                            {day.source_link && (
                              <a href={day.source_link} target="_blank" rel="noopener noreferrer" title="Google Docs Brief" className="shrink-0 rounded p-0.5 text-blue-600 hover:bg-blue-50">
                                <Icon name="description" className="text-[13px]" />
                              </a>
                            )}
                            {day.research_note && day.research_note.startsWith("http") && (
                              <a href={day.research_note} target="_blank" rel="noopener noreferrer" title="ChatGPT Script / Chat" className="shrink-0 rounded p-0.5 text-emerald-600 hover:bg-emerald-50">
                                <Icon name="smart_toy" className="text-[13px]" />
                              </a>
                            )}
                            <button type="button" onClick={() => setActiveDayDetail(day)} title="View full brief" className="shrink-0 rounded p-0.5 text-on-surface-variant hover:text-primary hover:bg-surface-low">
                              <Icon name="visibility" className="text-[13px]" />
                            </button>
                            {onEditDay && (
                              <button type="button" onClick={() => onEditDay(day)} title="Edit day content & links" className="shrink-0 rounded p-0.5 text-on-surface-variant hover:text-primary hover:bg-surface-low">
                                <Icon name="edit" className="text-[13px]" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Allotted Student Columns */}
                      {members.map((member) => {
                        const sub = submissionsMap[`${day.id}_${member.student_id}`];
                        const isWinner = sub && (sub.is_selected || sub.status === "selected");
                        const subLinks = extractSubmissionLinks(sub);

                        return (
                          <td
                            key={member.student_id}
                            className={`${cellPad} align-top border-r border-outline-variant/60 transition-colors ${
                              isWinner ? "bg-amber-50/70 dark:bg-amber-950/20" : ""
                            }`}
                          >
                            {sub && !isOpen ? (
                              <div className="flex items-center gap-1">
                                <span
                                  className={`inline-flex shrink-0 items-center rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                    isWinner ? "bg-amber-500 text-white" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                  }`}
                                  title={sub.note ? `“${sub.note}”` : isWinner ? "Winner" : "Submitted"}
                                >
                                  {isWinner ? "🏆" : "✅"}
                                </span>
                                {subLinks.driveUrl && (
                                  <a href={subLinks.driveUrl} target="_blank" rel="noopener noreferrer" title="Google Drive Video" className="rounded p-0.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950">
                                    <Icon name="folder_shared" className="text-[14px]" />
                                  </a>
                                )}
                                {subLinks.docUrl && (
                                  <a href={subLinks.docUrl} target="_blank" rel="noopener noreferrer" title="Google Docs Brief" className="rounded p-0.5 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950">
                                    <Icon name="description" className="text-[14px]" />
                                  </a>
                                )}
                                {subLinks.postUrl && (
                                  <a href={subLinks.postUrl} target="_blank" rel="noopener noreferrer" title="Live Post" className="rounded p-0.5 text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-950">
                                    <Icon name="public" className="text-[14px]" />
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openComment(sub, day, member)}
                                  title={sub.feedback ? `Your comment: “${sub.feedback}” (click to edit)` : "Add a review comment for the student"}
                                  className={`ml-auto rounded p-0.5 transition-colors ${
                                    sub.feedback ? "text-sky-600 hover:bg-sky-50" : "text-on-surface-variant/60 hover:text-sky-600 hover:bg-sky-50"
                                  }`}
                                >
                                  <Icon name={sub.feedback ? "mark_chat_read" : "add_comment"} className="text-[14px]" />
                                </button>
                                <button
                                  type="button"
                                  disabled={busySubId === sub.id}
                                  onClick={() => handleToggleWinner(sub, day)}
                                  title={isWinner ? "Selected winner (click to unmark)" : "Pick as winner"}
                                  className={`rounded p-0.5 transition-colors ${
                                    isWinner ? "text-amber-500 hover:bg-amber-100" : "text-on-surface-variant/60 hover:text-amber-500 hover:bg-amber-50"
                                  }`}
                                >
                                  <Icon name="star" className="text-[14px]" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSubmission(sub.id)}
                                  title="Delete this submission"
                                  className="rounded p-0.5 text-on-surface-variant/60 hover:text-red-600"
                                >
                                  <Icon name="delete" className="text-[13px]" />
                                </button>
                              </div>
                            ) : sub ? (
                              <div className="space-y-1.5 min-w-[150px]">
                                <div className="flex items-center justify-between gap-1">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                      isWinner ? "bg-amber-500 text-white" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                    }`}
                                  >
                                    {isWinner ? "🏆 Winner ⭐" : "✅ Submitted"}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteSubmission(sub.id)}
                                    title="Delete this submission"
                                    className="text-on-surface-variant hover:text-red-600 p-0.5"
                                  >
                                    <Icon name="delete" className="text-xs" />
                                  </button>
                                </div>

                                <div className="flex flex-col gap-1">
                                  {subLinks.driveUrl && (
                                    <a
                                      href={subLinks.driveUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 max-w-[200px] truncate text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline rounded bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/50 px-2 py-1"
                                      title={subLinks.driveUrl}
                                    >
                                      <Icon name="folder_shared" className="text-xs shrink-0 text-emerald-600" />
                                      <span className="truncate">Google Drive Video</span>
                                      <Icon name="open_in_new" className="text-[10px] shrink-0 ml-auto opacity-70" />
                                    </a>
                                  )}
                                  {subLinks.docUrl && (
                                    <a
                                      href={subLinks.docUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 max-w-[200px] truncate text-[11px] font-bold text-blue-700 dark:text-blue-400 hover:underline rounded bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/50 px-2 py-1"
                                      title={subLinks.docUrl}
                                    >
                                      <Icon name="description" className="text-xs shrink-0 text-blue-600" />
                                      <span className="truncate">Google Docs Brief</span>
                                      <Icon name="open_in_new" className="text-[10px] shrink-0 ml-auto opacity-70" />
                                    </a>
                                  )}
                                  {subLinks.postUrl && (
                                    <a
                                      href={subLinks.postUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 max-w-[200px] truncate text-[11px] font-bold text-purple-700 dark:text-purple-400 hover:underline rounded bg-purple-50 dark:bg-purple-950/50 border border-purple-200 dark:border-purple-800/50 px-2 py-1"
                                      title={subLinks.postUrl}
                                    >
                                      <Icon name="public" className="text-xs shrink-0 text-purple-600" />
                                      <span className="truncate">Live Post</span>
                                      <Icon name="open_in_new" className="text-[10px] shrink-0 ml-auto opacity-70" />
                                    </a>
                                  )}
                                </div>

                                {sub.note && (
                                  <p className="line-clamp-2 text-[10px] text-on-surface-variant italic">&ldquo;{sub.note}&rdquo;</p>
                                )}

                                {sub.feedback ? (
                                  <button
                                    type="button"
                                    onClick={() => openComment(sub, day, member)}
                                    title="Edit your comment"
                                    className="block w-full max-w-[200px] rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-left text-[10px] text-sky-900 hover:border-sky-400 dark:border-sky-800/60 dark:bg-sky-950/40 dark:text-sky-200"
                                  >
                                    <span className="flex items-center gap-1 font-black uppercase tracking-wider text-[9px] text-sky-700 dark:text-sky-300">
                                      <Icon name="rate_review" className="text-[11px]" /> Review comment
                                    </span>
                                    <span className="line-clamp-3 whitespace-pre-wrap">{sub.feedback}</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => openComment(sub, day, member)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface-lowest px-2.5 py-1 text-[10px] font-black text-on-surface-variant hover:border-sky-400 hover:text-sky-700"
                                  >
                                    <Icon name="add_comment" className="text-xs text-sky-600" /> Add comment
                                  </button>
                                )}

                                <button
                                  type="button"
                                  disabled={busySubId === sub.id}
                                  onClick={() => handleToggleWinner(sub, day)}
                                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-black transition-colors ${
                                    isWinner
                                      ? "border border-amber-400 bg-amber-100 text-amber-900 hover:bg-amber-200 dark:bg-amber-900 dark:text-amber-100"
                                      : "border border-outline-variant bg-surface-lowest text-on-surface-variant hover:border-amber-400 hover:text-amber-600"
                                  }`}
                                >
                                  <Icon name="star" className="text-xs text-amber-500" />
                                  {isWinner ? "Selected Winner" : "Pick as Winner ⭐"}
                                </button>
                              </div>
                            ) : isPast ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700 dark:bg-red-950 dark:text-red-300">
                                ❌ Missed
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-surface-container px-1.5 py-0.5 text-[10px] font-semibold text-on-surface-variant">
                                ⏳ Pending
                              </span>
                            )}
                          </td>
                        );
                      })}

                      {/* Winner Column */}
                      <td className={`${cellPad} align-top border-r border-outline-variant/60`}>
                        {winningSub ? (
                          isOpen ? (
                            <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-2 dark:border-amber-900/60 dark:bg-amber-950/30">
                              <p className="text-[10px] font-black uppercase text-amber-800 dark:text-amber-300 flex items-center gap-1">
                                <Icon name="emoji_events" className="text-xs" /> Best Pick
                              </p>
                              <p className="mt-0.5 font-bold text-xs text-on-surface truncate">
                                {winningSub.student?.full_name || "Assigned Student"}
                              </p>
                              {(winningSub.video_url || winningSub.post_url) && (
                                <a
                                  href={winningSub.post_url || winningSub.video_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-primary hover:underline"
                                >
                                  View Final Content ↗
                                </a>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex max-w-[160px] items-center gap-1 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                              <Icon name="emoji_events" className="text-[13px] shrink-0" />
                              {winningSub.post_url || winningSub.video_url ? (
                                <a
                                  href={winningSub.post_url || winningSub.video_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="truncate hover:underline"
                                >
                                  {winningSub.student?.full_name || "Assigned Student"}
                                </a>
                              ) : (
                                <span className="truncate">{winningSub.student?.full_name || "Assigned Student"}</span>
                              )}
                            </span>
                          )
                        ) : (
                          <span className="text-[10px] text-on-surface-variant/70 italic">No winner yet</span>
                        )}
                      </td>

                      {/* Live Published Facebook Post Column */}
                      <td className={`${cellPad} align-top`}>
                        {editingPublishDayId === day.id ? (
                          <div className="space-y-1.5">
                            <input
                              type="url"
                              value={publishedUrlInput}
                              onChange={(e) => setPublishedUrlInput(e.target.value)}
                              placeholder="Paste Facebook Post link..."
                              className="w-full rounded-lg border border-outline-variant bg-surface-lowest p-1.5 text-xs text-on-surface outline-none focus:border-primary"
                            />
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={savingPublish}
                                onClick={() => handleSavePublish(day.id)}
                                className="rounded bg-primary px-2 py-1 text-[10px] font-bold text-on-primary hover:bg-primary/90"
                              >
                                {savingPublish ? "Saving…" : "Save"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingPublishDayId(null)}
                                className="rounded border border-outline-variant px-2 py-1 text-[10px] text-on-surface-variant hover:bg-surface-low"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : day.published_url ? (
                          <div className="flex items-center gap-1.5">
                            <a
                              href={day.published_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-bold text-primary hover:underline text-[11px]"
                            >
                              <Icon name="link" className="text-xs" /> Live Post ↗
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPublishDayId(day.id);
                                setPublishedUrlInput(day.published_url || "");
                              }}
                              title="Edit link"
                              className="rounded p-0.5 text-on-surface-variant hover:text-primary"
                            >
                              <Icon name="edit" className="text-[12px]" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPublishDayId(day.id);
                              setPublishedUrlInput("");
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline"
                          >
                            <Icon name="add_link" className="text-xs" /> Add FB Link
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Review comment popup — optional feedback the student sees on their portal */}
      {commentTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => !savingComment && setCommentTarget(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-outline-variant bg-surface-lowest p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-wider text-sky-700 dark:text-sky-300">
                  Review comment · Day #{commentTarget.day.day_number}
                </p>
                <h3 className="mt-0.5 truncate text-base font-black text-on-surface">
                  {commentTarget.member.student?.full_name || "Student"}
                </h3>
                <p className="truncate text-xs text-on-surface-variant">{commentTarget.day.theme || "Topic not specified"}</p>
              </div>
              <button
                type="button"
                onClick={() => setCommentTarget(null)}
                disabled={savingComment}
                className="rounded-lg p-1 text-on-surface-variant hover:bg-surface-low"
                title="Close"
              >
                <Icon name="close" className="text-lg" />
              </button>
            </div>

            {commentTarget.sub.note && (
              <p className="mt-3 rounded-lg bg-surface-low px-3 py-2 text-xs italic text-on-surface-variant">
                Student&apos;s note: &ldquo;{commentTarget.sub.note}&rdquo;
              </p>
            )}

            <textarea
              autoFocus
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void handleSaveComment();
              }}
              rows={6}
              maxLength={4000}
              placeholder="What was missing or what can be improved? e.g. Hook is weak in the first 3 seconds, add captions, use the brand colours…"
              className="mt-3 w-full resize-y rounded-xl border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface outline-none focus:border-sky-500"
            />
            <p className="mt-1 text-[11px] text-on-surface-variant">
              Optional. The student sees this comment on their portal for this day. Ctrl+Enter to save.
            </p>

            <div className="mt-4 flex items-center justify-between gap-2">
              {commentTarget.sub.feedback ? (
                <button
                  type="button"
                  disabled={savingComment}
                  onClick={() => handleSaveComment(true)}
                  className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-50"
                >
                  <Icon name="delete" className="text-sm" /> Remove comment
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={savingComment}
                  onClick={() => setCommentTarget(null)}
                  className="rounded-lg border border-outline-variant px-3 py-2 text-xs font-bold text-on-surface-variant hover:bg-surface-low"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingComment || !commentText.trim()}
                  onClick={() => handleSaveComment()}
                  className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-4 py-2 text-xs font-black text-white hover:bg-sky-700 disabled:opacity-50"
                >
                  <Icon name="send" className="text-sm" /> {savingComment ? "Saving…" : "Save comment"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Brief / Script Details Modal */}
      {activeDayDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-outline-variant bg-surface-lowest p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-outline-variant pb-3">
              <div>
                <span className="rounded-lg bg-primary/10 px-2.5 py-1 text-xs font-black text-primary">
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

            {/* Prominent Shared Reference Links */}
            {(activeDayDetail.source_link || activeDayDetail.research_note || activeDayDetail.image_headline) && (
              <div className="space-y-2 rounded-2xl border border-primary/20 bg-primary/5 p-4">
                <p className="text-xs font-black text-primary flex items-center gap-1.5">
                  <Icon name="link" className="text-base" /> Shared Reference Links &amp; Guides:
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {activeDayDetail.source_link && (
                    <a
                      href={activeDayDetail.source_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 rounded-xl border border-blue-200 bg-white p-3 shadow-sm hover:border-blue-400 hover:shadow-md transition-all dark:bg-surface-lowest dark:border-blue-900"
                    >
                      <Icon name="description" className="text-xl text-blue-600" />
                      <div className="min-w-0">
                        <p className="font-bold text-xs text-on-surface truncate">Google Docs Brief</p>
                        <p className="text-[10px] text-blue-600 truncate">Open Requirements &amp; Guide ↗</p>
                      </div>
                    </a>
                  )}

                  {activeDayDetail.research_note && activeDayDetail.research_note.startsWith("http") && (
                    <a
                      href={activeDayDetail.research_note}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-white p-3 shadow-sm hover:border-emerald-400 hover:shadow-md transition-all dark:bg-surface-lowest dark:border-emerald-900"
                    >
                      <Icon name="smart_toy" className="text-xl text-emerald-600" />
                      <div className="min-w-0">
                        <p className="font-bold text-xs text-on-surface truncate">ChatGPT Script / Chat</p>
                        <p className="text-[10px] text-emerald-600 truncate">Open AI Prompt &amp; Script ↗</p>
                      </div>
                    </a>
                  )}

                  {activeDayDetail.image_headline && activeDayDetail.image_headline.startsWith("http") && (
                    <a
                      href={activeDayDetail.image_headline}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 rounded-xl border border-amber-200 bg-white p-3 shadow-sm hover:border-amber-400 hover:shadow-md transition-all dark:bg-surface-lowest dark:border-amber-900"
                    >
                      <Icon name="folder_open" className="text-xl text-amber-600" />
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
                  <p className="font-bold text-on-surface-variant uppercase text-[10px]">Note / Caption Idea:</p>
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

            <div className="flex items-center justify-between pt-3 border-t border-outline-variant/60">
              <button
                type="button"
                disabled={isExportingTaskPng && exportingDay?.id === activeDayDetail.id}
                onClick={() => handleExportTaskPng(activeDayDetail)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 shadow-2xs transition"
              >
                <Icon name="photo_camera" className="text-sm" />
                <span>{isExportingTaskPng && exportingDay?.id === activeDayDetail.id ? "Generating…" : "Download Task PNG Report"}</span>
              </button>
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

      {/* Off-screen attendance template for high-resolution PNG export */}
      <div className="fixed -left-[9999px] top-0 pointer-events-none" aria-hidden="true">
        <div
          ref={attendanceCardRef}
          style={{ width: "1080px", minHeight: "600px", fontFamily: "system-ui, -apple-system, sans-serif" }}
          className="bg-linear-to-b from-[#0B1329] via-[#0F172A] to-[#0B1329] text-white p-8 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <span className="text-emerald-400 text-xs font-black tracking-widest uppercase block">
                  ★ WE CONNECT INNOVATIVE SOLUTIONS ★
                </span>
                <h1 className="text-2xl font-black text-white mt-1">
                  {campaign?.client_name || campaign?.campaign_name || "Social Media Campaign"}
                </h1>
                <p className="text-xs text-emerald-200 mt-0.5">
                  Daily Attendance &amp; Consistency Tracker
                </p>
              </div>
              <div className="text-right">
                <span className="rounded-full bg-emerald-500/20 border border-emerald-500/40 px-3 py-1 text-xs font-black text-emerald-300">
                  📅 {formatDate(todayIso())}
                </span>
                <div className="mt-2 flex items-center justify-end gap-2 text-xs font-bold">
                  <span className="text-emerald-400">✅ {studentStats.reduce((sum, s) => sum + s.totalSubmitted, 0)} Done</span>
                  <span className="text-white/40">·</span>
                  <span className="text-rose-400">❌ {studentStats.reduce((sum, s) => sum + s.missedCount, 0)} Missed</span>
                </div>
              </div>
            </div>

            {/* Student Cards Grid */}
            <div className="mt-6 grid grid-cols-3 gap-3">
              {studentStats.map((stat) => (
                <div
                  key={stat.studentId}
                  className="rounded-xl border border-white/12 bg-white/5 p-3 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-1">
                      <span className="font-bold text-white text-xs truncate max-w-[190px]">
                        {stat.student?.full_name || "Student"}
                      </span>
                      {stat.winnerCount > 0 && (
                        <span className="rounded-full bg-amber-400 px-1.5 py-0.2 text-[9px] font-black text-black shrink-0">
                          ⭐ {stat.winnerCount} won
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px]">
                      <span className="text-white/60">Consistency:</span>
                      <span className="font-black text-white">{stat.percent}%</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full ${
                          stat.percent >= 80 ? "bg-emerald-500" : stat.percent >= 50 ? "bg-amber-500" : "bg-rose-500"
                        }`}
                        style={{ width: `${stat.percent}%` }}
                      />
                    </div>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-1.5 text-[10px] font-semibold">
                    <span className="text-emerald-400">✅ {stat.totalSubmitted} Done</span>
                    {stat.missedCount > 0 ? (
                      <span className="text-rose-400">❌ {stat.missedCount} Missed</span>
                    ) : (
                      <span className="text-emerald-400">0 Missed</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-8 pt-4 border-t border-white/10 flex items-center justify-between text-xs text-white/60">
            <span>&ldquo;Consistency transforms talent into results.&rdquo; 🚀</span>
            <span className="font-mono text-emerald-400 font-bold">weconnectinnovativesolutions.com</span>
          </div>
        </div>
      </div>

      {/* Off-screen single task template for high-resolution PNG export */}
      <div className="fixed -left-[9999px] top-0 pointer-events-none" aria-hidden="true">
        <div
          ref={taskCardRef}
          style={{ width: "1080px", minHeight: "720px", fontFamily: "system-ui, -apple-system, sans-serif" }}
          className="bg-linear-to-b from-[#0B1329] via-[#0F172A] to-[#0B1329] text-white p-8 flex flex-col justify-between"
        >
          {exportingDay && exportingTaskStats && (
            <div>
              {/* Header */}
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div>
                  <span className="text-emerald-400 text-xs font-black tracking-widest uppercase block">
                    ★ WE CONNECT INNOVATIVE SOLUTIONS ★
                  </span>
                  <h1 className="text-2xl font-black text-white mt-1">
                    {campaign?.client_name || campaign?.campaign_name || "Social Media Campaign"}
                  </h1>
                  <p className="text-xs text-emerald-200 mt-0.5">
                    Task Submissions &amp; Deliverables Report
                  </p>
                </div>
                <div className="text-right">
                  <span className="rounded-full bg-emerald-500/20 border border-emerald-500/40 px-3 py-1 text-xs font-black text-emerald-300">
                    📅 {formatDate(exportingDay.post_date)}
                  </span>
                  <div className="mt-2 flex items-center justify-end gap-2 text-xs font-bold">
                    <span className="text-emerald-400">✅ {exportingTaskStats.submittedCount} Submitted</span>
                    <span className="text-white/40">·</span>
                    <span className="text-rose-400">⏳ {exportingTaskStats.missing.length} Missing</span>
                  </div>
                </div>
              </div>

              {/* Task Details Banner */}
              <div className="my-5 rounded-xl border border-white/12 bg-white/5 p-4">
                <div className="flex items-center justify-between">
                  <span className="rounded-lg bg-primary/20 border border-primary/40 px-2.5 py-1 text-xs font-black text-primary">
                    Day #{exportingDay.day_number}
                  </span>
                  <span className="text-xs font-bold text-emerald-300">
                    {exportingTaskStats.submittedCount}/{exportingTaskStats.total} Students ({exportingTaskStats.rate}%)
                  </span>
                </div>
                <h2 className="text-lg font-black text-white mt-2">
                  🎯 Topic: {exportingDay.theme || "Topic not specified"}
                </h2>
                {exportingDay.caption && (
                  <p className="text-xs text-white/70 mt-1 line-clamp-2">
                    {exportingDay.caption}
                  </p>
                )}
              </div>

              {/* Two Sections: Submitted & Missing */}
              <div className="space-y-4">
                {/* Submitted */}
                <div>
                  <span className="text-xs font-black text-emerald-400 uppercase tracking-wider block mb-2">
                    ✅ Submitted Students ({exportingTaskStats.submittedCount})
                  </span>
                  {exportingTaskStats.daySubs.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/10 p-3 text-center text-xs text-white/50 italic">
                      No submissions recorded for this task yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {exportingTaskStats.daySubs.map(({ student, submission, isWinner }: any) => (
                        <div
                          key={submission.id}
                          className={`rounded-xl p-2.5 border ${
                            isWinner
                              ? "border-amber-400 bg-amber-400/15 ring-1 ring-amber-400"
                              : "border-emerald-500/30 bg-emerald-500/10"
                          } flex items-center justify-between`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="h-5 w-5 rounded-full bg-emerald-500 text-white font-black text-[10px] flex items-center justify-center shrink-0">
                              ✓
                            </span>
                            <span className="font-bold text-white text-xs truncate">
                              {student?.full_name || "Student"}
                            </span>
                          </div>
                          {isWinner && (
                            <span className="rounded-full bg-amber-400 px-1.5 py-0.2 text-[9px] font-black text-black shrink-0">
                              🏆 WINNER
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Missing */}
                <div>
                  <span className="text-xs font-black text-rose-400 uppercase tracking-wider block mb-2">
                    ⏳ Missing / Pending Students ({exportingTaskStats.missing.length})
                  </span>
                  {exportingTaskStats.missing.length === 0 ? (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-center text-xs font-bold text-emerald-300">
                      🎉 100% Complete! Every allotted student submitted their task on time!
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {exportingTaskStats.missing.map((m: any) => (
                        <span
                          key={m.member.id}
                          className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-xs font-bold text-rose-200 flex items-center gap-1.5"
                        >
                          <span className="text-rose-400">✗</span>
                          <span>{m.student?.full_name || "Student"}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="mt-8 pt-4 border-t border-white/10 flex items-center justify-between text-xs text-white/60">
            <span>&ldquo;Consistency transforms talent into results.&rdquo; 🚀</span>
            <span className="font-mono text-emerald-400 font-bold">weconnectinnovativesolutions.com</span>
          </div>
        </div>
      </div>

      {/* Off-screen all tasks summary template for high-resolution PNG export */}
      <div className="fixed -left-[9999px] top-0 pointer-events-none" aria-hidden="true">
        <div
          ref={allTasksCardRef}
          style={{ width: "1120px", minHeight: "800px", fontFamily: "system-ui, -apple-system, sans-serif" }}
          className="bg-linear-to-b from-[#0B1329] via-[#0F172A] to-[#0B1329] text-white p-8 flex flex-col justify-between"
        >
          <div>
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <span className="text-emerald-400 text-xs font-black tracking-widest uppercase block">
                  ★ WE CONNECT INNOVATIVE SOLUTIONS ★
                </span>
                <h1 className="text-2xl font-black text-white mt-1">
                  {campaign?.client_name || campaign?.campaign_name || "Social Media Campaign"}
                </h1>
                <p className="text-xs text-emerald-200 mt-0.5">
                  Task-Wise Submissions Tracker • {selectedWeek === "all" ? "All Tasks" : `Week ${selectedWeek}`}
                </p>
              </div>
              <div className="text-right">
                <span className="rounded-full bg-emerald-500/20 border border-emerald-500/40 px-3 py-1 text-xs font-black text-emerald-300">
                  📅 {formatDate(todayIso())}
                </span>
                <div className="mt-2 text-xs font-bold text-white/80">
                  <span>{displayedDays.length} Tasks Planned • {members.length} Students</span>
                </div>
              </div>
            </div>

            {/* Grid of All Displayed Tasks */}
            <div className="mt-5 grid grid-cols-2 gap-3.5">
              {displayedDays.map((day) => {
                const daySubs = members
                  .map((m) => {
                    const sub = submissionsMap[`${day.id}_${m.student_id}`];
                    return sub ? { student: m.student, isWinner: sub.is_selected || sub.status === "selected" } : null;
                  })
                  .filter(Boolean) as any[];

                const missing = members.filter((m) => !submissionsMap[`${day.id}_${m.student_id}`]);
                const rate = members.length > 0 ? Math.round((daySubs.length / members.length) * 100) : 0;

                return (
                  <div
                    key={day.id}
                    className="rounded-xl border border-white/12 bg-white/5 p-3 flex flex-col justify-between"
                  >
                    <div>
                      {/* Task title & rate */}
                      <div className="flex items-start justify-between gap-1 border-b border-white/10 pb-2 mb-2">
                        <div className="min-w-0">
                          <span className="font-black text-white text-xs block truncate">
                            Day #{day.day_number}: {day.theme || "Topic not specified"}
                          </span>
                          <span className="text-[10px] text-white/50">
                            {formatDate(day.post_date)}
                          </span>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.2 text-[10px] font-black ${
                            rate >= 80
                              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                              : rate >= 50
                              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                              : "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                          }`}
                        >
                          {daySubs.length}/{members.length} ({rate}%)
                        </span>
                      </div>

                      {/* Submitted names */}
                      <div className="mb-2">
                        <span className="text-[9px] font-black text-emerald-400 uppercase tracking-wider block mb-1">
                          ✅ Submitted ({daySubs.length})
                        </span>
                        {daySubs.length === 0 ? (
                          <p className="text-[10px] text-white/40 italic">No submissions yet</p>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {daySubs.map(({ student, isWinner }: any, idx: number) => (
                              <span
                                key={idx}
                                className={`rounded px-1.5 py-0.2 text-[9px] font-bold ${
                                  isWinner
                                    ? "bg-amber-400 text-black font-black"
                                    : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                                }`}
                              >
                                ✓ {student?.full_name} {isWinner ? "🏆" : ""}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Missing names */}
                      <div>
                        <span className="text-[9px] font-black text-rose-400 uppercase tracking-wider block mb-1">
                          ⏳ Missing ({missing.length})
                        </span>
                        {missing.length === 0 ? (
                          <span className="text-[10px] text-emerald-300 font-bold">🎉 100% Complete</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {missing.map((m: any) => (
                              <span
                                key={m.student_id}
                                className="rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.2 text-[9px] font-bold text-rose-200"
                              >
                                ✗ {m.student?.full_name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-8 pt-4 border-t border-white/10 flex items-center justify-between text-xs text-white/60">
            <span>&ldquo;Consistency transforms talent into results.&rdquo; 🚀</span>
            <span className="font-mono text-emerald-400 font-bold">weconnectinnovativesolutions.com</span>
          </div>
        </div>
      </div>
    </div>
  );
}
