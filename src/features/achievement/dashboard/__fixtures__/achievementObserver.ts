import type AchievementInferencer from 'src/features/achievement/utils/AchievementInferencer';
import { vi } from 'vitest';

export const observe = vi.fn<(value: AchievementInferencer) => void>();
