import { type CSSProperties, type ReactNode, useEffect, useState } from "react";

const PARTICLE_COUNT = 40;
const COLORS = [
    "var(--color-primary)",
    "var(--color-success)",
    "var(--color-warning)",
    "#ec4899",
    "#3b82f6",
    "#f97316",
];
const SHAPES = ["●", "■", "▲", "★", "♦"];

interface Particle {
    id: number;
    style: CSSProperties;
    shape: string;
}

function pick<T>(items: readonly T[]): T {
    return items[Math.floor(Math.random() * items.length)] as T;
}

function generateParticles(): Particle[] {
    return Array.from({ length: PARTICLE_COUNT }, (_, id) => ({
        id,
        shape: pick(SHAPES),
        style: {
            left: `${Math.random() * 100}%`,
            top: "-5%",
            color: pick(COLORS),
            fontSize: `${8 + Math.random() * 10}px`,
            animationDelay: `${Math.random() * 0.6}s`,
            animationDuration: `${1.5 + Math.random() * 1.5}s`,
            "--drift": `${-30 + Math.random() * 60}px`,
        } as CSSProperties,
    }));
}

/** Plays once when `active` turns true. */
export function Confetti({ active }: { active: boolean }): ReactNode {
    const [particles, setParticles] = useState<Particle[]>([]);

    useEffect(() => {
        if (!active) return;
        setParticles(generateParticles());
        const timer = setTimeout(() => setParticles([]), 3500);
        return () => clearTimeout(timer);
    }, [active]);

    if (particles.length === 0) return null;

    return (
        <div
            className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
            aria-hidden="true"
        >
            {particles.map((p) => (
                <span
                    key={p.id}
                    className="absolute animate-confetti-fall"
                    style={p.style}
                >
                    {p.shape}
                </span>
            ))}
        </div>
    );
}
