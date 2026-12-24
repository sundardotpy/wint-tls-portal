"use client";
// The sign-in form: pick your name, enter the team key, and see the error the login action returns.

import { Alert } from "@/components/ui/alert";
import { useActionState } from "react";
import { login, type LoginState } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/core/ui/OptionSelect";

export function LoginForm({ names }: { names: string[] }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold text-ink-2">Who are you?</span>
        <OptionSelect name="name" required defaultValue={state.name ?? ""} key={state.name ?? "none"} placeholder="Pick your name" aria-label="Who are you?" options={names.map((n) => ({ value: n, label: n }))} />
      </div>
      <label className="flex flex-col gap-2">
        <span className="text-xs font-semibold text-ink-2">Access key</span>
        <Input name="key" type="password" required autoComplete="current-password" placeholder="Enter the team key" className="min-h-12" />
      </label>
      {state.error && <Alert variant="destructive">{state.error}</Alert>}
      <Button size="lg" className="w-full" disabled={pending}>{pending ? "Checking…" : "Open portal"}</Button>
    </form>
  );
}
