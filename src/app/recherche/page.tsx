import { SearchView, type SearchPageProps } from "@/components/SearchView";

export default function SearchPage({ searchParams }: SearchPageProps) {
  return <SearchView searchParams={searchParams} />;
}
