/**
 * Token-free WhatsApp share text for a delegation QR card (Phase
 * 4B-4 Step 3). Deliberately takes no credential and no registration
 * ID: the QR itself travels as a downloaded PNG/card attachment,
 * never inside a wa.me URL. Contacts are labelled by source — the
 * group's own office-bearers from its registration, and the official
 * central YCA contacts from site settings — and only when present.
 */
export type QrCardShareInput = {
  orgName: string;
  memberCount: number;
  groupPresidentPhone?: string | null;
  groupGeneralSecretaryPhone?: string | null;
  officialPresidentName?: string | null;
  officialPresidentPhone?: string | null;
  officialGeneralSecretaryName?: string | null;
  officialGeneralSecretaryPhone?: string | null;
};

function contactLine(label: string, name: string | null | undefined, phone: string | null | undefined): string | null {
  const person = (name ?? "").trim();
  const number = (phone ?? "").trim();
  if (!person && !number) return null;
  return `- ${label}: ${[person, number].filter(Boolean).join(" — ")}`;
}

export function buildQrCardShareText(input: QrCardShareInput): string {
  const lines: string[] = [
    "*Central YCA Annual Meet 2027 — Delegation Meal QR*",
    "",
    `Group: *${input.orgName}*`,
    `Registered delegates: ${input.memberCount}`,
    "",
    "Meals covered: 18 February lunch & dinner, 19 February lunch & dinner. Present the group QR card to Kitchen Staff at the meal counter.",
  ];

  const groupContacts = [
    contactLine("Group President", null, input.groupPresidentPhone),
    contactLine("Group General Secretary", null, input.groupGeneralSecretaryPhone),
  ].filter((line): line is string => line !== null);
  if (groupContacts.length > 0) {
    lines.push("", "*Group contacts:*", ...groupContacts);
  }

  const officialContacts = [
    contactLine("President", input.officialPresidentName, input.officialPresidentPhone),
    contactLine("General Secretary", input.officialGeneralSecretaryName, input.officialGeneralSecretaryPhone),
  ].filter((line): line is string => line !== null);
  if (officialContacts.length > 0) {
    lines.push("", "*Official YCA central contacts:*", ...officialContacts);
  }

  lines.push(
    "",
    "Download or print your QR card from the Annual Meet 2027 status page / delegate pass, and share the QR image itself as a file attachment.",
  );

  return lines.join("\n");
}
