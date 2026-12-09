"use client";

import Image from "next/image";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Icon } from "@/components/icon";
import { Toast, type ToastState } from "@/components/toast";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import type { Course, Enrollment, Profile, SimpleCertificate, SoftwareHouse, StudentProject, Submission, Task } from "@/lib/supabase/types";
import { deleteSimpleCertificate, saveSimpleCertificate, type SimpleCertificateInput } from "@/app/admin/actions";
import { toPng } from "html-to-image";
import { PDFDocument } from "pdf-lib";
import { QRCodeSVG } from "qrcode.react";

const today = () => new Date().toISOString().slice(0, 10);
const plusWeeks = (date: string, weeks: number) => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + weeks * 7); return d.toISOString().slice(0, 10); };
const blank = (): SimpleCertificateInput => ({ roll_number: "", student_name: "", course_name: "", duration_weeks: 8, start_date: today(), end_date: plusWeeks(today(), 8), software_house_id: null, software_house_name: "", logo_url: null, signatory_name: "", signatory_title: "", primary_color: "#1455d9", secondary_color: "#338ed8", text_color: "#244b5e", template_style: "modern", logo_size: 64, signature_url: null, digital_stamp_url: null, digital_stamp_size: 120, digital_stamp_opacity: 0.15, digital_stamp_offset_x: 40, hr_email: null, hr_contact_number: null, punctuality_percentage: 100, task_completion_percentage: 100, project_involvement_percentage: 100, software_house_name_position_x: 9, software_house_name_position_y: 9 });
const pretty = (date: string) => new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "long", year: "numeric" }).format(new Date(`${date}T12:00:00`));
const certificateInput = (row: SimpleCertificate): SimpleCertificateInput => ({ roll_number: row.roll_number, student_name: row.student_name, course_name: row.course_name, duration_weeks: row.duration_weeks, start_date: row.start_date, end_date: row.end_date, software_house_id: row.software_house_id, software_house_name: row.software_house_name, logo_url: row.logo_url, signatory_name: row.signatory_name, signatory_title: row.signatory_title, primary_color: row.primary_color || "#1455d9", secondary_color: row.secondary_color || "#338ed8", text_color: row.text_color || "#244b5e", template_style: row.template_style || "modern", logo_size: row.logo_size || 64, signature_url: row.signature_url || null, digital_stamp_url: row.digital_stamp_url || null, digital_stamp_size: row.digital_stamp_size || 120, digital_stamp_opacity: row.digital_stamp_opacity ?? 0.15, digital_stamp_offset_x: row.digital_stamp_offset_x ?? 40, hr_email: row.hr_email || null, hr_contact_number: row.hr_contact_number || null, punctuality_percentage: row.punctuality_percentage ?? 100, task_completion_percentage: row.task_completion_percentage ?? 100, project_involvement_percentage: row.project_involvement_percentage ?? 100, software_house_name_position_x: row.software_house_name_position_x ?? 9, software_house_name_position_y: row.software_house_name_position_y ?? 9 });

const certificateStyles = [
  ["modern", "Modern"], ["classic", "Classic"], ["executive", "Executive"],
  ["minimal", "Minimal"], ["geometric", "Geometric"], ["prestige", "Prestige"],
  ["royal", "Royal"], ["aurora", "Aurora"], ["corporate", "Corporate"],
  ["ribbon", "Ribbon"], ["midnight", "Midnight"], ["wave", "Wave"],
] as const;

type CertificateStyle = SimpleCertificateInput["template_style"];
const GOLD = "#c5a253";
const styleMeta: Partial<Record<CertificateStyle, { lightLabel?: boolean; dark?: boolean; content?: string; title?: string; name?: string }>> = {
  executive: { lightLabel: true, content: "pt-[7%]", title: "text-3xl sm:text-5xl font-black uppercase tracking-wide" },
  minimal: { title: "text-2xl sm:text-4xl font-extralight uppercase tracking-[.25em]" },
  geometric: { title: "text-3xl sm:text-5xl font-black uppercase tracking-[.04em]" },
  prestige: { title: "text-2xl sm:text-4xl font-serif font-semibold uppercase tracking-[.18em]", name: "font-serif italic" },
  royal: { title: "text-2xl sm:text-4xl font-serif font-bold uppercase tracking-[.2em]", name: "font-serif italic" },
  aurora: { title: "text-3xl sm:text-5xl font-extralight tracking-tight" },
  corporate: { content: "pl-[5%]", title: "text-3xl sm:text-5xl font-black uppercase tracking-[.06em]" },
  ribbon: { title: "text-3xl sm:text-5xl font-bold tracking-tight" },
  midnight: { dark: true, title: "text-2xl sm:text-4xl font-serif uppercase tracking-[.22em]", name: "font-serif italic" },
  wave: { lightLabel: true, content: "pt-[7%]", title: "text-3xl sm:text-5xl font-light" },
};

type StudentFacts = {
  punctuality: string;
  tasks: string;
  projects: string;
};

const percent = (part: number, total: number) => total > 0 ? Math.round((part / total) * 100) : 0;

