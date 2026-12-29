import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Team Principal",
  description:
    "Run a new Formula One team, from the first sponsor to the last race.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
