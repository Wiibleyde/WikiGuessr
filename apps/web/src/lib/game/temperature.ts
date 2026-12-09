export interface TemperatureLevel {
    emoji: string;
    label: string;
    /** Hue on a cold (blue, 215) → hot (red, 0) scale. */
    hue: number;
}

export function temperatureLevel(temperature: number): TemperatureLevel {
    const t = Math.max(0, Math.min(100, temperature));
    const hue = Math.round(215 - (t / 100) * 215);
    if (t >= 90) return { emoji: "🔥", label: "brûlant", hue };
    if (t >= 70) return { emoji: "🥵", label: "chaud", hue };
    if (t >= 50) return { emoji: "😎", label: "tiède", hue };
    if (t >= 30) return { emoji: "🌤️", label: "frais", hue };
    if (t >= 15) return { emoji: "🥶", label: "froid", hue };
    return { emoji: "🧊", label: "glacial", hue };
}

/** 0..1 visual intensity of a semantic hint shown in a hidden slot. */
export function hintIntensity(score: number): number {
    const t = (score - 0.3) / 0.6;
    return Math.max(0, Math.min(1, t));
}
