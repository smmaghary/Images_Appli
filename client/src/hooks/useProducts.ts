import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";

/** Suggestions de codes produits pour l'autocomplétion. */
export const useProducts = (query?: string) =>
  useQuery({
    queryKey: ["products", query ?? ""],
    queryFn: () => api.products(query),
    staleTime: 60_000,
  });

export const useProduct = (code: string) =>
  useQuery({
    queryKey: ["products", "code", code],
    queryFn: () => api.product(code),
    enabled: code.trim().length >= 2,
    staleTime: 60_000,
  });
