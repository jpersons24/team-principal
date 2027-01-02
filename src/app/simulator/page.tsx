import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Simulator } from "@/components/simulator/simulator";

export const metadata: Metadata = {
  title: "Driver simulator – Team Principal",
  robots: { index: false },
};

/** A prototype to judge the look, so the live site does not have it. */
export default function SimulatorPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return <Simulator />;
}
