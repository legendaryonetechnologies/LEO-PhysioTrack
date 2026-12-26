import { useState } from 'react';
import { Activity } from 'lucide-react';
import { cn } from '../../utils/domainRules';

interface BrandLogoProps {
  collapsed?: boolean;
  className?: string;
}

export function BrandLogo({ collapsed = false, className }: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className={cn('flex items-center gap-2.5 min-w-0', className)}>
      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
        {!imgFailed ? (
          <img
            src="https://www.legendaryone.in/logo.png"
            alt="Legendary One"
            className="h-7 w-7 object-contain"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <Activity className="h-5 w-5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
        )}
      </div>
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <div className="truncate text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
            LEO PhysioTrack
          </div>
          <div className="truncate text-[10px] font-medium uppercase tracking-wider text-sage-600 dark:text-sage-400">
            Demo Workspace
          </div>
        </div>
      )}
    </div>
  );
}