export function SimpleCertificatesManager() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [rows, setRows] = useState<SimpleCertificate[]>([]); const [houses, setHouses] = useState<SoftwareHouse[]>([]);
  const [students, setStudents] = useState<Profile[]>([]); const [enrollments, setEnrollments] = useState<Enrollment[]>([]); const [courses, setCourses] = useState<Course[]>([]); const [tasks, setTasks] = useState<Task[]>([]); const [submissions, setSubmissions] = useState<Submission[]>([]); const [projects, setProjects] = useState<StudentProject[]>([]);
  const [studentSearch, setStudentSearch] = useState(""); const [studentResultsOpen, setStudentResultsOpen] = useState(false); const [studentFacts, setStudentFacts] = useState<StudentFacts | null>(null);
  const [form, setForm] = useState<SimpleCertificateInput>(blank()); const [editing, setEditing] = useState<string | undefined>();
  const [editorOpen, setEditorOpen] = useState(false);
  const [search, setSearch] = useState(""); const [houseFilter, setHouseFilter] = useState(""); const [busy, setBusy] = useState(false); const [loading, setLoading] = useState(true); const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState<ToastState>(null); const fileRef = useRef<HTMLInputElement>(null); const signatureFileRef = useRef<HTMLInputElement>(null); const certificateRef = useRef<HTMLDivElement>(null); const savedCertificateRef = useRef<HTMLDivElement>(null); const [exportingPng, setExportingPng] = useState(false); const [exportingPdf, setExportingPdf] = useState(false); const [exportingSavedId, setExportingSavedId] = useState<string | null>(null); const [savedExportData, setSavedExportData] = useState<SimpleCertificateInput>(blank()); const [savedExportId, setSavedExportId] = useState<string | undefined>(); const [uploadingSignature, setUploadingSignature] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const update = <K extends keyof SimpleCertificateInput>(key: K, value: SimpleCertificateInput[K]) => setForm((old) => ({ ...old, [key]: value }));
  const load = useCallback(async () => { setLoading(true); const [certs, companies, studentRows, enrollmentRows, courseRows, taskRows, submissionRows, projectRows] = await Promise.all([supabase.from("simple_certificates").select("*").order("created_at", { ascending: false }), supabase.from("software_houses").select("*").eq("is_active", true).order("display_order"), supabase.from("profiles").select("*").eq("role", "student").order("full_name"), supabase.from("enrollments").select("*").order("created_at", { ascending: false }), supabase.from("courses").select("*"), supabase.from("tasks").select("*"), supabase.from("submissions").select("*"), supabase.from("student_projects").select("*")]); const error = certs.error ?? companies.error ?? studentRows.error ?? enrollmentRows.error ?? courseRows.error ?? taskRows.error ?? submissionRows.error ?? projectRows.error; if (error) setToast({ type: "error", message: error.message }); setRows((certs.data as SimpleCertificate[]) ?? []); setHouses((companies.data as SoftwareHouse[]) ?? []); setStudents((studentRows.data as Profile[]) ?? []); setEnrollments((enrollmentRows.data as Enrollment[]) ?? []); setCourses((courseRows.data as Course[]) ?? []); setTasks((taskRows.data as Task[]) ?? []); setSubmissions((submissionRows.data as Submission[]) ?? []); setProjects((projectRows.data as StudentProject[]) ?? []); setLoading(false); }, [supabase]);
  useEffect(() => { void load(); }, [load]);
  const filtered = rows.filter((r) => (!search || `${r.roll_number} ${r.student_name}`.toLowerCase().includes(search.toLowerCase())) && (!houseFilter || r.software_house_name === houseFilter));
  const matchingStudents = students.filter((student) => `${student.full_name ?? ""} ${student.email ?? ""} ${student.phone ?? ""}`.toLowerCase().includes(studentSearch.trim().toLowerCase())).slice(0, 8);
  const getGeneratedRollNumber = (courseName: string, startDateStr: string) => {
    if (!courseName || !startDateStr) return "";
    const d = new Date(startDateStr);
    const season = d.getMonth() < 4 ? "SP" : d.getMonth() < 8 ? "SU" : "FA";
    const initials = courseName.replace(/[^a-zA-Z\s-]/g, '').split(/[\s-]+/).filter(Boolean).map(w => w[0].toUpperCase()).join("").slice(0, 3);
    const prefix = `WC-${season}${d.getFullYear().toString().slice(-2)}-${initials}-`;
    let max = 0;
    for (const row of rows) {
      if (row.roll_number?.startsWith(prefix)) {
        const num = parseInt(row.roll_number.slice(prefix.length), 10);
        if (!isNaN(num) && num > max) max = num;
      }
    }
    return `${prefix}${(max + 1).toString().padStart(2, "0")}`;
  };

  function chooseStudent(student: Profile) {
    const enrollment = enrollments.find((row) => row.student_id === student.id && row.status === "active") ?? enrollments.find((row) => row.student_id === student.id);
    const course = courses.find((row) => row.id === enrollment?.course_id);
    const scopedTasks = tasks.filter((task) => task.student_id === student.id && (!enrollment || task.course_id === enrollment.course_id));
    const submissionByTask = new Map(submissions.filter((submission) => submission.student_id === student.id).map((submission) => [submission.task_id, submission]));
    const completedTasks = scopedTasks.filter((task) => task.status === "reviewed").length;
    const deadlineTasks = scopedTasks.filter((task) => task.deadline && submissionByTask.has(task.id));
    const onTimeTasks = deadlineTasks.filter((task) => new Date(submissionByTask.get(task.id)!.submitted_at) <= new Date(task.deadline!)).length;
    const assignedProjectTasks = scopedTasks.filter((task) => task.workflow_type === "project");
    const completedProjectTasks = assignedProjectTasks.filter((task) => task.status === "reviewed").length;
    const studentProjects = projects.filter((project) => project.student_id === student.id && (!enrollment || project.course_id === enrollment.course_id));
    const approvedProjects = studentProjects.filter((project) => project.status === "approved").length;
    const projectTotal = assignedProjectTasks.length + studentProjects.length;
    const projectDone = completedProjectTasks + approvedProjects;
    const punctualityPercentage = deadlineTasks.length ? percent(onTimeTasks, deadlineTasks.length) : 0;
    const taskPercentage = percent(completedTasks, scopedTasks.length);
    const projectPercentage = percent(projectDone, projectTotal);
    const startDate = enrollment?.created_at?.slice(0, 10) ?? today();
    const endDate = enrollment?.completed_at?.slice(0, 10) ?? today();
    const durationWeeks = Math.max(1, Math.round((new Date(`${endDate}T12:00:00`).getTime() - new Date(`${startDate}T12:00:00`).getTime()) / 604800000));
    const courseName = course?.title ?? form.course_name;
    const autoRoll = getGeneratedRollNumber(courseName, startDate) || form.roll_number;
    setForm((old) => ({ ...old, roll_number: autoRoll, student_name: student.full_name ?? old.student_name, course_name: courseName, start_date: startDate, end_date: endDate, duration_weeks: durationWeeks, punctuality_percentage: punctualityPercentage, task_completion_percentage: taskPercentage, project_involvement_percentage: projectPercentage }));
    setStudentSearch(student.full_name ?? student.email ?? "Student");
    setStudentFacts({ punctuality: deadlineTasks.length ? `${onTimeTasks} of ${deadlineTasks.length} deadline submissions were on time` : "No submitted tasks with deadlines found", tasks: `${completedTasks} of ${scopedTasks.length} assigned tasks are reviewed`, projects: `${projectDone} of ${projectTotal} project records are completed/approved` });
    setStudentResultsOpen(false);
  }
  const chooseHouse = (id: string) => { const h = houses.find((x) => x.id === id); setForm((f) => ({ ...f, software_house_id: h?.id ?? null, software_house_name: h?.name ?? "", logo_url: h?.logo_url ?? null, signatory_name: h?.ceo_name ?? h?.hr_manager_name ?? "", signature_url: h?.head_signature_url ?? null, digital_stamp_url: h?.digital_stamp_url ?? null, digital_stamp_size: h?.digital_stamp_size ?? 80, hr_email: h?.hr_email ?? null, hr_contact_number: h?.hr_contact_number ?? null })); };
  async function uploadLogo(file: File) { if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) { setToast({ type: "error", message: "PNG, JPG, WebP or SVG logo up to 5 MB is allowed." }); return; } setUploading(true); const ext = file.name.split(".").pop()?.toLowerCase() || "png"; const path = `${Date.now()}-${crypto.randomUUID()}.${ext}`; const result = await supabase.storage.from("certificate-logos").upload(path, file, { upsert: false }); if (result.error) setToast({ type: "error", message: result.error.message }); else { const { data } = supabase.storage.from("certificate-logos").getPublicUrl(path); update("logo_url", data.publicUrl); setToast({ type: "success", message: "Logo uploaded to Supabase." }); } setUploading(false); }
  async function uploadSignature(file: File) { if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) { setToast({ type: "error", message: "Please upload a PNG/JPG signature up to 5 MB." }); return; } setUploadingSignature(true); const ext = file.name.split(".").pop()?.toLowerCase() || "png"; const path = `signatures/${Date.now()}-${crypto.randomUUID()}.${ext}`; const result = await supabase.storage.from("certificate-logos").upload(path, file); if (result.error) setToast({ type: "error", message: result.error.message }); else { const { data } = supabase.storage.from("certificate-logos").getPublicUrl(path); update("signature_url", data.publicUrl); setToast({ type: "success", message: "Digital signature uploaded." }); } setUploadingSignature(false); }
  async function submit(e: React.FormEvent) { e.preventDefault(); setBusy(true); const wasEditing = Boolean(editing); const result = await saveSimpleCertificate(form, editing); setBusy(false); if (!result.success) return setToast({ type: "error", message: result.error ?? "Save failed." }); setToast({ type: "success", message: wasEditing ? "Certificate updated with the selected style." : "Certificate saved with the selected style." }); setEditing(result.data?.id); setEditorOpen(false); await load(); }
  function edit(row: SimpleCertificate) { setEditing(row.id); setForm(certificateInput(row)); setEditorOpen(true); window.scrollTo({ top: 0, behavior: "smooth" }); }
  function newCertificate() { setEditing(undefined); setForm(blank()); setStudentSearch(""); setStudentFacts(null); setEditorOpen(true); window.scrollTo({ top: 0, behavior: "smooth" }); }
  async function remove(id: string) { if (!confirm("Delete this certificate record?")) return; const result = await deleteSimpleCertificate(id); if (!result.success) setToast({ type: "error", message: result.error ?? "Delete failed." }); else { setRows((old) => old.filter((r) => r.id !== id)); setToast({ type: "success", message: "Certificate deleted." }); } }
  function print() { window.print(); }
  const exportFileName = () => { const name = (form.student_name || "certificate").trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase(); return `${name || "certificate"}-${form.roll_number || "preview"}`; };
  async function renderCertificatePng() { if (!certificateRef.current) throw new Error("Certificate preview is unavailable."); const exportWidth = 1120; const exportHeight = 792; return toPng(certificateRef.current, { cacheBust: true, backgroundColor: "#ffffff", width: exportWidth, height: exportHeight, canvasWidth: exportWidth * 2, canvasHeight: exportHeight * 2, pixelRatio: 1, style: { width: `${exportWidth}px`, height: `${exportHeight}px`, maxWidth: "none", margin: "0", boxShadow: "none", aspectRatio: "auto" } }); }
  async function downloadPng() { setExportingPng(true); try { const dataUrl = await renderCertificatePng(); const link = document.createElement("a"); link.download = `${exportFileName()}.png`; link.href = dataUrl; link.click(); setToast({ type: "success", message: "High-resolution certificate PNG downloaded." }); } catch { setToast({ type: "error", message: "PNG could not be generated. Please verify that the logo is publicly accessible." }); } finally { setExportingPng(false); } }
  async function downloadColorPdf() { setExportingPdf(true); try { const dataUrl = await renderCertificatePng(); const pngBytes = await fetch(dataUrl).then((response) => response.arrayBuffer()); const pdf = await PDFDocument.create(); const page = pdf.addPage([841.89, 595.28]); const image = await pdf.embedPng(pngBytes); page.drawImage(image, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() }); const bytes = await pdf.save(); const blob = new Blob([new Uint8Array(bytes)], { type: "application/pdf" }); const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.download = `${exportFileName()}.pdf`; link.href = url; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); setToast({ type: "success", message: "Full-color A4 PDF downloaded." }); } catch { setToast({ type: "error", message: "Color PDF could not be generated. Please verify that the logo is publicly accessible." }); } finally { setExportingPdf(false); } }
  async function downloadSavedPdf(row: SimpleCertificate) { setExportingSavedId(row.id); setSavedExportData(certificateInput(row)); setSavedExportId(row.id); try { await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))); if (!savedCertificateRef.current) throw new Error("Saved certificate preview is unavailable."); const dataUrl = await toPng(savedCertificateRef.current, { cacheBust: true, backgroundColor: "#ffffff", width: 1120, height: 792, canvasWidth: 2240, canvasHeight: 1584, pixelRatio: 1, style: { width: "1120px", height: "792px", maxWidth: "none", margin: "0", boxShadow: "none", aspectRatio: "auto" } }); const pngBytes = await fetch(dataUrl).then((response) => response.arrayBuffer()); const pdf = await PDFDocument.create(); const page = pdf.addPage([841.89, 595.28]); const image = await pdf.embedPng(pngBytes); page.drawImage(image, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() }); const bytes = await pdf.save(); const blob = new Blob([new Uint8Array(bytes)], { type: "application/pdf" }); const url = URL.createObjectURL(blob); const link = document.createElement("a"); const name = (row.student_name || "certificate").trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase(); link.download = `${name || "certificate"}-${row.roll_number || "record"}.pdf`; link.href = url; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); setToast({ type: "success", message: `${row.student_name}'s certificate PDF downloaded.` }); } catch { setToast({ type: "error", message: "Certificate PDF could not be generated. Please verify that its logo is publicly accessible." }); } finally { setExportingSavedId(null); } }
  return <><Toast toast={toast} onClear={() => setToast(null)} /><PageHeader eyebrow="Certificates & Letters" title="Simple Certificates" description="Create, print and retain searchable student certificate records." />
    <div className="mb-4 flex flex-nowrap items-center justify-start gap-2 overflow-x-auto pb-2 xl:justify-end print:hidden">
      <button type="button" onClick={newCertificate} className="wc-primary-btn shrink-0 whitespace-nowrap px-3 py-2 text-sm"><Icon name="add" />New Certificate</button>
      <button type="button" onClick={() => setEditorOpen((open) => !open)} className="wc-secondary-btn shrink-0 whitespace-nowrap px-3 py-2 text-sm"><Icon name={editorOpen ? "visibility" : "tune"} />{editorOpen ? "Full Preview" : "Edit Settings"}</button>
      <button type="button" onClick={() => formRef.current?.requestSubmit()} disabled={busy} className="wc-primary-btn shrink-0 whitespace-nowrap px-3 py-2 text-sm"><Icon name="save" />{busy ? "Saving…" : editing ? "Update Certificate" : "Save Certificate"}</button>
      <span className="h-7 shrink-0 border-l border-outline-variant" />
      <button onClick={() => void downloadPng()} disabled={exportingPng || exportingPdf} className="wc-secondary-btn shrink-0 whitespace-nowrap px-3 py-2 text-sm"><Icon name="download" />{exportingPng ? "Creating PNG…" : "Download PNG"}</button>
      <button onClick={() => void downloadColorPdf()} disabled={exportingPdf || exportingPng} className="wc-primary-btn shrink-0 whitespace-nowrap px-3 py-2 text-sm"><Icon name="picture_as_pdf" />{exportingPdf ? "Creating PDF…" : "Download Color PDF"}</button>
      <button onClick={print} className="wc-secondary-btn shrink-0 whitespace-nowrap px-3 py-2 text-sm"><Icon name="print" />Quick Print</button>
    </div>
    <div className="print:block">
      <form ref={formRef} onSubmit={submit} className={`wc-card fixed bottom-4 right-4 top-24 z-40 w-[min(420px,calc(100vw-2rem))] space-y-4 overflow-y-auto p-5 shadow-2xl transition duration-300 print:hidden ${editorOpen ? "translate-x-0 opacity-100" : "pointer-events-none translate-x-[calc(100%+2rem)] opacity-0"}`}>
        <div className="sticky -top-5 z-30 -mx-5 -mt-5 flex items-center justify-between border-b border-outline-variant bg-surface px-5 py-4"><div><h2 className="font-bold text-on-surface">{editing ? "Edit certificate" : "New certificate"}</h2><p className="text-xs text-on-surface-variant">Changes appear live on the certificate.</p></div><button type="button" className="rounded-full p-2 hover:bg-surface-container" onClick={() => setEditorOpen(false)} title="Close settings and preview"><Icon name="close" /></button></div>
        <div className="rounded-xl border border-outline-variant bg-surface-container/40 p-3"><span className="wc-label mb-2 block">Select certificate style</span><div className="flex snap-x gap-2 overflow-x-auto pb-2">{certificateStyles.map(([value, label]) => <button key={value} type="button" onClick={() => update("template_style", value)} className={`w-[104px] shrink-0 snap-start rounded-xl border-2 p-2 text-xs font-bold transition ${form.template_style === value ? "border-primary bg-primary/10 text-primary" : "border-outline-variant bg-surface hover:border-primary/50"}`}><StyleThumbnail styleName={value} /><Icon name={form.template_style === value ? "check_circle" : "image"} className="mr-1 text-sm" />{label}</button>)}</div><p className="mt-1 text-center text-[11px] text-on-surface-variant">Scroll, click a style to preview it, then save to finalize.</p></div>
        <div className="relative rounded-xl border border-primary/30 bg-primary/5 p-3">
          <span className="wc-label mb-1.5 block">Search existing student</span>
          <div className="relative"><Icon name="search" className="pointer-events-none absolute left-3 top-3 text-lg text-on-surface-variant" /><input className="wc-input pl-10" value={studentSearch} onFocus={() => setStudentResultsOpen(true)} onChange={(event) => { setStudentSearch(event.target.value); setStudentResultsOpen(true); }} placeholder="Search by name, email or phone..." /></div>
          {studentResultsOpen && studentSearch.trim() ? <div className="absolute left-3 right-3 top-[82px] z-50 max-h-56 overflow-y-auto rounded-xl border border-outline-variant bg-surface shadow-xl">{matchingStudents.length ? matchingStudents.map((student) => <button key={student.id} type="button" onClick={() => chooseStudent(student)} className="block w-full border-b border-outline-variant px-3 py-2 text-left last:border-0 hover:bg-surface-container"><span className="block text-sm font-bold">{student.full_name || "Unnamed student"}</span><span className="block truncate text-xs text-on-surface-variant">{student.email || student.phone || "No contact details"}</span></button>) : <p className="p-3 text-xs text-on-surface-variant">No existing student found. You can still enter the name manually below.</p>}</div> : null}
          <p className="mt-2 text-[11px] text-on-surface-variant">Selecting a student calculates the three scores from their current records. All fields remain editable.</p>
        </div>
        <Field label="Roll number *"><div className="flex gap-2"><input required className="wc-input flex-1" value={form.roll_number} onChange={(e) => update("roll_number", e.target.value)} placeholder="e.g. WC-SP26-PD-01" /><button type="button" onClick={() => {
          if (!form.course_name || !form.start_date) return setToast({ type: "error", message: "Please enter a course name and start date first." });
          update("roll_number", getGeneratedRollNumber(form.course_name, form.start_date));
        }} className="wc-secondary-btn px-3 shrink-0" title="Auto-generate"><Icon name="auto_awesome" /></button></div></Field>
        <Field label="Student name *"><input required className="wc-input" value={form.student_name} onChange={(e) => update("student_name", e.target.value)} placeholder="Selected name can be edited" /></Field>
        <Field label="Internship name *"><input required className="wc-input" value={form.course_name} onChange={(e) => update("course_name", e.target.value)} onBlur={(e) => { if (!form.roll_number && e.target.value) update("roll_number", getGeneratedRollNumber(e.target.value, form.start_date)); }} placeholder="Web Development" /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Duration (weeks)"><input min={1} type="number" className="wc-input" value={form.duration_weeks} onChange={(e) => { const weeks = Number(e.target.value); setForm((f) => ({ ...f, duration_weeks: weeks, end_date: plusWeeks(f.start_date, weeks) })); }} /></Field><Field label="Start date *"><input required type="date" className="wc-input" value={form.start_date} onChange={(e) => { const start = e.target.value; setForm((f) => ({ ...f, start_date: start, end_date: plusWeeks(start, f.duration_weeks) })); }} onBlur={(e) => { if (!form.roll_number && form.course_name) update("roll_number", getGeneratedRollNumber(form.course_name, e.target.value)); }} /></Field></div>
        <Field label="End date *"><input required type="date" className="wc-input" value={form.end_date} onChange={(e) => { const end = e.target.value; setForm((f) => { const startD = new Date(f.start_date); const endD = new Date(end); const weeks = Math.max(1, Math.round((endD.getTime() - startD.getTime()) / 604800000)); return { ...f, end_date: end, duration_weeks: weeks }; }); }} /></Field>
        <Field label="Software house"><select className="wc-input" value={form.software_house_id ?? ""} onChange={(e) => chooseHouse(e.target.value)}><option value="">Custom software house</option>{houses.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></Field>
        <Field label="Software house name *"><input required className="wc-input" value={form.software_house_name} onChange={(e) => update("software_house_name", e.target.value)} /></Field>
        <div className="rounded-xl border border-outline-variant bg-surface-container/40 p-3"><div className="mb-3 flex items-center justify-between"><span className="wc-label">Software house name position</span><button type="button" className="text-xs font-semibold text-primary" onClick={() => setForm((old) => ({ ...old, software_house_name_position_x: 9, software_house_name_position_y: 9 }))}>Reset</button></div><Field label={`Horizontal — ${form.software_house_name_position_x}% from left`}><div className="flex items-center gap-2"><span className="text-xs">Left</span><input aria-label="Software house name horizontal position" type="range" min={2} max={80} value={form.software_house_name_position_x} onChange={(e) => update("software_house_name_position_x", Number(e.target.value))} className="w-full accent-primary" /><span className="text-xs">Right</span></div></Field><div className="mt-3"><Field label={`Vertical — ${form.software_house_name_position_y}% from top`}><div className="flex items-center gap-2"><span className="text-xs">Up</span><input aria-label="Software house name vertical position" type="range" min={2} max={80} value={form.software_house_name_position_y} onChange={(e) => update("software_house_name_position_y", Number(e.target.value))} className="w-full accent-primary" /><span className="text-xs">Down</span></div></Field></div><p className="mt-2 text-[10px] text-on-surface-variant">Move both sliders while watching the live certificate preview.</p></div>
        <div><span className="wc-label mb-2 block">Performance on certificate</span><div className="grid grid-cols-3 gap-2"><PercentageField label="Punctuality" value={form.punctuality_percentage} onChange={(value) => update("punctuality_percentage", value)} /><PercentageField label="Task completion" value={form.task_completion_percentage} onChange={(value) => update("task_completion_percentage", value)} /><PercentageField label="Project involvement" value={form.project_involvement_percentage} onChange={(value) => update("project_involvement_percentage", value)} /></div>{studentFacts ? <div className="mt-3 space-y-1 rounded-lg border border-outline-variant bg-surface-container/60 p-2 text-[11px] leading-4 text-on-surface-variant"><p><strong className="text-on-surface">Punctuality:</strong> {studentFacts.punctuality}</p><p><strong className="text-on-surface">Tasks:</strong> {studentFacts.tasks}</p><p><strong className="text-on-surface">Projects:</strong> {studentFacts.projects}</p><p className="pt-1 font-semibold text-primary">Calculated values are suggestions; you can increase or decrease them above.</p></div> : null}</div>
        <Field label="Company logo"><input ref={fileRef} hidden type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={(e) => e.target.files?.[0] && void uploadLogo(e.target.files[0])} /><button type="button" className="wc-secondary-btn w-full justify-center py-2" disabled={uploading} onClick={() => fileRef.current?.click()}><Icon name="cloud_upload" />{uploading ? "Uploading…" : "Upload to Supabase"}</button></Field>
        {form.logo_url && <Field label={`Logo size — ${form.logo_size}px`}><div className="flex items-center gap-3"><Icon name="remove" className="text-sm" /><input type="range" min={32} max={180} step={4} value={form.logo_size} onChange={(e) => update("logo_size", Number(e.target.value))} className="w-full accent-primary" /><Icon name="add" className="text-sm" /></div></Field>}
        <div><span className="wc-label mb-2 block">Certificate color scheme</span><div className="grid grid-cols-3 gap-3"><ColorField label="Primary" value={form.primary_color} onChange={(value) => update("primary_color", value)} /><ColorField label="Accent" value={form.secondary_color} onChange={(value) => update("secondary_color", value)} /><ColorField label="Text" value={form.text_color} onChange={(value) => update("text_color", value)} /></div></div>
        <div className="grid grid-cols-2 gap-3"><Field label="HR email (optional)"><input type="email" className="wc-input" value={form.hr_email ?? ""} onChange={(e) => update("hr_email", e.target.value || null)} placeholder="Leave blank to hide" /></Field><Field label="HR contact (optional)"><input type="tel" className="wc-input" value={form.hr_contact_number ?? ""} onChange={(e) => update("hr_contact_number", e.target.value || null)} placeholder="Leave blank to hide" /></Field></div>
        <Field label="Digital signature"><input ref={signatureFileRef} hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => e.target.files?.[0] && void uploadSignature(e.target.files[0])} /><button type="button" className="wc-secondary-btn w-full justify-center py-2" disabled={uploadingSignature} onClick={() => signatureFileRef.current?.click()}><Icon name="draw" />{uploadingSignature ? "Uploading…" : form.signature_url ? "Change signature" : "Upload signature"}</button></Field>
        {form.digital_stamp_url && <div className="grid grid-cols-2 gap-3"><Field label={`Stamp size — ${form.digital_stamp_size}px`}><input aria-label="Stamp size" type="range" min={32} max={180} step={4} value={form.digital_stamp_size} onChange={(e) => update("digital_stamp_size", Number(e.target.value))} className="w-full accent-primary" /></Field><Field label={`Stamp opacity — ${Math.round(form.digital_stamp_opacity * 100)}%`}><input aria-label="Stamp opacity" type="range" min={0} max={100} step={1} value={Math.round(form.digital_stamp_opacity * 100)} onChange={(e) => update("digital_stamp_opacity", Number(e.target.value) / 100)} className="w-full accent-primary" /></Field><div className="col-span-2"><Field label={`Stamp position — ${form.digital_stamp_offset_x === 0 ? "Center" : form.digital_stamp_offset_x > 0 ? `${form.digital_stamp_offset_x}px right` : `${Math.abs(form.digital_stamp_offset_x)}px left`}`}><div className="flex items-center gap-3"><span className="text-xs text-on-surface-variant">Left</span><input aria-label="Stamp horizontal position" type="range" min={-240} max={240} step={4} value={form.digital_stamp_offset_x} onChange={(e) => update("digital_stamp_offset_x", Number(e.target.value))} className="w-full accent-primary" /><span className="text-xs text-on-surface-variant">Right</span><button type="button" className="rounded-lg border border-outline-variant px-2 py-1 text-xs" onClick={() => update("digital_stamp_offset_x", 0)}>Center</button></div></Field></div></div>}
        <button disabled={busy} className="wc-primary-btn w-full justify-center py-3"><Icon name="save" />{busy ? "Saving…" : editing ? "Update certificate" : "Save certificate"}</button>
      </form>
      <div>
        <CertificatePreview data={form} certificateId={editing} certificateRef={certificateRef} />
      </div>
    </div>
    <section className="wc-card mt-7 overflow-hidden print:hidden"><div className="border-b border-outline-variant p-5"><h2 className="font-bold">Saved certificate records</h2><div className="mt-3 grid gap-3 sm:grid-cols-2"><input className="wc-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search roll number or student name…" /><select className="wc-input" value={houseFilter} onChange={(e) => setHouseFilter(e.target.value)}><option value="">All software houses</option>{[...new Set(rows.map((r) => r.software_house_name))].map((name) => <option key={name}>{name}</option>)}</select></div></div>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-surface-container text-xs uppercase text-on-surface-variant"><tr><th className="p-4">Roll #</th><th className="p-4">Student</th><th className="p-4">Course</th><th className="p-4">Software house</th><th className="p-4">Dates</th><th className="p-4 text-right">Actions</th></tr></thead><tbody>{loading ? <tr><td colSpan={6} className="p-8 text-center">Loading…</td></tr> : filtered.length === 0 ? <tr><td colSpan={6} className="p-8 text-center text-on-surface-variant">No certificates found.</td></tr> : filtered.map((r) => <tr key={r.id} className="border-t border-outline-variant"><td className="p-4 font-bold">{r.roll_number}</td><td className="p-4">{r.student_name}</td><td className="p-4">{r.course_name}</td><td className="p-4">{r.software_house_name}</td><td className="p-4 text-xs">{r.start_date} — {r.end_date}</td><td className="p-4"><div className="flex justify-end gap-2"><button onClick={() => void downloadSavedPdf(r)} disabled={exportingSavedId !== null} className="rounded-lg p-2 text-primary hover:bg-primary/10 disabled:opacity-50" title="Download this student's PDF"><Icon name={exportingSavedId === r.id ? "hourglass_top" : "picture_as_pdf"} /></button><button onClick={() => edit(r)} className="rounded-lg p-2 hover:bg-surface-container" title="Edit"><Icon name="edit" /></button><button onClick={() => void remove(r.id)} className="rounded-lg p-2 text-red-600 hover:bg-red-50" title="Delete"><Icon name="delete" /></button></div></td></tr>)}</tbody></table></div>
    </section><div className="pointer-events-none fixed -left-[100000px] top-0 h-[792px] w-[1120px] overflow-hidden" aria-hidden="true"><CertificatePreview data={savedExportData} certificateId={savedExportId} certificateRef={savedCertificateRef} /></div></>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block"><span className="wc-label mb-1.5 block">{label}</span>{children}</label>; }

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) { return <label className="text-center text-[11px] text-on-surface-variant"><input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="mb-1 h-10 w-full cursor-pointer rounded-lg border border-outline-variant bg-transparent p-1" /><span>{label}</span></label>; }

