"use client";

import { useRef, useState } from "react";
import styles from "./CopyCodeButton.module.css";
import { getLoadedPublicSnapshot } from "@/lib/publicSnapshotClient";

type CopyTextButtonProps = {
  value: string;
  label: string;
  copiedLabel: string;
  openUrlOnClick?: string;
  /** Champ synchronisé à chaud (code / lien) : la copie suit le snapshot courant. */
  liveField?: "referralCode" | "referralLink";
};

export default function CopyTextButton({
  value,
  label,
  copiedLabel,
  openUrlOnClick,
  liveField,
}: CopyTextButtonProps) {
  const [copied, setCopied] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  function liveValue(): string {
    if (!liveField) return value;
    const snapshot = getLoadedPublicSnapshot();
    const slug = buttonRef.current?.closest("[data-public-offer]")?.getAttribute("data-public-offer");
    const offer = slug ? snapshot?.offers.find((item) => item.slug === slug) : undefined;
    if (!offer) return value;
    if (liveField === "referralCode") return offer.referralCode ?? "";
    return offer.referralLink ?? "";
  }

  async function copyValue() {
    const current = liveValue();
    if (!current) return;
    if (openUrlOnClick) {
      window.open(openUrlOnClick, "_blank", "noopener,noreferrer");
    }

    try {
      await navigator.clipboard.writeText(current);
    } catch {
      const input = document.createElement("textarea");
      input.value = current;
      input.setAttribute("readonly", "true");
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      input.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <button
      ref={buttonRef}
      type="button"
      className={styles.button}
      onClick={copyValue}
      {...(liveField ? { "data-public-copy": liveField } : {})}
    >
      {copied ? copiedLabel : label}
    </button>
  );
}
