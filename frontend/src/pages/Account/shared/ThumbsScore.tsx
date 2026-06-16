import { Group, Text } from '@mantine/core';
import { ThumbsUp, ThumbsDown } from 'lucide-react';

/** Liczniki reputacji: kciuk w górę (zielony) + kciuk w dół (czerwony). Wspólne dla pulpitu i opinii. */
export const ThumbsScore = ({ up, down, size = 15 }: { up: number; down: number; size?: number }) => (
  <Group gap="md" justify="center" wrap="nowrap">
    <Group gap={5} wrap="nowrap">
      <ThumbsUp size={size} color="var(--mantine-color-forest-6)" />
      <Text fz="sm">{up}</Text>
    </Group>
    <Group gap={5} wrap="nowrap">
      <ThumbsDown size={size} color="var(--mantine-color-tomato-6)" />
      <Text fz="sm">{down}</Text>
    </Group>
  </Group>
);
