import { createFileRoute } from '@tanstack/react-router';
import { writeTask } from '@/library/data.server';

export const Route = createFileRoute('/write')({
  server: { handlers: { POST: ({ request }) => writeTask(request) } }
});