function PercentageField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) { return <label className="text-center text-[10px] text-on-surface-variant"><span className="mb-1 block h-7 leading-3">{label}</span><div className="relative"><input required type="number" min={0} max={100} value={value} onChange={(e) => onChange(Math.min(100, Math.max(0, Number(e.target.value))))} className="wc-input py-2 pr-6 text-center text-sm" /><span className="absolute right-2 top-1/2 -translate-y-1/2">%</span></div></label>; }

function StyleThumbnail({ styleName }: { styleName: SimpleCertificateInput["template_style"] }) { return <span className="relative mb-2 block h-12 overflow-hidden bg-white shadow-sm">
  {styleName === "modern" && <><i className="absolute left-0 top-0 h-5 w-5 bg-blue-600" /><i className="absolute bottom-1 right-1 h-8 w-12 border border-blue-600" /></>}
  {styleName === "classic" && <i className="absolute inset-1 border-4 border-double border-slate-600" />}
  {styleName === "executive" && <><i className="absolute -left-2 -top-5 h-9 w-[120%] rounded-b-[50%] bg-gradient-to-r from-blue-800 to-sky-500" /><i className="absolute -left-2 -top-[14px] h-9 w-[120%] rounded-b-[50%] border-b border-amber-500" /><i className="absolute bottom-1 right-1 h-4 w-4 rounded-full bg-blue-700 ring-2 ring-sky-300" /></>}
  {styleName === "minimal" && <><i className="absolute left-1 top-1 h-3 w-3 border-l-2 border-t-2 border-blue-700" /><i className="absolute bottom-1 right-1 h-3 w-3 border-b-2 border-r-2 border-blue-700" /><i className="absolute left-1/2 top-1 h-0.5 w-5 -translate-x-1/2 bg-blue-700" /><i className="absolute inset-x-7 top-1/2 border-t border-slate-300" /></>}
  {styleName === "geometric" && <><i className="absolute right-0 top-0 h-0 w-0 border-l-[30px] border-t-[26px] border-l-transparent border-t-blue-700" /><i className="absolute right-0 top-0 h-0 w-0 border-l-[18px] border-t-[16px] border-l-transparent border-t-sky-400" /><i className="absolute bottom-0 left-0 h-0 w-0 border-b-[26px] border-r-[30px] border-b-blue-700 border-r-transparent" /><i className="absolute bottom-0 left-0 h-0 w-0 border-b-[16px] border-r-[18px] border-b-sky-400 border-r-transparent" /></>}
  {styleName === "prestige" && <><i className="absolute inset-0.5 bg-[repeating-linear-gradient(45deg,#1d4ed855_0_1px,transparent_1px_4px)]" /><i className="absolute inset-1.5 border-2 border-double border-blue-700 bg-white" /><i className="absolute inset-2.5 border border-amber-500" /><i className="absolute bottom-2 left-3 h-3 w-3 rounded-full bg-amber-500" /></>}
  {styleName === "royal" && <><i className="absolute inset-0 bg-[#fbf6e8]" /><i className="absolute inset-0.5 border border-amber-500" /><i className="absolute inset-1 border-4 border-blue-800" /><i className="absolute inset-[9px] border border-amber-500" /><i className="absolute bottom-2 right-3 h-3 w-3 rounded-full bg-amber-500" /></>}
  {styleName === "aurora" && <><i className="absolute inset-0 bg-[radial-gradient(circle_at_0%_0%,#2563eb_0,transparent_55%),radial-gradient(circle_at_100%_100%,#38bdf8_0,transparent_55%),radial-gradient(circle_at_100%_0%,#a78bfa_0,transparent_40%)] opacity-70" /><i className="absolute inset-1.5 rounded-md border border-white bg-white/70" /></>}
  {styleName === "corporate" && <><i className="absolute inset-y-0 left-0 w-2 bg-gradient-to-b from-blue-800 to-sky-500" /><i className="absolute inset-y-0 left-3 w-px bg-sky-500" /><i className="absolute right-0 top-0 h-3 w-7 bg-[repeating-linear-gradient(135deg,#1d4ed855_0_3px,transparent_3px_6px)]" /><i className="absolute bottom-1.5 left-5 right-2 h-0.5 bg-blue-700" /></>}
  {styleName === "ribbon" && <><i className="absolute inset-1 border border-blue-700" /><i className="absolute -left-2 top-2 h-2 w-10 -rotate-45 bg-blue-700" /><i className="absolute -right-2 bottom-2 h-2 w-10 -rotate-45 bg-blue-700" /><i className="absolute bottom-1.5 left-2 h-3.5 w-3.5 rounded-full bg-sky-500 ring-1 ring-blue-700" /></>}
  {styleName === "midnight" && <><i className="absolute inset-0 bg-gradient-to-br from-slate-950 via-[#13213f] to-slate-950" /><i className="absolute inset-1 border border-amber-400/80" /><i className="absolute inset-[7px] border border-amber-400/40" /><i className="absolute inset-x-6 top-1/2 h-0.5 bg-amber-400" /></>}
  {styleName === "wave" && <svg viewBox="0 0 100 48" preserveAspectRatio="none" className="absolute inset-0 h-full w-full"><path d="M0 0H100V12C80 20 64 6 46 12S14 20 0 10Z" fill="#38bdf8" opacity=".6" /><path d="M0 0H100V7C80 14 64 2 46 7S14 13 0 5Z" fill="#1d4ed8" /><path d="M0 48H100V40C80 34 64 46 46 41S14 34 0 42Z" fill="#1d4ed8" opacity=".35" /></svg>}
</span>; }

