import { SearchView, type SearchPageProps } from "@/components/SearchView";

export default function ModalSearch({ searchParams }: SearchPageProps) {
  return <SearchView searchParams={searchParams} isModal />;
}
