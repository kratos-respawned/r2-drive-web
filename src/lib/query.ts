import { QueryClient } from "@tanstack/react-query";

export const THUMBNAIL_QUERY = "thumbnail";
export const PREVIEW_QUERY = "preview";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnMount: false,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      gcTime: Infinity,
      staleTime: Infinity,
    },
  },
});

const blobUrlOf = (data: unknown) =>
  typeof data === "string" ? data : (data as { url?: unknown } | undefined)?.url;

queryClient.getQueryCache().subscribe((event) => {
  if (event.type !== "removed") return;
  const objectUrl = blobUrlOf(event.query.state.data);
  if (typeof objectUrl === "string" && objectUrl.startsWith("blob:")) {
    URL.revokeObjectURL(objectUrl);
  }
});
