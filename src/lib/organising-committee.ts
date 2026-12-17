import { readFileSync } from "node:fs";
import { join } from "node:path";

export type OrganisingCommitteeMember = {
  positionNumber: number;
  title: string;
  name: string;
  designation: string | null;
  order: number;
};

export type OrganisingCommittee = {
  term: string;
  event: string;
  eventDates: string;
  responsibility: string;
  members: OrganisingCommitteeMember[];
};

export async function getOrganisingCommittee(): Promise<OrganisingCommittee | null> {
  try {
    const filePath = join(process.cwd(), "data", "organising-committee-2027.json");
    const raw = JSON.parse(readFileSync(filePath, "utf8"));
    return raw as OrganisingCommittee;
  } catch {
    return null;
  }
}
