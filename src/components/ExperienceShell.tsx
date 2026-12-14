import Link from "next/link";
import { ArrowUpRight, MapPin } from "lucide-react";
import type { ReactNode } from "react";
import { GTC_CONFIG } from "@/config/gtc";
import { GujaratStage } from "@/components/GujaratStage";
import { ReducedMotionToggle } from "@/components/ReducedMotionToggle";

interface ExperienceShellProps {
  yaw: number;
  frozen: boolean;
  reducedMotion: boolean;
  onToggle: () => void;
  onSkip?: () => void;
  children: ReactNode;
}

export function ExperienceShell({ yaw, frozen, reducedMotion, onToggle, onSkip, children }: ExperienceShellProps) {
  return (
    <div className="experience" data-motion={reducedMotion || frozen ? "reduced" : "full"}
      onPointerMove={event => {
        if (frozen || reducedMotion || event.pointerType !== "mouse" || event.currentTarget.querySelector("input:focus")) return;
        event.currentTarget.style.setProperty("--light-x", (event.clientX / innerWidth * 100) + "%");
        event.currentTarget.style.setProperty("--light-y", (event.clientY / innerHeight * 100) + "%");
      }}>
      <GujaratStage yaw={yaw} />
      <div aria-hidden="true" className="atmosphere">
        {Array.from({ length: 36 }, (_, i) => (
          <i key={i} style={{
            left: (i * 43 % 101) + "%", top: (40 + (i * 37 % 55)) + "%",
            animationDelay: -(i * 1.37) + "s", animationDuration: (7 + i % 6) + "s",
          }} />
        ))}
      </div>
      <header className="masthead">
        <div className="brand" aria-label={GTC_CONFIG.brand.fullName}>
          <span className="wordmark">{GTC_CONFIG.brand.shortName}</span>
          <span className="brand-name">Gujarat Time<br />Watch Company</span>
        </div>
        <div className="flex items-center gap-5">
          {onSkip && <button type="button" className="skip" onClick={onSkip}>Skip</button>}
          <ReducedMotionToggle reducedMotion={reducedMotion} onToggle={onToggle} />
        </div>
      </header>
      <main className="journey">{children}</main>
      <footer className="perimeter">
        <span><MapPin size={15} aria-hidden="true" />{GTC_CONFIG.brand.location}</span>
        <Link href="/privacy" target="_blank" rel="noopener noreferrer">Privacy notice <ArrowUpRight size={15} aria-hidden="true" /></Link>
      </footer>
    </div>
  );
}
