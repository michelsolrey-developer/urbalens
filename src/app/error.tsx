"use client";
import { ErrorScreen } from "@/components/ErrorScreen";

export default function SiteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="wrap"><ErrorScreen error={error} reset={reset} home="/" /></main>;
}
