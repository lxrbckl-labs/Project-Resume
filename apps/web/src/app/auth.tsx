import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiFailure, api } from "@/lib/api";

/** The signed-in user, `null` when signed out, `undefined` while loading. */
export function useMe() {
  const result = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      try {
        return await api.auth.me();
      } catch (error) {
        if (error instanceof ApiFailure && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: 60_000,
  });
  return result;
}

export function useLogin() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { username: string; password: string }) =>
      api.auth.login(input.username, input.password),
    onSuccess: (me) => client.setQueryData(["me"], me),
  });
}

export function useLogout() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.auth.logout(),
    onSuccess: () => {
      client.clear();
      client.setQueryData(["me"], null);
    },
  });
}
