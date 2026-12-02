import React from 'react';
import {
  BookOpen,
  Briefcase,
  Code2,
  Coffee,
  Dumbbell,
  Flame,
  Music,
  Target,
} from 'lucide-react';
import { BlockIconId } from '../types/schedule';

export const BLOCK_ICON_OPTIONS: { id: BlockIconId; label: string }[] = [
  { id: 'none', label: 'Punto' },
  { id: 'target', label: 'Enfoque' },
  { id: 'code', label: 'Código' },
  { id: 'book', label: 'Estudio' },
  { id: 'dumbbell', label: 'Físico' },
  { id: 'briefcase', label: 'Trabajo' },
  { id: 'coffee', label: 'Pausa' },
  { id: 'music', label: 'Ocio' },
  { id: 'flame', label: 'Intensivo' },
];

interface BlockIconProps {
  icon?: BlockIconId;
  colorHex: string;
  className?: string;
  solidBg?: boolean;
}

export const BlockIcon: React.FC<BlockIconProps> = ({
  icon = 'none',
  colorHex,
  className = 'w-3.5 h-3.5 shrink-0',
  solidBg = false,
}) => {
  const iconStyle = solidBg ? undefined : { color: colorHex };

  switch (icon) {
    case 'target':
      return <Target className={className} style={iconStyle} />;
    case 'code':
      return <Code2 className={className} style={iconStyle} />;
    case 'book':
      return <BookOpen className={className} style={iconStyle} />;
    case 'dumbbell':
      return <Dumbbell className={className} style={iconStyle} />;
    case 'briefcase':
      return <Briefcase className={className} style={iconStyle} />;
    case 'coffee':
      return <Coffee className={className} style={iconStyle} />;
    case 'music':
      return <Music className={className} style={iconStyle} />;
    case 'flame':
      return <Flame className={className} style={iconStyle} />;
    case 'none':
    default:
      return (
        <span
          className="w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: solidBg ? 'currentColor' : colorHex }}
        />
      );
  }
};
