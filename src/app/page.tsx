import { existsSync } from "node:fs";
import path from "node:path";
import { ReservationJourney } from "@/components/ReservationJourney";
import { WATCH_GLIMPSE_MANIFEST } from "@/config/glimpses";

export default function HomePage() {
  // Check only approved paths at build time. An absent teaser should never
  // trigger a broken image request or a layout jump over the landscape.
  const availableGlimpses = WATCH_GLIMPSE_MANIFEST
    .filter(({ src }) => existsSync(path.join(process.cwd(), "public", src)))
    .map(({ id }) => id);
  return <ReservationJourney availableGlimpses={availableGlimpses} />;
}
