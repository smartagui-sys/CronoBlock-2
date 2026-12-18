export type CategoryId = 'training' | 'study' | 'projects' | 'leisure';

export type PriorityLevel = 'high' | 'medium' | 'low';

export type ViewMode = 'week' | 'agenda' | 'summary' | 'settings';

export type ReminderLeadMinutes = -1 | 0 | 5 | 10 | 15 | 30;

export type BlockVisualStyle = 'tinted' | 'solid' | 'outline';

export type BlockIconId =
  | 'none'
  | 'target'
  | 'code'
  | 'book'
  | 'dumbbell'
  | 'briefcase'
  | 'coffee'
  | 'music'
  | 'flame';

export type RepeatPattern = 'none' | 'weekdays' | 'daily' | 'weekly' | 'custom';

export interface RepeatConfig {
  daysOfWeek: number[]; // 0 (Lun) .. 6 (Dom)
  repeatWeeks: number; // 1 = solo esta semana
}

export interface SubtaskItem {
  id: string;
  text: string;
  done: boolean;
}

export interface BlockPhoto {
  id: string;
  caption?: string;
  source: 'google-photos' | 'local';
  addedAt: string;
  mimeType?: string;
}

export interface TimeBlock {
  id: string;
  title: string;
  weekStart: string; // YYYY-MM-DD (Monday of the week)
  dayIndex: number; // 0 (Lunes) .. 6 (Domingo)
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  category: CategoryId;
  priority: PriorityLevel;
  note: string;
  completed: boolean;
  reminderMinutes?: ReminderLeadMinutes;
  customColor?: string; // Hex color override
  visualStyle?: BlockVisualStyle;
  icon?: BlockIconId;
  location?: string;
  subtasks?: SubtaskItem[];
  photos?: BlockPhoto[];
  seriesId?: string;
}

export interface AppNotification {
  id: string;
  blockId: string;
  title: string;
  timeRange: string;
  category: CategoryId;
  message: string;
  createdAt: string;
  read: boolean;
}

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  shortLabel: string;
  colorHex: string;
  dotClass: string;
  activeBtnClass: string;
  blockSurfaceClass: string;
  barClass: string;
  textAccentClass: string;
}

export interface PositionedBlock {
  block: TimeBlock;
  column: number;
  totalColumns: number;
}

export interface BlockTemplate {
  id: string;
  title: string;
  durationMinutes: number;
  category: CategoryId;
  priority: PriorityLevel;
  note: string;
}
