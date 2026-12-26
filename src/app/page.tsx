import { CinematicLanding } from "@/components/landing/CinematicLanding";
import type { HeaderUser } from "@/components/layout/SiteHeader";
import { getCurrentUser } from "@/server/auth";

export default async function LandingPage() {
  let user: HeaderUser = null;
  try {
    const current = await getCurrentUser();
    if (current) {
      user = {
        id: current.id,
        name: current.name,
        role: current.role,
      };
    }
  } catch {
    user = null;
  }

  return <CinematicLanding user={user} />;
}
