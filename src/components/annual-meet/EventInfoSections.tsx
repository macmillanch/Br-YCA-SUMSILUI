import { EVENT_INFO_LABELS, type PublicEventInfo } from "@/lib/event-content";
import { EVENT_INFO_KEYS, type EventInfoKey } from "@/lib/types";

function Placeholder({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-paper p-6">
      <p className="text-xs font-bold uppercase tracking-wider text-green-700">{title}</p>
      <p className="mt-2 text-sm leading-relaxed text-ink-muted">{children}</p>
    </div>
  );
}

export function EventInfoSections({ info }: { info: PublicEventInfo }) {
  const infoByKey = new Map<EventInfoKey, PublicEventInfo["infoPages"][number]>(
    info.infoPages.map((page) => [page.key, page]),
  );
  const byDay = [1, 2].map((day) => ({
    day,
    sessions: info.programme.filter((session) => session.day === day),
  }));

  return (
    <div className="space-y-12">
      <section id="programme" aria-labelledby="programme-heading" className="scroll-mt-32">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-green-700">Official programme</p>
            <h2 id="programme-heading" className="mt-2 font-display text-3xl font-semibold text-green-950">
              Programme &amp; schedule
            </h2>
          </div>
          <p className="text-sm text-ink-muted">18–19 February 2027</p>
        </div>

        {info.programme.length === 0 ? (
          <div className="mt-6">
            <Placeholder title="Programme to be announced">
              Official programme details have not been published yet. Please check back later; session times and venues will
              only be shown here after they are officially published.
            </Placeholder>
          </div>
        ) : (
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            {byDay.map(({ day, sessions }) => (
              <div key={day} className="rounded-2xl border border-line bg-paper p-6 shadow-sm md:p-8">
                <h3 className="font-display text-xl font-semibold text-green-950">
                  Day {day} — {day === 1 ? "18 February 2027" : "19 February 2027"}
                </h3>
                {sessions.length === 0 ? (
                  <p className="mt-4 text-sm text-ink-muted">No published sessions for this day yet.</p>
                ) : (
                  <ol className="mt-5 space-y-5">
                    {sessions.map((session) => (
                      <li key={session.id} className="border-l-2 border-green-600 pl-4">
                        <p className="text-sm font-bold text-green-800">
                          {session.startLabel}–{session.endLabel}
                          {session.venue ? <span className="font-medium text-ink-muted"> · {session.venue}</span> : null}
                        </p>
                        <h4 className="mt-1 font-semibold text-green-950">{session.title}</h4>
                        {session.description ? <p className="mt-1 text-sm leading-relaxed text-ink-muted">{session.description}</p> : null}
                        <p className="mt-1 text-xs uppercase tracking-wide text-ink-muted">
                          {[session.type, session.zone].filter(Boolean).join(" · ")}
                        </p>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section id="event-info" aria-labelledby="event-info-heading" className="scroll-mt-32">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-green-700">Plan your participation</p>
        <h2 id="event-info-heading" className="mt-2 font-display text-3xl font-semibold text-green-950">
          Event information
        </h2>
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {EVENT_INFO_KEYS.map((key) => {
            const page = infoByKey.get(key);
            return page ? (
              <article key={key} className="rounded-2xl border border-line bg-paper p-6 shadow-sm md:p-8">
                <h3 className="font-display text-xl font-semibold text-green-950">{page.title || EVENT_INFO_LABELS[key]}</h3>
                <div className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-ink-muted">{page.body}</div>
              </article>
            ) : (
              <Placeholder key={key} title={`${EVENT_INFO_LABELS[key]} — to be announced`}>
                Official {EVENT_INFO_LABELS[key].toLowerCase()} details have not been published yet.
              </Placeholder>
            );
          })}
        </div>
      </section>

      <section id="announcements" aria-labelledby="announcements-heading" className="scroll-mt-32">
        <h2 id="announcements-heading" className="font-display text-2xl font-semibold text-green-950">
          Announcements
        </h2>
        {info.announcements.length === 0 ? (
          <div className="mt-4">
            <Placeholder title="No announcements yet">Official announcements for Annual Meet 2027 have not been published yet.</Placeholder>
          </div>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {info.announcements.map((announcement) => (
              <article key={announcement.id} className="rounded-2xl border border-line bg-paper p-6 shadow-sm">
                <h3 className="font-semibold text-green-950">{announcement.title}</h3>
                <div className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-muted">{announcement.body}</div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section id="documents" aria-labelledby="documents-heading" className="scroll-mt-32">
        <h2 id="documents-heading" className="font-display text-2xl font-semibold text-green-950">
          Event documents
        </h2>
        {info.documents.length === 0 ? (
          <div className="mt-4">
            <Placeholder title="No documents yet">Official event documents have not been published yet.</Placeholder>
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-paper shadow-sm">
            {info.documents.map((document) => (
              <li key={document.id} className="flex flex-wrap items-center justify-between gap-3 p-5">
                <div>
                  <p className="font-semibold text-green-950">{document.title}</p>
                  {document.description ? <p className="mt-1 text-sm text-ink-muted">{document.description}</p> : null}
                  <p className="mt-1 text-xs text-ink-muted">{document.fileName}</p>
                </div>
                <a
                  href={document.url}
                  target={document.url.startsWith("http") ? "_blank" : undefined}
                  rel={document.url.startsWith("http") ? "noopener noreferrer" : undefined}
                  className="rounded-lg bg-green-700 px-4 py-2 text-sm font-bold text-white hover:bg-green-800"
                >
                  Open document
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