const starburst = (points = 24, outer = 50, inner = 45) => Array.from({ length: points * 2 }, (_, i) => { const angle = (Math.PI * i) / points; const r = i % 2 ? inner : outer; return `${(50 + r * Math.sin(angle)).toFixed(2)},${(50 - r * Math.cos(angle)).toFixed(2)}`; }).join(" ");

function Seal({ color, accent, size = 84, text = "CERTIFIED" }: { color: string; accent: string; size?: number; text?: string }) {
  return <svg viewBox="0 0 100 132" width={size} height={size * 1.32} aria-hidden>
    <path d="M32 68 L18 128 L32 118 L41 130 L49 80 Z" fill={accent} /><path d="M68 68 L82 128 L68 118 L59 130 L51 80 Z" fill={accent} />
    <polygon points={starburst()} fill={color} />
    <circle cx="50" cy="50" r="39" fill="none" stroke="#fff" strokeWidth="1.4" strokeDasharray="2 2.2" />
    <circle cx="50" cy="50" r="33" fill="none" stroke="#fff" strokeOpacity=".55" />
    <text x="50" y="46" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#fff" letterSpacing="1.2" fontFamily="Arial, sans-serif">{text}</text>
    <text x="50" y="64" textAnchor="middle" fontSize="17" fill="#fff" fontFamily="Arial, sans-serif">★</text>
  </svg>;
}

