import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";

const PAGE_SIZE = 24;

/** Historique paginé (scroll infini via « Charger plus »). */
export const useHistoryInfinite = (query: string) =>
  useInfiniteQuery({
    queryKey: ["history", "infinite", query],
    queryFn: ({ pageParam }) =>
      api.history({ limit: PAGE_SIZE, offset: pageParam, q: query || undefined }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages) =>
      lastPage.items.length === PAGE_SIZE ? pages.length * PAGE_SIZE : undefined,
    staleTime: 15_000,
  });

export const useDeleteImage = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, deleteFile }: { id: string; deleteFile: boolean }) =>
      api.deleteImage(id, deleteFile),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["history"] });
      void queryClient.invalidateQueries({ queryKey: ["system", "status"] });
    },
  });
};
