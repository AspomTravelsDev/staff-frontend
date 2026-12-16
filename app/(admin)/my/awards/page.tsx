import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getMyAwards } from "@/lib/api/awards";
import { renderDataPage } from "@/lib/api/render-data-page";
import { getCurrentUser } from "@/lib/auth/session";
import { MyAwardsView } from "./components/my-awards-view";

export const metadata = {
  title: "My Awards | ASPOM",
  description: "View your received awards and recognitions.",
};

export default async function MyAwardsPage() {
  return renderDataPage(async () => {
    const user = await getCurrentUser();

    if (!user) {
      redirect("/auth/login");
    }

    const awards = await getMyAwards();

    return (
      <Suspense fallback={null}>
        <MyAwardsView awards={awards} userName={user.name} />
      </Suspense>
    );
  }, "Unable to load your awards");
}