function Flourish({ color, className, style }: { color: string; className?: string; style?: React.CSSProperties }) {
  return <svg viewBox="0 0 100 100" className={`absolute aspect-square ${className || ""}`} style={style} aria-hidden>
    <path d="M3 97 V22 Q3 3 22 3 H97" fill="none" stroke={color} strokeWidth="2.2" />
    <path d="M11 97 V30 Q11 11 30 11 H97" fill="none" stroke={color} strokeWidth=".9" />
    <path d="M18 18 C30 20 38 28 40 40 C28 38 20 30 18 18 Z" fill={color} />
    <path d="M40 40 C52 36 62 40 70 48 M40 40 C36 52 40 62 48 70" fill="none" stroke={color} strokeWidth="1.2" />
    <circle cx="18" cy="18" r="3.2" fill={color} /><circle cx="72" cy="50" r="2" fill={color} /><circle cx="50" cy="72" r="2" fill={color} />
    <path d="M46 11 Q58 20 70 11 M11 46 Q20 58 11 70" fill="none" stroke={color} strokeWidth="1" />
  </svg>;
}

function FlourishCorners({ color, inset = "4.5%", size = "10%" }: { color: string; inset?: string; size?: string }) {
  return <>
    <Flourish color={color} style={{ left: inset, top: inset, width: size }} />
    <Flourish color={color} className="-scale-x-100" style={{ right: inset, top: inset, width: size }} />
    <Flourish color={color} className="-scale-y-100" style={{ left: inset, bottom: inset, width: size }} />
    <Flourish color={color} className="rotate-180" style={{ right: inset, bottom: inset, width: size }} />
  </>;
}

