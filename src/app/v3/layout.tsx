import { Cormorant_Garamond } from "next/font/google";

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-editorial",
  display: "swap",
});

export default function V3Layout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <div className={cormorant.variable}>{children}</div>;
}
