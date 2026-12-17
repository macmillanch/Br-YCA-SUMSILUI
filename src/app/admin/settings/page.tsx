import type { Metadata } from "next";
import { NotPermitted } from "@/components/admin/NotPermitted";
import { SettingsForm } from "@/components/admin/SettingsForm";
import { maySee, readAdminContext } from "@/lib/auth/admin-page";
import { READ_SETTINGS, getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Settings", robots: { index: false } };

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const ctx = await readAdminContext();
  if (!ctx) return null;
  if (!maySee(ctx, READ_SETTINGS)) {
    return (
      <NotPermitted
        title="Settings"
        body="Site settings, including bank details, can only be read by an editor, treasurer or super-admin. Please ask a super-admin if you need a value changed."
      />
    );
  }

  const settings = await getSettings();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl">Settings</h1>
        <p className="mt-1 text-sm text-ink-muted">
          These values appear on the public contact, donate and about pages, and in the footer. Only
          a super-admin can save them; anyone else who tries will be refused by the server.
        </p>
      </div>

      <SettingsForm initial={settings} />
    </div>
  );
}
