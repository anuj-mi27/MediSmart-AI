import {
  BellRing,
  CalendarCheck,
  FileSearch,
  FolderHeart,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import type { ServiceItem } from '../../types';

interface ServiceIconProps {
  name: ServiceItem['iconName'];
  className?: string;
}

export function ServiceIcon({ name, className = 'h-5 w-5' }: ServiceIconProps) {
  switch (name) {
    case 'Sparkles':
      return <Sparkles className={className} aria-hidden="true" />;
    case 'CalendarCheck':
      return <CalendarCheck className={className} aria-hidden="true" />;
    case 'FolderHeart':
      return <FolderHeart className={className} aria-hidden="true" />;
    case 'FileSearch':
      return <FileSearch className={className} aria-hidden="true" />;
    case 'Stethoscope':
      return <Stethoscope className={className} aria-hidden="true" />;
    case 'BellRing':
      return <BellRing className={className} aria-hidden="true" />;
  }
}
