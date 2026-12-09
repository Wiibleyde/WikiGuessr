import type { ReactNode } from "react";

interface UserAvatarProps {
    name: string;
    image: string | null;
    size?: number;
    showName?: boolean;
}

export function UserAvatar({
    name,
    image,
    size = 24,
    showName = true,
}: UserAvatarProps): ReactNode {
    return (
        <span className="flex min-w-0 items-center gap-2">
            {image ? (
                <img
                    src={image}
                    alt=""
                    width={size}
                    height={size}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="shrink-0 rounded-full border-2 border-subtle"
                />
            ) : (
                <span
                    aria-hidden="true"
                    style={{ width: size, height: size }}
                    className="flex shrink-0 items-center justify-center rounded-full bg-linear-to-br from-primary to-success font-bold text-white text-xs"
                >
                    {name.charAt(0).toUpperCase()}
                </span>
            )}
            {showName && (
                <span className="truncate font-medium text-sm text-text">
                    {name}
                </span>
            )}
        </span>
    );
}
