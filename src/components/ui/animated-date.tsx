"use client";

import Link from "next/link";
import { Calendar } from "lucide-react";
import { useEffect, useState } from "react";

interface AnimatedDateProps {
  date: Date;
  locale?: string;
}

function pad(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function ymd(d: Date, utc: boolean): string {
  const y = utc ? d.getUTCFullYear() : d.getFullYear();
  const m = (utc ? d.getUTCMonth() : d.getMonth()) + 1;
  const day = utc ? d.getUTCDate() : d.getDate();
  return `${y}-${pad(m)}-${pad(day)}`;
}

function hm(d: Date, utc: boolean): string {
  const h = utc ? d.getUTCHours() : d.getHours();
  const mi = utc ? d.getUTCMinutes() : d.getMinutes();
  return `${pad(h)}:${pad(mi)}`;
}

export function AnimatedDate({ date }: AnimatedDateProps) {
  const target = new Date(date);
  const targetTime = target.getTime();
  const isoYmd = ymd(target, true);

  const [text, setText] = useState(isoYmd);
  const [tooltip, setTooltip] = useState(`${isoYmd} ${hm(target, true)} UTC`);

  useEffect(() => {
    const d = new Date(targetTime);
    const local = ymd(d, false);
    setText(local);
    setTooltip(`${local} ${hm(d, false)}`);
  }, [targetTime]);

  return (
    <Link
      href={`/prompts?date=${text}`}
      title={tooltip}
      className="flex items-center gap-1.5 hover:underline"
    >
      <Calendar className="h-4 w-4" />
      <span suppressHydrationWarning>{text}</span>
    </Link>
  );
}
