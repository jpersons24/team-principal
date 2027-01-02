import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CampusTour } from "@/components/campus-3d/campus-tour";

export const metadata: Metadata = {
  title: "Campus – Team Principal",
  robots: { index: false },
};

/** A prototype to judge the look, so the live site does not have it. */
export default function CampusPage() {
  if (process.env.VERCEL_ENV === "production") notFound();
  return <CampusTour />;
}
