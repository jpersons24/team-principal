import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Lab } from "@/components/lab/lab";

export const metadata: Metadata = {
  title: "Simulation Lab – Team Principal",
  robots: { index: false },
};

/** The lab is for building the game, so the live site does not have it. */
const ENABLED =
  process.env.NEXT_PUBLIC_ENABLE_LAB === "1" ||
  process.env.NODE_ENV === "development";

export default function LabPage() {
  if (!ENABLED) notFound();
  return <Lab />;
}
