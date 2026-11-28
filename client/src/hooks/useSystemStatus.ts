import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";

export const useSystemStatus = () =>
  useQuery({
    queryKey: ["system", "status"],
    queryFn: api.status,
    staleTime: 15_000,
    refetchInterval: 30_000,
  });

export const useBgModels = () =>
  useQuery({
    queryKey: ["system", "models"],
    queryFn: api.models,
    staleTime: 5 * 60_000,
  });
