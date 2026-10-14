import { ReactNode } from "react";

type AppShellProps = { children: ReactNode };

export function AppShell({ children }: AppShellProps) {
  return (
    <div className="w-full bg-neutral-100 flex items-start justify-center md:py-8 md:min-h-screen">
      <a
        href="#main-content"
        className="absolute left-4 top-4 z-[100] -translate-y-20 rounded-full bg-primary px-4 py-3 text-sm font-medium text-white transition-transform duration-200 focus:translate-y-0"
      >
        Ana içeriğe geç
      </a>
      {/* Phone frame */}
      <div
        className="relative w-full bg-white flex flex-col"
        style={{
          maxWidth: 390,
          height: "100svh",
          boxShadow:
            "0 24px 80px rgba(0,0,0,0.18), 0 4px 16px rgba(0,0,0,0.08)",
          overflow: "hidden",
        }}
      >
        {children}
      </div>
    </div>
  );
}
