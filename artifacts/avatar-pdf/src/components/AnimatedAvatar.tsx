import { cn } from "@/lib/utils";

interface AvatarProps {
  type: string;
  isTalking: boolean;
  className?: string;
}

export function AnimatedAvatar({ type, isTalking, className }: AvatarProps) {
  const renderSVG = () => {
    switch (type) {
      case "Robot":
        return (
          <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-[0_0_8px_rgba(0,255,255,0.8)]">
            <rect x="20" y="20" width="60" height="60" rx="10" fill="#0A192F" stroke="#00FFFF" strokeWidth="2" />
            <circle cx="35" cy="45" r="8" fill="#00FFFF" />
            <circle cx="65" cy="45" r="8" fill="#00FFFF" />
            <rect x="40" y="65" width="20" height="4" fill="#00FFFF" className={cn(isTalking && "mouth")} />
            <path d="M50 20 L50 5 m-10 0 h20" stroke="#00FFFF" strokeWidth="2" fill="none" />
          </svg>
        );
      case "Cat":
        return (
          <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-[0_0_8px_rgba(255,0,255,0.8)]">
            <path d="M20 50 Q 50 100 80 50 L 90 20 L 65 35 Q 50 30 35 35 L 10 20 Z" fill="#1A0B2E" stroke="#FF00FF" strokeWidth="2" />
            <ellipse cx="35" cy="55" rx="5" ry="10" fill="#FF00FF" />
            <ellipse cx="65" cy="55" rx="5" ry="10" fill="#FF00FF" />
            <path d="M45 70 Q 50 80 55 70" stroke="#FF00FF" strokeWidth="2" fill="none" className={cn(isTalking && "mouth")} />
          </svg>
        );
      case "Wizard":
        return (
          <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-[0_0_8px_rgba(0,255,100,0.8)]">
            <path d="M10 60 L 50 10 L 90 60 Z" fill="#0B2E1A" stroke="#00FF64" strokeWidth="2" />
            <circle cx="50" cy="70" r="20" fill="#0B2E1A" stroke="#00FF64" strokeWidth="2" />
            <circle cx="42" cy="65" r="3" fill="#00FF64" />
            <circle cx="58" cy="65" r="3" fill="#00FF64" />
            <rect x="45" y="75" width="10" height="3" fill="#00FF64" className={cn(isTalking && "mouth")} />
            <path d="M 10 60 Q 50 80 90 60" stroke="#00FF64" strokeWidth="2" fill="none" />
          </svg>
        );
      case "Human":
      default:
        return (
          <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-[0_0_8px_rgba(100,200,255,0.8)]">
            <circle cx="50" cy="50" r="40" fill="#0B1A2E" stroke="#64C8FF" strokeWidth="2" />
            <path d="M30 45 Q 35 35 40 45" stroke="#64C8FF" strokeWidth="2" fill="none" />
            <path d="M60 45 Q 65 35 70 45" stroke="#64C8FF" strokeWidth="2" fill="none" />
            <circle cx="35" cy="50" r="4" fill="#64C8FF" />
            <circle cx="65" cy="50" r="4" fill="#64C8FF" />
            <ellipse cx="50" cy="70" rx="12" ry="4" fill="#64C8FF" className={cn(isTalking && "mouth")} />
          </svg>
        );
    }
  };

  return (
    <div className={cn("w-20 h-20 avatar-float transition-transform duration-1000", isTalking && "avatar-talk", className)}>
      {renderSVG()}
    </div>
  );
}
