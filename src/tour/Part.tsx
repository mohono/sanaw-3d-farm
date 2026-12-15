import type { ReactNode } from "react";

/** Dev only: leave parts out by name, for timing them one by one, e.g. `?hide=traffic,railway`. */
const HIDE = new Set(import.meta.env.DEV ? (new URLSearchParams(location.search).get("hide")?.split(",") ?? []) : []);

export function Part({ name, children }: { name: string; children: ReactNode }) {
  if (HIDE.has(name)) return null;
  return (
    <group name={`part:${name}`}>
      {children}
    </group>
  );
}
