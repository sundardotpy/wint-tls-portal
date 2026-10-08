"use client";
// The sign-in form: pick your name, enter the team key, and see the error the login action returns.

import { useActionState } from "react";
import { login, type LoginState } from "./actions";
import { buttonClass } from "@/core/ui/Button";
import { Select } from "@/core/ui/Select";

export function LoginForm({ names }: { names: string[] }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold text-ink-2">Who are you?</span>
        <Select name="name" required defaultValue={state.name ?? ""} key={state.name ?? "none"} placeholder="Pick your name" aria-label="Who are you?" options={names.map((n) => ({ value: n, label: n }))} />
      </div>
      <label className="flex flex-col gap-2">
        <span className="text-xs font-semibold text-ink-2">Access key</span>
        <input name="key" type="password" required autoComplete="current-password" placeholder="Enter the team key"
          className="min-h-12 rounded-[14px] border border-line bg-surface px-3.5 text-base outline-none focus:border-ink md:text-sm" />
      </label>
      {state.error && <p role="alert" className="rounded-[14px] bg-leave-bg px-3 py-2 text-sm font-medium text-leave">{state.error}</p>}
      <button disabled={pending} className={buttonClass("primary", "min-h-12 w-full")}>{pending ? "Checking…" : "Open portal"}</button>
    </form>
  );
}
