import { forbidden, notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { ComponentShowcaseClient } from "@/components/dev/ComponentShowcaseClient";

export default async function DevComponentsPage() {
  if (process.env.NODE_ENV !== "development") {
    notFound();
  }

  const user = await getCurrentUser().catch(() => null);
  if (!user) {
    redirect("/login?callbackUrl=%2Fdev%2Fcomponents");
  }

  if (user.role !== "ADMIN") {
    forbidden();
  }

  return <ComponentShowcaseClient />;
}
