"use client";

import { useState } from "react";
import { withdrawConsent } from "@/lib/feedback";

export function WithdrawConsent({ label, done }: { label: string; done: string }) {
  const [ok, setOk] = useState(false);
  return (
    <p>
      <button
        type="button"
        data-look="flat"
        onClick={() => {
          withdrawConsent();
          setOk(true);
        }}
        className="liquid"
      >
        {label}
      </button>{" "}
      <span role="status">{ok ? done : ""}</span>
    </p>
  );
}
