"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type {
  EventAnnouncementRecord,
  EventDocumentRecord,
  EventInfoPageRecord,
  ProgrammeSessionRecord,
} from "@/lib/event-content";

export type AnnualMeetContentData = {
  programme: ProgrammeSessionRecord[];
  announcements: EventAnnouncementRecord[];
  documents: EventDocumentRecord[];
  infoPages: EventInfoPageRecord[];
};

type Status = "draft" | "published";

const INFO_SECTIONS = [
  { key: "overview", label: "Event overview" },
  { key: "venue", label: "Venue" },
  { key: "travel", label: "Travel" },
  { key: "guidelines", label: "Guidelines" },
  { key: "contacts", label: "Contacts" },
  { key: "emergency", label: "Emergency information" },
] as const;

const SESSION_TYPES = ["plenary", "session", "meal", "break", "ceremony", "cultural"] as const;

type ApiBody<T> = { data: T; error?: { message?: string } };

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const body = (await response.json().catch(() => null)) as ApiBody<T> | null;
  if (!response.ok) throw new Error(body?.error?.message ?? "Request failed. Please try again.");
  return body?.data as T;
}

function timeToMinutes(value: string): number {
  const [hours, minutes] = value.split(":").map(Number);
  return (hours || 0) * 60 + (minutes || 0);
}

function minutesToTime(value: number): string {
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}

const inputClass =
  "w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-600/20";
const labelClass = "mb-1 block text-xs font-bold uppercase tracking-wide text-ink-muted";

function StatusBadge({ status }: { status: Status | "published" | "draft" }) {
  return (
    <span
      className={`inline-block rounded px-2 py-0.5 text-[11px] font-bold uppercase ${
        status === "published" ? "bg-green-100 text-green-900" : "bg-slate-100 text-slate-700"
      }`}
    >
      {status}
    </span>
  );
}

