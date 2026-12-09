import {
    createContext,
    type ReactNode,
    useCallback,
    useContext,
    useMemo,
    useState,
} from "react";
import { LoginDialog } from "./LoginDialog";

interface LoginContextValue {
    openLogin: () => void;
}

const LoginContext = createContext<LoginContextValue | null>(null);

export function LoginProvider({
    children,
}: {
    children: ReactNode;
}): ReactNode {
    const [open, setOpen] = useState(false);
    const openLogin = useCallback(() => setOpen(true), []);
    const value = useMemo(() => ({ openLogin }), [openLogin]);
    return (
        <LoginContext.Provider value={value}>
            {children}
            <LoginDialog open={open} onClose={() => setOpen(false)} />
        </LoginContext.Provider>
    );
}

export function useLogin(): LoginContextValue {
    const context = useContext(LoginContext);
    if (!context)
        throw new Error("useLogin must be used inside <LoginProvider>");
    return context;
}
