import type { Metadata } from "next";
import Link from "next/link";
import { collection } from "@/lib/db";
import { COLLECTIONS } from "@/lib/index-specs";
import { searchNameOf, normalizePhone } from "@/lib/validation/registrations";
import { getExistingActiveCredential } from "@/lib/annual-meet";
import { generateQrDataUrl } from "@/lib/qr-image";
import { buildQrCardShareText } from "@/lib/qr-share";
import { getSettings } from "@/lib/settings";
import type { RegistrationDoc } from "@/lib/types";

export const metadata: Metadata = {
  title: "Registration Status & QR Credential - Central YCA Annual Meet 2027",
  description: "Check your delegation registration status and retrieve your approved meal QR credential.",
};

export const dynamic = "force-dynamic";

export default async function RegistrationStatusPage({
  searchParams,
}: {
  searchParams: Promise<{ org?: string; phone?: string }>;
}) {
  const params = await searchParams;
  const orgQuery = typeof params.org === "string" ? params.org.trim() : "";
  const phoneQuery = typeof params.phone === "string" ? params.phone.trim() : "";
  const settings = await getSettings();

  let result: {
    reg?: RegistrationDoc;
    qrDataUrl?: string | null;
    hasCredential?: boolean;
    reprintUnavailable?: boolean;
    error?: string;
  } | null = null;

  if (orgQuery && phoneQuery) {
    try {
      const searchName = searchNameOf(orgQuery);
      const normalizedPh = normalizePhone(phoneQuery) ?? phoneQuery;

      const registrationsCol = await collection<RegistrationDoc>(COLLECTIONS.registrations);
      const reg = await registrationsCol.findOne({
        searchName,
        phones: normalizedPh,
      });

      if (!reg) {
        result = { error: "No matching registration found for this organization name and phone number." };
      } else {
        // Phase 4B-4 Step 3: this public lookup RETRIEVES the office-issued
        // credential for display/reprint; it never issues one. Issuance and
        // reissue are Admin/desk actions only.
        let qrDataUrl: string | null = null;
        let hasCredential = false;
        let reprintUnavailable = false;
        if (reg.status === "confirmed") {
          const existing = await getExistingActiveCredential(reg._id);
          if (existing) {
            hasCredential = true;
            if (existing.token) {
              qrDataUrl = await generateQrDataUrl(existing.token);
            } else {
              reprintUnavailable = true;
            }
          }
        }
        result = { reg, qrDataUrl, hasCredential, reprintUnavailable };
      }
    } catch (err) {
      console.error(err);
      result = { error: "An error occurred while checking registration status. Please try again." };
    }
  }

  const shareText = result?.reg
    ? buildQrCardShareText({
        orgName: result.reg.orgName,
        memberCount: result.reg.memberCount,
        groupPresidentPhone: result.reg.presidentPhone,
        groupGeneralSecretaryPhone: result.reg.gsPhone,
        officialPresidentName: settings.meetPresidentName,
        officialPresidentPhone: settings.meetPresidentPhone,
        officialGeneralSecretaryName: settings.meetGsName,
        officialGeneralSecretaryPhone: settings.meetGsPhone,
      })
    : "";

  return (
    <div className="container-page py-12 md:py-16 max-w-3xl space-y-10">
      <div>
        <div className="flex items-center gap-3 mb-2">
          <Link href="/annual-meet-2027" className="text-sm font-semibold text-green-700 hover:underline">
            &larr; Central YCA Annual Meet 2027
          </Link>
          <span className="text-slate-300">/</span>
          <span className="text-sm text-slate-500">Status & QR Retrieval</span>
        </div>
        <h1 className="text-3xl font-black text-green-950 font-display">Delegation Status & QR Check</h1>
        <p className="mt-2 text-slate-600 text-sm">
          Enter your registered branch or zone name and one of the office-bearer phone numbers to check your registration status and access your meal QR credential.
        </p>
      </div>

      <form method="GET" className="rounded-2xl border border-line bg-white p-6 md:p-8 shadow-sm space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="org" className="block text-sm font-semibold text-green-950 mb-1">
              Branch or Zone Name
            </label>
            <input
              type="text"
              id="org"
              name="org"
              defaultValue={orgQuery}
              required
              placeholder="e.g. Aizawl Central Branch"
              className="w-full rounded-xl border border-line px-4 py-2.5 text-sm focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-600/20"
            />
          </div>
          <div>
            <label htmlFor="phone" className="block text-sm font-semibold text-green-950 mb-1">
              Office-Bearer Phone Number
            </label>
            <input
              type="text"
              id="phone"
              name="phone"
              defaultValue={phoneQuery}
              required
              placeholder="10-digit mobile number"
              className="w-full rounded-xl border border-line px-4 py-2.5 text-sm focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-600/20"
            />
          </div>
        </div>
        <button
          type="submit"
          className="w-full rounded-xl bg-gradient-to-r from-green-700 to-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-sm transition-all hover:scale-[1.01]"
        >
          Check Status &amp; Retrieve QR
        </button>
      </form>

      {result?.error ? (
        <div role="alert" className="rounded-2xl border border-red-700/30 bg-red-50 p-6 text-sm text-red-700">
          {result.error}
        </div>
      ) : null}

      {result?.reg ? (
        <div className="rounded-2xl border border-green-200 bg-gradient-to-br from-green-50 to-emerald-50 p-6 md:p-8 shadow-sm space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-green-200 pb-4">
            <div>
              <span className="inline-block rounded-[4px] bg-green-200 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-green-900 mb-1">
                {result.reg.orgType === "branch" ? "Branch YCA" : "Zonal YCA"}
              </span>
              <h2 className="text-2xl font-bold text-green-950">{result.reg.orgName}</h2>
            </div>
            <div>
              <span
                className={`inline-block rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${
                  result.reg.status === "confirmed"
                    ? "bg-green-600 text-white"
                    : result.reg.status === "waitlisted"
                    ? "bg-amber-500 text-white"
                    : result.reg.status === "declined"
                    ? "bg-red-600 text-white"
                    : "bg-slate-300 text-slate-800"
                }`}
              >
                {result.reg.status}
              </span>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 text-sm">
            <div>
              <span className="block text-xs font-medium text-slate-500 uppercase">Representative Contact</span>
              <span className="font-semibold text-green-950">{result.reg.delegateName}</span>
            </div>
            <div>
              <span className="block text-xs font-medium text-slate-500 uppercase">Registered Delegates</span>
              <span className="font-semibold text-green-950">{result.reg.memberCount} members</span>
            </div>
            <div>
              <span className="block text-xs font-medium text-slate-500 uppercase">Accommodation Required</span>
              <span className="font-semibold text-green-950 uppercase">{result.reg.accommodation}</span>
            </div>
            </div>

          {result.reg.status === "confirmed" ? (
            <div className="rounded-xl border border-green-300 bg-white p-6 space-y-4">
              <div className="border-b border-green-100 pb-3">
                <p className="text-xs font-bold uppercase tracking-wider text-green-800">Central YCA Annual Meet 2027</p>
                <h3 className="font-bold text-green-950 text-lg mt-1">Delegation Meal QR Credential</h3>
                <p className="text-xs text-slate-600 mt-1">
                  Valid for all 4 meal sessions (18 &amp; 19 February 2027 - Lunch &amp; Dinner).
                </p>
              </div>

              {/* Group + official contacts, clearly labelled by source */}
              <div className="rounded-lg bg-green-50 p-4 border border-green-200 text-xs space-y-3">
                <div className="space-y-1 text-green-900">
                  <p className="font-bold text-green-950 uppercase tracking-wider">Group Contacts</p>
                  <p>
                    <span className="font-semibold">Group President:</span>{" "}
                    {result.reg.presidentPhone || "Not provided during registration"}
                  </p>
                  <p>
                    <span className="font-semibold">Group General Secretary:</span>{" "}
                    {result.reg.gsPhone || "Not provided during registration"}
                  </p>
                </div>
                {(settings.meetPresidentName || settings.meetPresidentPhone || settings.meetGsName || settings.meetGsPhone) ? (
                  <div className="space-y-1 text-green-900 border-t border-green-200 pt-2">
                    <p className="font-bold text-green-950 uppercase tracking-wider">Official YCA Central Contacts</p>
                    {(settings.meetPresidentName || settings.meetPresidentPhone) ? (
                      <p>
                        <span className="font-semibold">President:</span>{" "}
                        {[settings.meetPresidentName, settings.meetPresidentPhone].filter(Boolean).join(" — ")}
                      </p>
                    ) : null}
                    {(settings.meetGsName || settings.meetGsPhone) ? (
                      <p>
                        <span className="font-semibold">General Secretary:</span>{" "}
                        {[settings.meetGsName, settings.meetGsPhone].filter(Boolean).join(" — ")}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {result.qrDataUrl ? (
                <div className="space-y-4 pt-2">
                  <div className="flex flex-col items-center justify-center p-6 bg-slate-50 rounded-xl border border-dashed border-green-300">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={result.qrDataUrl}
                      alt={`Delegation meal QR code for ${result.reg.orgName}`}
                      className="w-56 h-56 bg-white p-2 rounded-xl shadow-sm"
                    />
                    <p className="mt-4 text-xs text-slate-600 text-center max-w-sm">
                      Present this QR code to <strong>Kitchen Staff</strong> at the meal distribution
                      counter at every meal. This one QR works for all four meals — 18 February
                      (lunch &amp; dinner) and 19 February (lunch &amp; dinner).
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 transition-colors"
                    >
                      Share via WhatsApp
                    </a>
                    <a
                      href={result.qrDataUrl}
                      download="yca-group-qr.png"
                      className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 rounded-xl border border-green-700 bg-green-50 px-4 py-2.5 text-xs font-bold text-green-900 hover:bg-green-100 transition-colors"
                    >
                      Download QR Card
                    </a>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Tip: download the QR image and share that file in WhatsApp so your group can
                    print or show the card at the counter.
                  </p>
                </div>
              ) : result.hasCredential ? (
                <p className="text-xs text-slate-500 italic">
                  Your group QR was issued earlier and cannot be reprinted from this page. Please
                  contact the registration office for a printed reprint.
                </p>
              ) : (
                <p className="text-xs text-slate-500 italic">
                  Your group QR has not been issued yet. The registration office issues QR
                  credentials after confirmation — please contact the office if you expected one.
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 leading-relaxed">
              <strong>Note:</strong> Your registration status is currently <strong>{result.reg.status}</strong>. Once approved by the administration, your secure meal QR credential will appear here automatically.
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
