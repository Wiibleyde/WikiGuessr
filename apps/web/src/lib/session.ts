import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useCallback } from "react";
import { signOut } from "./auth";
import {
    type SessionUser,
    sessionQueryKey,
    sessionQueryOptions,
} from "./queries";

export function useSessionUser(): {
    user: SessionUser | null;
    pending: boolean;
} {
    const { data, isPending } = useQuery(sessionQueryOptions);
    return { user: data ?? null, pending: isPending };
}

export function useSignOut(): () => Promise<void> {
    const queryClient = useQueryClient();
    const router = useRouter();
    return useCallback(async () => {
        await signOut();
        queryClient.setQueryData(sessionQueryKey, null);
        queryClient.removeQueries({ queryKey: ["profile"] });
        await router.invalidate();
    }, [queryClient, router]);
}
