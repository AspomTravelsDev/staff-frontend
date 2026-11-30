import { PageSkeleton } from "@/components/ui/page-skeleton";

export default function Loading() {
  return <PageSkeleton showCards={true} cardCount={5} filterCount={3} />;
}
