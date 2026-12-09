import { DISPLAY_NAME_MAX_LENGTH } from "@wikiguessr/shared/constants";
import type { ReactNode } from "react";
import { Input } from "@/components/ui/Input";

interface DisplayNameFieldProps {
    id: string;
    value: string;
    onChange: (value: string) => void;
}

export function DisplayNameField({
    id,
    value,
    onChange,
}: DisplayNameFieldProps): ReactNode {
    return (
        <div>
            <label
                htmlFor={id}
                className="mb-2 block font-medium text-sm text-text-secondary"
            >
                Votre pseudo
            </label>
            <Input
                id={id}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                placeholder="Entrez votre pseudo"
                maxLength={DISPLAY_NAME_MAX_LENGTH}
                autoComplete="nickname"
                required
                className="w-full"
            />
        </div>
    );
}
