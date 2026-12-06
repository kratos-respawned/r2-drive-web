import { QueryClient } from "@tanstack/react-query";

export const THUMBNAIL_QUERY = "thumbnail";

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

queryClient.getQueryCache().subscribe((event) => {
  if (event.type !== "removed" || event.query.queryKey[0] !== THUMBNAIL_QUERY) return;
  const objectUrl = event.query.state.data;
  if (typeof objectUrl === "string") URL.revokeObjectURL(objectUrl);
});
