import { notFound } from "next/navigation";
import { ComponentShowcaseClient } from "@/components/dev/ComponentShowcaseClient";

export default function DevComponentsPage() {
  if (process.env.NODE_ENV !== "development") {
    notFound();
  }

  return <ComponentShowcaseClient />;
}
