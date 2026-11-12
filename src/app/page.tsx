import { Suspense } from "react";
import { HomeView } from "@/components/views/home";

export default function HomePage() {
  return (
    <Suspense>
      <HomeView />
    </Suspense>
  );
}
