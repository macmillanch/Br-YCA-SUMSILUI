"use client";

import { useActionState, useEffect, useState } from "react";

import { submitRegistration, type RegistrationState } from "./actions";

type Values = {
  orgType: string;
  orgName: string;
  delegateName: string;
  memberCount: string;
  presidentPhone: string;
  gsPhone: string;
  accommodation: string;
};

const BLANK: Values = {
  orgType: "",
  orgName: "",
  delegateName: "",
  memberCount: "",
  presidentPhone: "",
  gsPhone: "",
  accommodation: "",
};

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 text-sm font-medium text-red-700">
      {message}
    </p>
  );
}

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none transition-all focus:border-green-500 focus:ring-4 focus:ring-green-500/10 placeholder:text-slate-400 disabled:opacity-60";

/**
 * A delegation's registration, held in this component so a sentence the server
 * sends back does not also throw away everything that was typed.
 *
 * There is no sign-in and no phone challenge on this screen: the office confirms
 * a delegation after it arrives, and the numbers are kept for that call. The
 * hidden `website` box is a honeypot — a person never sees it, and a script that
 * fills every input is answered with the success page and no record.
 */
export function RegistrationForm() {
  const [state, formAction, isPending] = useActionState<RegistrationState, FormData>(
    submitRegistration,
    null,
  );
  const [values, setValues] = useState<Values>(BLANK);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => setHydrated(true), []);

  const errorFor = (field: keyof Values) => state?.fieldErrors?.[field];
  const set = <K extends keyof Values>(field: K, value: Values[K]) =>
    setValues((current) => ({ ...current, [field]: value }));

  return (
    <form className="space-y-10" action={formAction} data-hydrated={hydrated ? "true" : undefined}>
      {state?.error ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4">
          <h3 className="text-sm font-bold text-red-800">Registration not sent</h3>
          <p className="mt-1 text-sm text-red-700">{state.error}</p>
        </div>
      ) : null}

      {/* A person cannot see or tab to this; a script fills it in. */}
      <div className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden" aria-hidden="true">
        <label htmlFor="website">Leave this box empty</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      {/* Organization Details */}
      <fieldset className="space-y-6">
        <legend className="flex items-center gap-4">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-green-100 font-bold text-green-700">
            1
          </span>
          <span className="text-xl font-bold text-green-950">Organization Details</span>
        </legend>

        <div className="ml-12 grid gap-6 sm:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="orgType" className="text-sm font-bold text-slate-700">
              Organization type
            </label>
            <select
              id="orgType"
              name="orgType"
              value={values.orgType}
              onChange={(event) => set("orgType", event.target.value)}
              className={inputClass}
              aria-invalid={Boolean(errorFor("orgType"))}
              aria-describedby={errorFor("orgType") ? "orgType-error" : undefined}
              required
              disabled={isPending}
            >
              <option value="">Select type…</option>
              <option value="branch">Branch YCA</option>
              <option value="zonal">Zonal YCA</option>
            </select>
            <FieldError id="orgType-error" message={errorFor("orgType")} />
          </div>

          <div className="space-y-2">
            <label htmlFor="orgName" className="text-sm font-bold text-slate-700">
              Name of branch or zone
            </label>
            <input
              id="orgName"
              name="orgName"
              type="text"
              value={values.orgName}
              onChange={(event) => set("orgName", event.target.value)}
              placeholder="e.g. Sumsilui Branch"
              className={inputClass}
              aria-invalid={Boolean(errorFor("orgName"))}
              aria-describedby={errorFor("orgName") ? "orgName-error" : undefined}
              required
              disabled={isPending}
            />
            <FieldError id="orgName-error" message={errorFor("orgName")} />
          </div>
        </div>
      </fieldset>

      {/* Delegation Details */}
      <fieldset className="space-y-6 border-t border-slate-200/60 pt-8">
        <legend className="flex items-center gap-4">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-green-100 font-bold text-green-700">
            2
          </span>
          <span className="text-xl font-bold text-green-950">Delegation Details</span>
        </legend>

        <div className="ml-12 space-y-6">
          <div className="grid gap-6 sm:grid-cols-2">
            <div className="space-y-2">
              <label htmlFor="delegateName" className="text-sm font-bold text-slate-700">
                Lead delegate name
              </label>
              <input
                id="delegateName"
                name="delegateName"
                type="text"
                value={values.delegateName}
                onChange={(event) => set("delegateName", event.target.value)}
                placeholder="Full name of the team leader"
                className={inputClass}
                aria-invalid={Boolean(errorFor("delegateName"))}
                aria-describedby={errorFor("delegateName") ? "delegateName-error" : undefined}
                required
                disabled={isPending}
              />
              <FieldError id="delegateName-error" message={errorFor("delegateName")} />
            </div>

            <div className="space-y-2">
              <label htmlFor="memberCount" className="text-sm font-bold text-slate-700">
                Total members attending
              </label>
              <input
                id="memberCount"
                name="memberCount"
                type="number"
                min="1"
                max="500"
                value={values.memberCount}
                onChange={(event) => set("memberCount", event.target.value)}
                placeholder="e.g. 5"
                className={inputClass}
                aria-invalid={Boolean(errorFor("memberCount"))}
                aria-describedby={errorFor("memberCount") ? "memberCount-error" : undefined}
                required
                disabled={isPending}
              />
              <FieldError id="memberCount-error" message={errorFor("memberCount")} />
            </div>
          </div>

          <div className="pt-2">
            <h3 className="mb-2 border-b border-slate-200/60 pb-2 text-sm font-bold text-slate-900">
              Office bearer contact numbers
            </h3>
            <p className="mb-4 text-xs text-slate-500">
              Give at least one mobile number. It is used only to reach this delegation about the
              meet, and is visible only to the office.
            </p>
            <div className="grid gap-6 sm:grid-cols-2">
              {(
                [
                  ["presidentPhone", "President"],
                  ["gsPhone", "General secretary"],
                ] as const
              ).map(([field, label]) => (
                <div key={field} className="space-y-2">
                  <label
                    htmlFor={field}
                    className="text-xs font-bold uppercase tracking-wide text-slate-600"
                  >
                    {label}
                  </label>
                  <input
                    id={field}
                    name={field}
                    type="tel"
                    inputMode="tel"
                    value={values[field]}
                    onChange={(event) => set(field, event.target.value)}
                    placeholder="+91 98765 43210"
                    className={inputClass}
                    aria-invalid={Boolean(errorFor(field))}
                    aria-describedby={errorFor(field) ? `${field}-error` : undefined}
                    disabled={isPending}
                  />
                  <FieldError id={`${field}-error`} message={errorFor(field)} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </fieldset>

      {/* Accommodation */}
      <fieldset className="space-y-6 border-t border-slate-200/60 pt-8">
        <legend className="flex items-center gap-4">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-green-100 font-bold text-green-700">
            3
          </span>
          <span className="text-xl font-bold text-green-950">Accommodation</span>
        </legend>

        <div className="ml-12 grid gap-4 sm:grid-cols-2">
          {(
            [
              ["yes", "Require accommodation", "Arriving a day before the event"],
              ["no", "No accommodation", "Local or own arrangements"],
            ] as const
          ).map(([value, title, hint]) => (
            <label
              key={value}
              className="relative flex cursor-pointer rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-all hover:border-green-400 has-[:checked]:border-green-500 has-[:checked]:ring-1 has-[:checked]:ring-green-500"
            >
              <div className="flex items-start gap-3">
                <input
                  type="radio"
                  name="accommodation"
                  value={value}
                  checked={values.accommodation === value}
                  onChange={(event) => set("accommodation", event.target.value)}
                  className="mt-1 h-4 w-4 border-slate-300 text-green-600 focus:ring-green-500"
                  required
                  disabled={isPending}
                />
                <div>
                  <p className="font-bold text-slate-900">{title}</p>
                  <p className="mt-1 text-xs text-slate-500">{hint}</p>
                </div>
              </div>
            </label>
          ))}
        </div>
        {errorFor("accommodation") ? (
          <p className="ml-12 text-sm font-medium text-red-700">{errorFor("accommodation")}</p>
        ) : null}
      </fieldset>

      <div className="ml-12 space-y-4 pt-8">
        <button
          type="submit"
          disabled={isPending}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-green-700 to-emerald-600 px-8 py-4 text-center text-base font-bold text-white shadow-lg transition-all hover:scale-[1.01] hover:shadow-xl focus:outline-none focus:ring-4 focus:ring-green-500/30 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isPending ? (
            <>
              <svg
                className="-ml-1 mr-3 h-5 w-5 animate-spin text-white"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
              Sending registration…
            </>
          ) : (
            <>Send registration &rarr;</>
          )}
        </button>
        <p className="text-center text-xs font-medium text-slate-400">
          The office confirms each delegation after it arrives. Sending this form does not reserve
          accommodation by itself.
        </p>
      </div>
    </form>
  );
}
