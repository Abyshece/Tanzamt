"use client";

import { useState } from "react";
import { withdrawConsent } from "@/lib/feedback";

export function WithdrawConsent({ label, done }: { label: string; done: string }) {
  const [ok, setOk] = useState(false);
  return (
    <p>
      <button
        type="button"
        onClick={() => {
          withdrawConsent();
          setOk(true);
        }}
        className="min-h-11 cursor-pointer rounded-lg border border-line px-4 hover:border-mute"
      >
        {label}
      </button>{" "}
      <span role="status">{ok ? done : ""}</span>
    </p>
  );
}