export function AnnualMeetContentManager({ initial }: { initial: AnnualMeetContentData }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [programmeForm, setProgrammeForm] = useState({
    id: "",
    day: 1,
    title: "",
    description: "",
    start: "09:00",
    end: "10:00",
    venue: "",
    zone: "",
    type: "session" as ProgrammeSessionRecord["type"],
    order: "",
    published: false,
  });
  const [announcementForm, setAnnouncementForm] = useState({
    id: "",
    title: "",
    body: "",
    status: "draft" as Status,
  });
  const [documentForm, setDocumentForm] = useState({
    id: "",
    title: "",
    description: "",
    url: "",
    fileName: "",
    mimeType: "",
    sizeMb: "",
    status: "draft" as Status,
  });
  const [infoForm, setInfoForm] = useState({
    key: "overview" as EventInfoPageRecord["key"],
    title: "",
    body: "",
    status: "draft" as Status,
  });

  const infoByKey = useMemo(() => new Map(data.infoPages.map((page) => [page.key, page])), [data.infoPages]);

  async function run(action: () => Promise<void>, success: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(success);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Request failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function upsertProgramme(record: ProgrammeSessionRecord) {
    setData((current) => ({
      ...current,
      programme: current.programme.some((item) => item.id === record.id)
        ? current.programme.map((item) => (item.id === record.id ? record : item))
        : [record, ...current.programme],
    }));
  }

  function upsertAnnouncement(record: EventAnnouncementRecord) {
    setData((current) => ({
      ...current,
      announcements: current.announcements.some((item) => item.id === record.id)
        ? current.announcements.map((item) => (item.id === record.id ? record : item))
        : [record, ...current.announcements],
    }));
  }

  function upsertDocument(record: EventDocumentRecord) {
    setData((current) => ({
      ...current,
      documents: current.documents.some((item) => item.id === record.id)
        ? current.documents.map((item) => (item.id === record.id ? record : item))
        : [record, ...current.documents],
    }));
  }

  function upsertInfo(record: EventInfoPageRecord) {
    setData((current) => ({
      ...current,
      infoPages: current.infoPages.some((item) => item.key === record.key)
        ? current.infoPages.map((item) => (item.key === record.key ? record : item))
        : [...current.infoPages, record],
    }));
  }

  async function submitProgramme(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const start = timeToMinutes(programmeForm.start);
    const end = timeToMinutes(programmeForm.end);
    if (end <= start) {
      setError("Programme end time must be after the start time.");
      return;
    }
    await run(async () => {
      const payload = {
        day: programmeForm.day,
        title: programmeForm.title,
        description: programmeForm.description,
        start,
        end,
        venue: programmeForm.venue,
        zone: programmeForm.zone,
        type: programmeForm.type,
        order: programmeForm.order === "" ? undefined : Number(programmeForm.order),
        published: programmeForm.published,
      };
      const record = programmeForm.id
        ? await api<ProgrammeSessionRecord>(`/api/admin/annual-meet/content/programme/${programmeForm.id}`, {
            method: "PATCH",
            body: JSON.stringify(payload),
          })
        : await api<ProgrammeSessionRecord>("/api/admin/annual-meet/content/programme", {
            method: "POST",
            body: JSON.stringify(payload),
          });
      upsertProgramme(record);
      setProgrammeForm({
        id: "",
        day: 1,
        title: "",
        description: "",
        start: "09:00",
        end: "10:00",
        venue: "",
        zone: "",
        type: "session",
        order: "",
        published: false,
      });
    }, programmeForm.id ? "Programme session updated." : "Programme session created.");
  }

  async function submitAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run(async () => {
      const payload = { title: announcementForm.title, body: announcementForm.body, status: announcementForm.status };
      const record = announcementForm.id
        ? await api<EventAnnouncementRecord>(`/api/admin/annual-meet/content/announcements/${announcementForm.id}`, {
            method: "PATCH",
            body: JSON.stringify(payload),
          })
        : await api<EventAnnouncementRecord>("/api/admin/annual-meet/content/announcements", {
            method: "POST",
            body: JSON.stringify(payload),
          });
      upsertAnnouncement(record);
      setAnnouncementForm({ id: "", title: "", body: "", status: "draft" });
    }, announcementForm.id ? "Announcement updated." : "Announcement created.");
  }

  async function submitDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run(async () => {
      const payload = {
        title: documentForm.title,
        description: documentForm.description,
        url: documentForm.url,
        fileName: documentForm.fileName || undefined,
        mimeType: documentForm.mimeType || undefined,
        sizeBytes: documentForm.sizeMb === "" ? undefined : Math.round(Number(documentForm.sizeMb) * 1024 * 1024),
        status: documentForm.status,
      };
      const record = documentForm.id
        ? await api<EventDocumentRecord>(`/api/admin/annual-meet/content/documents/${documentForm.id}`, {
            method: "PATCH",
            body: JSON.stringify(payload),
          })
        : await api<EventDocumentRecord>("/api/admin/annual-meet/content/documents", {
            method: "POST",
            body: JSON.stringify(payload),
          });
      upsertDocument(record);
      setDocumentForm({ id: "", title: "", description: "", url: "", fileName: "", mimeType: "", sizeMb: "", status: "draft" });
    }, documentForm.id ? "Document updated." : "Document created.");
  }

  async function submitInfo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await run(async () => {
      const record = await api<EventInfoPageRecord>("/api/admin/annual-meet/content/info", {
        method: "POST",
        body: JSON.stringify(infoForm),
      });
      upsertInfo(record);
    }, "Event information section saved.");
  }

  async function toggleProgramme(record: ProgrammeSessionRecord) {
    await run(async () => {
      const updated = await api<ProgrammeSessionRecord>(`/api/admin/annual-meet/content/programme/${record.id}/publish`, {
        method: "POST",
        body: JSON.stringify({ published: !record.published }),
      });
      upsertProgramme(updated);
    }, record.published ? "Programme session unpublished." : "Programme session published to website and Delegate PWA.");
  }

  async function toggleAnnouncement(record: EventAnnouncementRecord) {
    await run(async () => {
      const updated = await api<EventAnnouncementRecord>(
        `/api/admin/annual-meet/content/announcements/${record.id}/publish`,
        { method: "POST", body: JSON.stringify({ published: record.status !== "published" }) },
      );
      upsertAnnouncement(updated);
    }, record.status === "published" ? "Announcement unpublished." : "Announcement published.");
  }

  async function toggleDocument(record: EventDocumentRecord) {
    await run(async () => {
      const updated = await api<EventDocumentRecord>(`/api/admin/annual-meet/content/documents/${record.id}/publish`, {
        method: "POST",
        body: JSON.stringify({ published: record.status !== "published" }) },
      );
      upsertDocument(updated);
    }, record.status === "published" ? "Document unpublished." : "Document published.");
  }

  async function toggleInfo(page: EventInfoPageRecord) {
    await run(async () => {
      const updated = await api<EventInfoPageRecord>(`/api/admin/annual-meet/content/info/${page.key}/publish`, {
        method: "POST",
        body: JSON.stringify({ published: page.status !== "published" }) },
      );
      upsertInfo(updated);
    }, page.status === "published" ? "Section unpublished." : "Section published.");
  }

  function loadInfo(key: EventInfoPageRecord["key"]) {
    const page = infoByKey.get(key);
    setInfoForm({
      key,
      title: page?.title ?? INFO_SECTIONS.find((section) => section.key === key)?.label ?? "",
      body: page?.body ?? "",
      status: page?.status ?? "draft",
    });
  }

  return (
    <div className="space-y-8">
      {error ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          {error}
        </div>
      ) : null}
      {notice ? (
        <div role="status" className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-900">
          {notice}
        </div>
      ) : null}

      <section className="rounded-2xl border border-line bg-white p-6 shadow-sm">
        <h2 className="font-display text-xl font-semibold text-green-950">Programme sessions</h2>
        <p className="mt-1 text-sm text-ink-muted">Published sessions appear immediately on the public website and in the Delegate PWA.</p>
        <form onSubmit={submitProgramme} className="mt-5 grid gap-4 md:grid-cols-4">
          <div>
            <label className={labelClass} htmlFor="programme-title">Title</label>
            <input id="programme-title" required value={programmeForm.title} onChange={(e) => setProgrammeForm({ ...programmeForm, title: e.target.value })} className={inputClass} />
          </div>
          <div>
            <label className={labelClass} htmlFor="programme-day">Day</label>
            <select id="programme-day" value={programmeForm.day} onChange={(e) => setProgrammeForm({ ...programmeForm, day: Number(e.target.value) })} className={inputClass}>
              <option value={1}>Day 1 — 18 Feb</option>
              <option value={2}>Day 2 — 19 Feb</option>
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="programme-type">Type</label>
            <select id="programme-type" value={programmeForm.type} onChange={(e) => setProgrammeForm({ ...programmeForm, type: e.target.value as ProgrammeSessionRecord["type"] })} className={inputClass}>
              {SESSION_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="programme-order">Order (optional)</label>
            <input id="programme-order" type="number" min={0} value={programmeForm.order} onChange={(e) => setProgrammeForm({ ...programmeForm, order: e.target.value })} className={inputClass} />
          </div>
          <div>
            <label className={labelClass} htmlFor="programme-start">Start</label>
            <input id="programme-start" type="time" required value={programmeForm.start} onChange={(e) => setProgrammeForm({ ...programmeForm, start: e.target.value })} className={inputClass} />
          </div>
          <div>
            <label className={labelClass} htmlFor="programme-end">End</label>
            <input id="programme-end" type="time" required value={programmeForm.end} onChange={(e) => setProgrammeForm({ ...programmeForm, end: e.target.value })} className={inputClass} />
          </div>
          <div>
            <label className={labelClass} htmlFor="programme-venue">Venue</label>
            <input id="programme-venue" value={programmeForm.venue} onChange={(e) => setProgrammeForm({ ...programmeForm, venue: e.target.value })} className={inputClass} />
          </div>
          <div>
            <label className={labelClass} htmlFor="programme-zone">Zone / area</label>
            <input id="programme-zone" value={programmeForm.zone} onChange={(e) => setProgrammeForm({ ...programmeForm, zone: e.target.value })} className={inputClass} />
          </div>
          <div className="md:col-span-3">
            <label className={labelClass} htmlFor="programme-description">Description</label>
            <textarea id="programme-description" rows={2} value={programmeForm.description} onChange={(e) => setProgrammeForm({ ...programmeForm, description: e.target.value })} className={inputClass} />
          </div>
          <label className="flex items-center gap-2 self-end pb-2 text-sm font-semibold text-green-950">
            <input type="checkbox" checked={programmeForm.published} onChange={(e) => setProgrammeForm({ ...programmeForm, published: e.target.checked })} />
            Publish now
          </label>
          <div className="flex gap-2 md:col-span-4">
            <button disabled={busy} className="rounded-lg bg-green-700 px-4 py-2 text-sm font-bold text-white hover:bg-green-800 disabled:opacity-60">
              {programmeForm.id ? "Update session" : "Create session"}
            </button>
            {programmeForm.id ? (
              <button type="button" disabled={busy} onClick={() => setProgrammeForm({ id: "", day: 1, title: "", description: "", start: "09:00", end: "10:00", venue: "", zone: "", type: "session", order: "", published: false })} className="rounded-lg border border-line px-4 py-2 text-sm font-bold text-green-900 disabled:opacity-60">
                Cancel edit
              </button>
            ) : null}
          </div>
        </form>

        <ul className="mt-6 divide-y divide-line">
          {data.programme.length === 0 ? <li className="py-4 text-sm text-ink-muted">No programme sessions yet.</li> : data.programme.map((session) => (
            <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-semibold text-green-950">Day {session.day} · {session.startLabel}–{session.endLabel} · {session.title}</p>
                <p className="text-xs text-ink-muted">{[session.type, session.venue, session.zone].filter(Boolean).join(" · ")}</p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={session.published ? "published" : "draft"} />
                <button disabled={busy} onClick={() => setProgrammeForm({ id: session.id, day: session.day, title: session.title, description: session.description, start: minutesToTime(session.start), end: minutesToTime(session.end), venue: session.venue, zone: session.zone, type: session.type, order: String(session.order), published: session.published })} className="rounded bg-green-50 px-3 py-1 text-xs font-bold text-green-900 hover:bg-green-100 disabled:opacity-60">Edit</button>
                <button disabled={busy} onClick={() => toggleProgramme(session)} className="rounded bg-green-700 px-3 py-1 text-xs font-bold text-white hover:bg-green-800 disabled:opacity-60">{session.published ? "Unpublish" : "Publish"}</button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-line bg-white p-6 shadow-sm">
        <h2 className="font-display text-xl font-semibold text-green-950">Information sections</h2>
        <form onSubmit={submitInfo} className="mt-5 grid gap-4 md:grid-cols-4">
          <div>
            <label className={labelClass} htmlFor="info-key">Section</label>
            <select id="info-key" value={infoForm.key} onChange={(e) => loadInfo(e.target.value as EventInfoPageRecord["key"])} className={inputClass}>
              {INFO_SECTIONS.map((section) => <option key={section.key} value={section.key}>{section.label}</option>)}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="info-title">Title</label>
            <input id="info-title" required value={infoForm.title} onChange={(e) => setInfoForm({ ...infoForm, title: e.target.value })} className={inputClass} />
          </div>
          <div>
            <label className={labelClass} htmlFor="info-status">Status</label>
            <select id="info-status" value={infoForm.status} onChange={(e) => setInfoForm({ ...infoForm, status: e.target.value as Status })} className={inputClass}>
              <option value="draft">Draft — do not publish yet</option>
              <option value="published">Published</option>
            </select>
          </div>
          <div className="md:col-span-4">
            <label className={labelClass} htmlFor="info-body">Body</label>
            <textarea id="info-body" required rows={6} value={infoForm.body} onChange={(e) => setInfoForm({ ...infoForm, body: e.target.value })} className={inputClass} />
          </div>
          <button disabled={busy} className="rounded-lg bg-green-700 px-4 py-2 text-sm font-bold text-white hover:bg-green-800 disabled:opacity-60">Save section</button>
        </form>
        <ul className="mt-6 divide-y divide-line">
          {INFO_SECTIONS.map((section) => {
            const page = infoByKey.get(section.key);
            return (
              <li key={section.key} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold text-green-950">{page?.title ?? section.label}</p>
                  <p className="text-xs text-ink-muted">{page ? page.body.slice(0, 120) : "Not created yet — shows a “to be announced” placeholder publicly."}</p>
                </div>
                <div className="flex items-center gap-2">
                  {page ? <StatusBadge status={page.status} /> : null}
                  <button disabled={busy} onClick={() => loadInfo(section.key)} className="rounded bg-green-50 px-3 py-1 text-xs font-bold text-green-900 hover:bg-green-100 disabled:opacity-60">Edit</button>
                  {page ? <button disabled={busy} onClick={() => toggleInfo(page)} className="rounded bg-green-700 px-3 py-1 text-xs font-bold text-white hover:bg-green-800 disabled:opacity-60">{page.status === "published" ? "Unpublish" : "Publish"}</button> : null}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="grid gap-8 xl:grid-cols-2">
        <section className="rounded-2xl border border-line bg-white p-6 shadow-sm">
          <h2 className="font-display text-xl font-semibold text-green-950">Announcements</h2>
          <form onSubmit={submitAnnouncement} className="mt-5 space-y-4">
            <div>
              <label className={labelClass} htmlFor="announcement-title">Title</label>
              <input id="announcement-title" required value={announcementForm.title} onChange={(e) => setAnnouncementForm({ ...announcementForm, title: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="announcement-body">Body</label>
              <textarea id="announcement-body" required rows={4} value={announcementForm.body} onChange={(e) => setAnnouncementForm({ ...announcementForm, body: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="announcement-status">Status</label>
              <select id="announcement-status" value={announcementForm.status} onChange={(e) => setAnnouncementForm({ ...announcementForm, status: e.target.value as Status })} className={inputClass}>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
              </select>
            </div>
            <div className="flex gap-2">
              <button disabled={busy} className="rounded-lg bg-green-700 px-4 py-2 text-sm font-bold text-white hover:bg-green-800 disabled:opacity-60">{announcementForm.id ? "Update announcement" : "Create announcement"}</button>
              {announcementForm.id ? <button type="button" disabled={busy} onClick={() => setAnnouncementForm({ id: "", title: "", body: "", status: "draft" })} className="rounded-lg border border-line px-4 py-2 text-sm font-bold text-green-900 disabled:opacity-60">Cancel edit</button> : null}
            </div>
          </form>
          <ul className="mt-6 divide-y divide-line">
            {data.announcements.length === 0 ? <li className="py-4 text-sm text-ink-muted">No announcements yet.</li> : data.announcements.map((announcement) => (
              <li key={announcement.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div><p className="font-semibold text-green-950">{announcement.title}</p><p className="text-xs text-ink-muted">{announcement.body.slice(0, 120)}</p></div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={announcement.status} />
                  <button disabled={busy} onClick={() => setAnnouncementForm({ id: announcement.id, title: announcement.title, body: announcement.body, status: announcement.status })} className="rounded bg-green-50 px-3 py-1 text-xs font-bold text-green-900 hover:bg-green-100 disabled:opacity-60">Edit</button>
                  <button disabled={busy} onClick={() => toggleAnnouncement(announcement)} className="rounded bg-green-700 px-3 py-1 text-xs font-bold text-white hover:bg-green-800 disabled:opacity-60">{announcement.status === "published" ? "Unpublish" : "Publish"}</button>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-line bg-white p-6 shadow-sm">
          <h2 className="font-display text-xl font-semibold text-green-950">Event documents</h2>
          <p className="mt-1 text-sm text-ink-muted">Use an https URL or a site-relative path to an approved uploaded file.</p>
          <form onSubmit={submitDocument} className="mt-5 space-y-4">
            <div>
              <label className={labelClass} htmlFor="document-title">Title</label>
              <input id="document-title" required value={documentForm.title} onChange={(e) => setDocumentForm({ ...documentForm, title: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="document-url">Document URL</label>
              <input id="document-url" required value={documentForm.url} onChange={(e) => setDocumentForm({ ...documentForm, url: e.target.value })} placeholder="https://… or /uploads/…" className={inputClass} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="document-file">File name (optional)</label>
                <input id="document-file" value={documentForm.fileName} onChange={(e) => setDocumentForm({ ...documentForm, fileName: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass} htmlFor="document-mime">MIME type (optional)</label>
                <input id="document-mime" value={documentForm.mimeType} onChange={(e) => setDocumentForm({ ...documentForm, mimeType: e.target.value })} placeholder="application/pdf" className={inputClass} />
              </div>
              <div>
                <label className={labelClass} htmlFor="document-size">Size in MB (optional)</label>
                <input id="document-size" type="number" min={0} step="0.01" value={documentForm.sizeMb} onChange={(e) => setDocumentForm({ ...documentForm, sizeMb: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className={labelClass} htmlFor="document-status">Status</label>
                <select id="document-status" value={documentForm.status} onChange={(e) => setDocumentForm({ ...documentForm, status: e.target.value as Status })} className={inputClass}>
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                </select>
              </div>
            </div>
            <div>
              <label className={labelClass} htmlFor="document-description">Description</label>
              <textarea id="document-description" rows={3} value={documentForm.description} onChange={(e) => setDocumentForm({ ...documentForm, description: e.target.value })} className={inputClass} />
            </div>
            <div className="flex gap-2">
              <button disabled={busy} className="rounded-lg bg-green-700 px-4 py-2 text-sm font-bold text-white hover:bg-green-800 disabled:opacity-60">{documentForm.id ? "Update document" : "Create document"}</button>
              {documentForm.id ? <button type="button" disabled={busy} onClick={() => setDocumentForm({ id: "", title: "", description: "", url: "", fileName: "", mimeType: "", sizeMb: "", status: "draft" })} className="rounded-lg border border-line px-4 py-2 text-sm font-bold text-green-900 disabled:opacity-60">Cancel edit</button> : null}
            </div>
          </form>
          <ul className="mt-6 divide-y divide-line">
            {data.documents.length === 0 ? <li className="py-4 text-sm text-ink-muted">No event documents yet.</li> : data.documents.map((document) => (
              <li key={document.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div><p className="font-semibold text-green-950">{document.title}</p><p className="text-xs text-ink-muted">{document.fileName} · {document.url}</p></div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={document.status} />
                  <button disabled={busy} onClick={() => setDocumentForm({ id: document.id, title: document.title, description: document.description, url: document.url, fileName: document.fileName, mimeType: document.mimeType ?? "", sizeMb: document.sizeBytes ? String(document.sizeBytes / 1024 / 1024) : "", status: document.status })} className="rounded bg-green-50 px-3 py-1 text-xs font-bold text-green-900 hover:bg-green-100 disabled:opacity-60">Edit</button>
                  <button disabled={busy} onClick={() => toggleDocument(document)} className="rounded bg-green-700 px-3 py-1 text-xs font-bold text-white hover:bg-green-800 disabled:opacity-60">{document.status === "published" ? "Unpublish" : "Publish"}</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
