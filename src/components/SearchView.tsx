import { Modal } from "@/components/Modal";
import { SearchPalette } from "@/components/SearchPalette";
import { DialogTitle } from "@/components/ui/dialog";
import { HEADER_SEARCH_LABEL, SEARCH_PATH } from "@/constants/tools";
import { searchPath } from "@/lib/paths";
import { searchPageParams } from "@/lib/search/query";
import { requireActiveSession } from "@/lib/session";

export type SearchPageProps = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function SearchView({
  searchParams,
  isModal = false,
}: SearchPageProps & { isModal?: boolean }) {
  const { query, scope } = searchPageParams(await searchParams);
  const session = await requireActiveSession(searchPath(query, scope));
  const palette = <SearchPalette role={session.role} isModal={isModal} />;

  if (isModal) {
    return (
      <Modal
        path={SEARCH_PATH}
        className="top-[8svh] flex max-h-[84svh] -translate-y-0 flex-col gap-0 overflow-hidden p-3 sm:max-w-2xl"
      >
        <DialogTitle className="sr-only">{HEADER_SEARCH_LABEL}</DialogTitle>
        {palette}
      </Modal>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col px-4 pt-2 pb-12">
      <h1 className="sr-only">{HEADER_SEARCH_LABEL}</h1>
      {palette}
    </main>
  );
}
