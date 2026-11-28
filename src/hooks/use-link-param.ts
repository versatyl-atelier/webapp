import { useSearchParams } from "next/navigation";

/**
 * Whether the URL links to `value` through the search param `param`, and how
 * to drop that link without a server round trip.
 */
export function useLinkParam(param: string, value: string | null) {
  const linked = useSearchParams().get(param);
  const isLinked = value !== null && linked === value;
  const unlink = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete(param);
    window.history.replaceState(
      null,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  };
  return { isLinked, unlink };
}