function CertificateBackdrop({ data }: { data: SimpleCertificateInput }) {
  const uid = useId().replace(/:/g, "");
  const p = data.primary_color, s = data.secondary_color;
  switch (data.template_style) {
    case "executive": return <>
      <div className="absolute inset-0 opacity-[.05]" style={{ background: `linear-gradient(180deg, ${p}, transparent 55%)` }} />
      <svg className="absolute inset-x-0 top-0 h-[22%] w-full" viewBox="0 0 1000 240" preserveAspectRatio="none" aria-hidden>
        <defs><linearGradient id={`ex${uid}`} x1="0" x2="1"><stop offset="0" stopColor={p} /><stop offset="1" stopColor={s} /></linearGradient></defs>
        <path d="M0 0H1000V120Q500 190 0 120Z" fill={`url(#ex${uid})`} />
        <path d="M0 138Q500 208 1000 138" fill="none" stroke={GOLD} strokeWidth="4" />
        <path d="M0 156Q500 226 1000 156" fill="none" stroke={p} strokeOpacity=".3" strokeWidth="2" />
      </svg>
      <svg className="absolute inset-x-0 bottom-0 h-[9%] w-full" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden>
        <path d="M0 100V55Q500 -15 1000 55V100Z" fill={p} opacity=".12" /><path d="M0 100V78Q500 20 1000 78V100Z" fill={p} />
      </svg>
      <div className="absolute inset-x-[4%] bottom-[9%] top-[16%] border-x opacity-40" style={{ borderColor: p }} />
      <div className="absolute bottom-[8%] right-[6%]"><Seal color={p} accent={s} size={78} /></div>
    </>;
    case "minimal": return <>
      <div className="absolute inset-[4%] border opacity-50" style={{ borderColor: s }} />
      {["left-[2.6%] top-[2.6%] border-l-[3px] border-t-[3px]", "right-[2.6%] top-[2.6%] border-r-[3px] border-t-[3px]", "bottom-[2.6%] left-[2.6%] border-b-[3px] border-l-[3px]", "bottom-[2.6%] right-[2.6%] border-b-[3px] border-r-[3px]"].map((pos) => <div key={pos} className={`absolute aspect-square w-[6%] ${pos}`} style={{ borderColor: p }} />)}
      <div className="absolute left-1/2 top-[3.6%] h-[5px] w-[10%] -translate-x-1/2" style={{ backgroundColor: p }} />
      <div className="absolute left-[6%] top-[22%] h-[22%] w-[10%] opacity-25" style={{ backgroundImage: `radial-gradient(${p} 1.2px, transparent 1.6px)`, backgroundSize: "14px 14px" }} />
      <div className="absolute bottom-[8%] right-[6%] h-[22%] w-[10%] opacity-25" style={{ backgroundImage: `radial-gradient(${p} 1.2px, transparent 1.6px)`, backgroundSize: "14px 14px" }} />
    </>;
    case "geometric": {
      const corner = <svg viewBox="0 0 300 220" className="h-full w-full" aria-hidden>
        <polygon points="0,0 300,0 0,220" fill={p} />
        <polygon points="0,0 200,0 0,146" fill={s} opacity=".85" />
        <polygon points="0,0 96,0 0,70" fill={p} />
        <polygon points="232,0 262,0 0,192 0,170" fill="#fff" opacity=".22" />
        <polygon points="300,0 330,0 0,242 0,220" fill={s} opacity=".55" />
      </svg>;
      return <>
        <div className="absolute inset-[5%] border opacity-25" style={{ borderColor: p }} />
        <div className="absolute right-0 top-0 aspect-[300/220] w-[30%] -scale-x-100">{corner}</div>
        <div className="absolute bottom-0 left-0 aspect-[300/220] w-[30%] -scale-y-100">{corner}</div>
        <svg className="absolute bottom-[9%] right-[20%] w-[5%]" viewBox="0 0 40 40" aria-hidden><polygon points="20,3 37,35 3,35" fill="none" stroke={s} strokeWidth="2.5" /></svg>
        <svg className="absolute left-[5%] top-[24%] w-[4%]" viewBox="0 0 40 40" aria-hidden><polygon points="20,3 37,35 3,35" fill={p} opacity=".35" /></svg>
        <div className="absolute right-[5%] top-[30%] h-[12%] w-[8%] opacity-40" style={{ backgroundImage: `radial-gradient(${p} 1.4px, transparent 1.8px)`, backgroundSize: "12px 12px" }} />
      </>;
    }
    case "prestige": return <>
      <div className="absolute inset-[2.2%] opacity-40" style={{ backgroundImage: `repeating-linear-gradient(45deg, ${p} 0 1px, transparent 1px 6px), repeating-linear-gradient(-45deg, ${s} 0 1px, transparent 1px 6px)` }} />
      <div className="absolute inset-[3.8%] border-[4px] border-double bg-white" style={{ borderColor: p }} />
      <div className="absolute inset-[5.2%] border" style={{ borderColor: GOLD }} />
      <FlourishCorners color={GOLD} inset="5.8%" size="7%" />
      <svg className="absolute left-1/2 top-[2.6%] w-[3%] -translate-x-1/2" viewBox="0 0 30 30" aria-hidden><rect x="6" y="6" width="18" height="18" transform="rotate(45 15 15)" fill={GOLD} stroke="#fff" strokeWidth="2" /></svg>
      <svg className="absolute bottom-[2.6%] left-1/2 w-[3%] -translate-x-1/2" viewBox="0 0 30 30" aria-hidden><rect x="6" y="6" width="18" height="18" transform="rotate(45 15 15)" fill={GOLD} stroke="#fff" strokeWidth="2" /></svg>
      <div className="absolute bottom-[9%] left-[8%]"><Seal color={GOLD} accent={p} size={74} text="EXCELLENCE" /></div>
    </>;
    case "royal": return <>
      <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at center, #fffdf6 0%, #fbf5e4 70%, #f2e7c9 100%)" }} />
      <div className="absolute inset-[2.4%] border-2" style={{ borderColor: GOLD }} />
      <div className="absolute inset-[3.3%] border-[9px]" style={{ borderColor: p }} />
      <div className="absolute inset-[4.9%] border" style={{ borderColor: GOLD }} />
      <div className="absolute inset-[5.6%] border border-dashed opacity-60" style={{ borderColor: GOLD }} />
      <FlourishCorners color={GOLD} inset="6.2%" size="7.5%" />
      <div className="absolute left-1/2 top-[50%] aspect-square w-[34%] -translate-x-1/2 -translate-y-1/2 rounded-full border-[10px] opacity-[.05]" style={{ borderColor: p }} />
      <div className="absolute bottom-[9%] right-[8%]"><Seal color={GOLD} accent={p} size={80} text="HONOURS" /></div>
    </>;
    case "aurora": return <>
      <div className="absolute inset-0 opacity-45" style={{ background: `radial-gradient(circle at 0% 0%, ${p} 0, transparent 38%), radial-gradient(circle at 100% 100%, ${s} 0, transparent 42%), radial-gradient(circle at 100% 0%, ${s} 0, transparent 24%), radial-gradient(circle at 0% 100%, ${p} 0, transparent 22%)` }} />
      <div className="absolute inset-[4.5%] rounded-[28px] border border-white bg-white/80 shadow-[0_10px_40px_rgba(15,23,42,.10)]" />
      <div className="absolute left-[32%] right-[32%] top-[4.5%] h-[4px] rounded-b-full" style={{ background: `linear-gradient(90deg, ${p}, ${s})` }} />
      <div className="absolute bottom-[4.5%] left-[40%] right-[40%] h-[4px] rounded-t-full" style={{ background: `linear-gradient(90deg, ${s}, ${p})` }} />
      <div className="absolute inset-[6%] rounded-[22px] border opacity-30" style={{ borderColor: p }} />
    </>;
    case "corporate": return <>
      <div className="absolute inset-y-0 left-0 w-[5.5%]" style={{ background: `linear-gradient(180deg, ${p}, ${s})` }} />
      <div className="absolute inset-y-0 left-[6.3%] w-[3px]" style={{ backgroundColor: s }} />
      <div className="absolute right-0 top-0 h-[14%] w-[24%] opacity-[.14]" style={{ backgroundImage: `repeating-linear-gradient(135deg, ${p} 0 10px, transparent 10px 22px)` }} />
      <div className="absolute bottom-[4%] left-[8.5%] right-[3.5%] top-[4%] border opacity-25" style={{ borderColor: p }} />
      <div className="absolute bottom-[4%] left-[8.5%] h-[4px] w-[22%]" style={{ backgroundColor: p }} />
      <div className="absolute bottom-[4%] right-[3.5%] h-[4px] w-[10%]" style={{ backgroundColor: s }} />
    </>;
    case "ribbon": {
      const sash = <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden><polygon points="0,38 62,100 42,100 0,58" fill={p} /><polygon points="0,66 34,100 25,100 0,75" fill={s} /><polygon points="0,30 70,100 66,100 0,34" fill={GOLD} /></svg>;
      return <>
        <div className="absolute inset-[4%] border-2" style={{ borderColor: p }} />
        <div className="absolute inset-[5.4%] border opacity-50" style={{ borderColor: s }} />
        <div className="absolute left-0 top-0 aspect-square w-[22%] -scale-y-100">{sash}</div>
        <div className="absolute bottom-0 right-0 aspect-square w-[22%] -scale-x-100">{sash}</div>
        <div className="absolute bottom-[8%] left-[7%]"><Seal color={p} accent={s} size={80} text="ACHIEVER" /></div>
      </>;
    }
    case "midnight": return <>
      <div className="absolute inset-0" style={{ background: "linear-gradient(135deg, #070d1b 0%, #101b36 52%, #070d1b 100%)" }} />
      <div className="absolute inset-0 opacity-40" style={{ background: `radial-gradient(ellipse at 50% 0%, ${p} 0, transparent 55%)` }} />
      <div className="absolute inset-[3%] border" style={{ borderColor: GOLD }} />
      <div className="absolute inset-[4.1%] border opacity-50" style={{ borderColor: GOLD }} />
      <FlourishCorners color={GOLD} inset="4.8%" size="7%" />
      <div className="absolute bottom-[9%] right-[7%]"><Seal color={GOLD} accent={p} size={78} /></div>
    </>;
    case "wave": return <>
      <svg className="absolute inset-x-0 top-0 h-[23%] w-full" viewBox="0 0 1000 160" preserveAspectRatio="none" aria-hidden>
        <path d="M0 0H1000V92C820 140 650 50 470 92S140 140 0 82Z" fill={s} opacity=".55" />
        <path d="M0 0H1000V62C800 112 640 22 460 70S150 112 0 52Z" fill={p} />
      </svg>
      <svg className="absolute inset-x-0 bottom-0 h-[12%] w-full" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden>
        <path d="M0 100V40C200 0 380 80 560 46S860 10 1000 50V100Z" fill={s} opacity=".35" />
        <path d="M0 100V68C220 36 420 96 620 66S880 40 1000 72V100Z" fill={p} />
      </svg>
      <div className="absolute inset-x-[4%] bottom-[12%] top-[22%] border-x opacity-25" style={{ borderColor: p }} />
    </>;
    default: return null;
  }
}

