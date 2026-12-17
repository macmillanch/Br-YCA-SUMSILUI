import { Button } from "@/components/ui/Button";
import { SectionUnavailable } from "@/components/site/EmptyState";
import type { ContactDetails } from "@/lib/content";

function Missing({ label }: { label: string }) {
  return (
    <p className="text-sm text-ink-muted">
      {label}
      <span className="ml-1 rounded-[4px] bg-surface-container-lowest px-1.5 py-0.5 text-xs text-ink-muted">
        not published yet
      </span>
    </p>
  );
}

export function ContactSection({
  contact,
  unavailable = false,
}: {
  contact: ContactDetails;
  /** The settings could not be read, so no blank here proves anything. */
  unavailable?: boolean;
}) {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {unavailable ? (
        <SectionUnavailable what="The branch's contact details" />
      ) : (
        <address className="not-italic">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">Address</p>
          <p className="mt-2 text-[15px] leading-7">
            {contact.addressLines.map((line) => (
              <span key={line} className="block">
                {line}
              </span>
            ))}
          </p>

          <dl className="mt-5 space-y-3 text-[15px]">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                Phone
              </dt>
              <dd className="mt-1">
                {contact.phone ? (
                  <a
                    href={`tel:${contact.phone}`}
                    className="text-forest underline decoration-2 underline-offset-4"
                  >
                    {contact.phone}
                  </a>
                ) : (
                  <Missing label="The branch office phone number is" />
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                Email
              </dt>
              <dd className="mt-1">
                {contact.email ? (
                  <a
                    href={`mailto:${contact.email}`}
                    className="text-forest underline decoration-2 underline-offset-4"
                  >
                    {contact.email}
                  </a>
                ) : (
                  <Missing label="The branch office email address is" />
                )}
              </dd>
            </div>
            {contact.officeHours ? (
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  Office hours
                </dt>
                <dd className="mt-1">{contact.officeHours}</dd>
              </div>
            ) : null}
          </dl>

          <div className="mt-6 flex flex-wrap gap-3">
            <Button href="/contact" variant="ghost">
              Contact details
            </Button>
            {contact.mapUrl ? (
              <Button href={contact.mapUrl} target="_blank" rel="noreferrer">
                Open in maps
              </Button>
            ) : null}
          </div>
        </address>
      )}

      <div className="flex flex-col gap-6">
        <div className="rounded-[12px] border border-outline-variant bg-surface-container-lowest p-6">
          <h3 className="text-lg font-semibold text-on-primary">How to reach Br. YCA Sumsilui</h3>
          <p className="mt-2 text-sm leading-6 text-on-surface">
            Office-bearers keep regular hours at the branch office. Members and well-wishers are welcome
            to call, or to write to the Secretary about any matter the branch handles.
          </p>
        </div>
        <div className="relative h-[300px] w-full overflow-hidden rounded-[12px] border border-outline-variant shadow-sm sm:h-full sm:min-h-[250px]">
          <iframe 
            src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d416.68989746560266!2d92.64113564959868!3d22.591868500000004!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x30b2b3150360f05f%3A0x618ed8110363a4c7!2sBr.%20Y.C.A%20office%20Sumsilui%20(Telshosora)!5e1!3m2!1sen!2sin!4v1790494590851!5m2!1sen!2sin" 
            title="Google Maps location of Br. Y.C.A office Sumsilui"
            className="absolute inset-0 h-full w-full"
            style={{ border: 0 }} 
            allowFullScreen 
            loading="lazy" 
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      </div>
    </div>
  );
}
