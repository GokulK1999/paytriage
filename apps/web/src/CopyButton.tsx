import { useEffect, useState } from "react";

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [result, setResult] = useState<"copied" | "failed">();

  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(undefined), 2000);
    return () => clearTimeout(timer);
  }, [result]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setResult("copied");
    } catch {
      setResult("failed");
    }
  };

  return (
    <button type="button" onClick={() => void copy()}>
      <span aria-live="polite">{result === "copied" ? "Copied" : result === "failed" ? "Copy failed" : label}</span>
    </button>
  );
}