const CertificatePreview = ({ data, certificateId, certificateRef }: { data: SimpleCertificateInput; certificateId?: string; certificateRef: React.RefObject<HTMLDivElement | null> }) => <div ref={certificateRef} className="certificate-print relative mx-auto aspect-[1.414/1] w-full max-w-[1100px] overflow-hidden bg-white p-[6%] shadow-xl print:max-w-none print:shadow-none" style={{ color: styleMeta[data.template_style]?.dark ? "#f1f5f9" : data.text_color }}>
  {data.template_style === "modern" && <><div className="absolute left-0 top-0 h-24 w-24" style={{ backgroundColor: data.primary_color }} /><div className="absolute left-12 top-0 h-16 w-16 opacity-90" style={{ backgroundColor: data.secondary_color }} /><div className="absolute bottom-0 right-0 h-20 w-20" style={{ backgroundColor: data.primary_color }} /><div className="absolute bottom-10 right-0 h-16 w-16 opacity-90" style={{ backgroundColor: data.secondary_color }} /><div className="absolute inset-[7%] border-2" style={{ borderColor: data.primary_color }} /></>}
  {data.template_style === "classic" && <><div className="absolute inset-3 border-[14px]" style={{ borderColor: data.primary_color }} /><div className="absolute inset-9 border-4 border-double opacity-60" style={{ borderColor: data.text_color }} /><div className="absolute inset-12 border border-dashed opacity-40" style={{ borderColor: data.text_color }} /><span className="absolute left-12 top-10 text-3xl opacity-50">★</span><span className="absolute right-12 top-10 text-3xl opacity-50">★</span><span className="absolute bottom-10 left-12 text-3xl opacity-50">★</span><span className="absolute bottom-10 right-12 text-3xl opacity-50">★</span></>}
  <CertificateBackdrop data={data} />
  <div className={`absolute z-20 max-w-[32%] break-words text-xs font-bold uppercase tracking-[.12em] sm:text-sm ${styleMeta[data.template_style]?.lightLabel ? "text-white" : ""}`} style={{ left: `${data.software_house_name_position_x}%`, top: `${data.software_house_name_position_y}%` }}>{data.software_house_name || "Software House"}</div>
  {certificateId && <div className="absolute right-[8.5%] top-[8%] z-30 rounded-lg bg-white p-2 text-center shadow-sm"><QRCodeSVG value={`${typeof window === "undefined" ? (process.env.NEXT_PUBLIC_SITE_URL || "https://weconnectinnovativesolutions.com") : window.location.origin}/verify-certificate/${certificateId}`} size={82} level="H" marginSize={0} /><p className="mt-1 text-[7px] font-bold uppercase tracking-wider text-slate-700">Scan to verify</p></div>}
  {data.digital_stamp_url && <div className="pointer-events-none absolute bottom-[13%] left-1/2 z-0 -translate-x-1/2" style={{ height: data.digital_stamp_size, width: data.digital_stamp_size, opacity: data.digital_stamp_opacity, marginLeft: data.digital_stamp_offset_x }}><Image src={data.digital_stamp_url} alt="Software house stamp" fill className="object-contain" unoptimized /></div>}
  <div className={`relative z-10 flex h-full flex-col items-center justify-center text-center ${styleMeta[data.template_style]?.content || ""}`}>
    {data.logo_url ? <div className="relative mb-3 shrink-0" style={{ height: data.logo_size, width: data.logo_size * 1.75 }}><Image src={data.logo_url} alt="Software house logo" fill className="object-contain" unoptimized /></div> : <div className="mb-3 text-sm font-bold uppercase tracking-[.2em]">{data.software_house_name || "Software House"}</div>}
    <h1 className={data.template_style === "classic" ? "text-3xl sm:text-5xl font-serif font-black uppercase tracking-[.14em]" : styleMeta[data.template_style]?.title || "text-3xl sm:text-5xl font-light"}>{data.template_style === "classic" ? "Certificate" : "Certificate of Completion"}</h1>{data.template_style === "classic" && <p className="mt-1 font-serif text-sm font-bold uppercase tracking-[.3em]">of Completion</p>}<p className="mt-5 text-sm sm:text-lg">This certificate is proudly awarded to</p>
    <h2 className={`my-3 text-3xl sm:text-6xl ${data.template_style === "classic" ? "font-serif italic" : styleMeta[data.template_style]?.name || "font-black"}`} style={{ color: styleMeta[data.template_style]?.dark ? GOLD : data.text_color }}>{data.student_name || "Student Name"}</h2>
    <p className="max-w-3xl text-sm leading-7 sm:text-xl">for successfully completing the <b>{data.course_name || "Internship Name"} Internship</b> at <b>{data.software_house_name || "Software House"}</b> over a period of <b>{data.duration_weeks || 8} weeks</b>, from {pretty(data.start_date)} to {pretty(data.end_date)}.</p>
    <p className="mt-3 text-xs tracking-wide sm:text-base">Software House Registration No. <b>{data.roll_number || "REGISTRATION-NUMBER"}</b></p>
    <div className="mt-4 grid w-[72%] grid-cols-3 gap-3"><Metric dark={styleMeta[data.template_style]?.dark} label="Punctuality" value={data.punctuality_percentage} color={styleMeta[data.template_style]?.dark ? GOLD : data.primary_color} /><Metric dark={styleMeta[data.template_style]?.dark} label="Task Completion" value={data.task_completion_percentage} color={styleMeta[data.template_style]?.dark ? GOLD : data.primary_color} /><Metric dark={styleMeta[data.template_style]?.dark} label="Project Involvement" value={data.project_involvement_percentage} color={styleMeta[data.template_style]?.dark ? GOLD : data.primary_color} /></div>
    <div className="relative mx-auto mt-4 w-[58%] min-w-72 max-w-2xl text-center">
      <div>
        {data.signature_url && <div className="relative mx-auto h-12 w-36 translate-y-2"><Image src={data.signature_url} alt="Digital signature" fill className="object-contain" unoptimized /></div>}
        <div className="border-b-2 pb-2" style={{ borderColor: styleMeta[data.template_style]?.dark ? GOLD : data.primary_color }}>&nbsp;</div>
        <p className="mt-2 break-words text-xs font-semibold leading-4">Head of {data.software_house_name || "Software House"}</p>
        {(data.hr_email || data.hr_contact_number) && <p className={`mt-1 break-words text-[10px] leading-4 ${styleMeta[data.template_style]?.dark ? "text-slate-300" : "text-slate-600"}`}>{data.hr_email && <span>HR: {data.hr_email}</span>}{data.hr_email && data.hr_contact_number && <span> · </span>}{data.hr_contact_number && <span>{data.hr_contact_number}</span>}</p>}
      </div>
    </div>
  </div><style jsx global>{`@media print { body * { visibility:hidden!important } .certificate-print,.certificate-print * { visibility:visible!important } .certificate-print { position:fixed!important; inset:0!important; width:100vw!important; height:100vh!important; aspect-ratio:auto!important; } @page { size:A4 landscape; margin:0 } }`}</style>
</div>;

function Metric({ label, value, color, dark }: { label: string; value: number; color: string; dark?: boolean }) { return <div className={`rounded-md border px-2 py-1.5 ${dark ? "bg-white/5" : "bg-white/80"}`} style={{ borderColor: color }}><b className="block text-sm sm:text-lg" style={{ color }}>{value}%</b><span className="block text-[9px] font-bold uppercase tracking-wide sm:text-[11px]">{label}</span></div>; }
