"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopyCodeButton({ targetId }: { targetId: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    const text = document.getElementById(targetId)?.textContent;
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2_000);
  };

  return (
    <button onClick={copy} className="flex items-center gap-1 hover:text-foreground" type="button" aria-label="Copiar exemplo de código">
      {copied ? <Check className="h-3.5 w-3.5 text-accent" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? "Copiado" : "Copiar"}
    </button>
  );
}
