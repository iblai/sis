import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

/** The tab reads "Error {code} · ibl.ai/sis" from the first paint (A11Y-05); Next's metadata would overwrite a client-set title. */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  const t = await getTranslations("errors");
  return { title: t("code", { code: /^\d{3}$/.test(code) ? code : "—" }) };
}

export default function ErrorLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
